const COOKIE_NAME = "ouvido_session";
const SESSION_DAYS = 30;
const PASSWORD_ITERATIONS = 310000;
const encoder = new TextEncoder();

function bytesToHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function randomHex(size = 32) {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(size)));
}

export async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return bytesToHex(new Uint8Array(digest));
}

export async function hashPassword(password, saltHex) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const digest = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: hexToBytes(saltHex),
      iterations: PASSWORD_ITERATIONS,
      hash: "SHA-256",
    },
    key,
    256
  );
  return bytesToHex(new Uint8Array(digest));
}

export function sameOrigin(request) {
  return request.headers.get("Origin") === new URL(request.url).origin;
}

export function json(data, status = 200, headers = {}) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Content-Type", "application/json; charset=utf-8");
  responseHeaders.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(data), { status, headers: responseHeaders });
}

export async function readJson(request) {
  const contentLength = Number(request.headers.get("Content-Length") || 0);
  if (contentLength > 262144) {
    return { error: "A solicitação excede o limite permitido." };
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > 262144) {
    return { error: "A solicitação excede o limite permitido." };
  }
  try {
    return { data: JSON.parse(text) };
  } catch {
    return { error: "JSON inválido." };
  }
}

function tokenFromCookie(request) {
  const cookies = request.headers.get("Cookie") || "";
  const pair = cookies.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(COOKIE_NAME + "="));
  return pair ? pair.slice(COOKIE_NAME.length + 1) : "";
}

export async function newSession(request) {
  const token = randomHex();
  const tokenHash = await sha256(token);
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_DAYS * 24 * 60 * 60;
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return {
    tokenHash,
    expiresAt,
    cookie: `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_DAYS * 24 * 60 * 60}${secure}`,
  };
}

export async function createSession(db, userId, request) {
  const session = await newSession(request);
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(Math.floor(Date.now() / 1000)),
    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
      .bind(session.tokenHash, userId, session.expiresAt),
  ]);
  return session.cookie;
}

export async function authenticatedUser(request, db) {
  const token = tokenFromCookie(request);
  if (!token) return null;

  const tokenHash = await sha256(token);
  return db.prepare(
    "SELECT users.id, users.username FROM sessions " +
    "JOIN users ON users.id = sessions.user_id " +
    "WHERE sessions.token_hash = ? AND sessions.expires_at > ?"
  ).bind(tokenHash, Math.floor(Date.now() / 1000)).first();
}

export async function deleteSession(request, db) {
  const token = tokenFromCookie(request);
  if (token) {
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?")
      .bind(await sha256(token))
      .run();
  }
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`;
}
