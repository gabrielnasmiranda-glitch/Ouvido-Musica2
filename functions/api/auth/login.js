import {
  createSession,
  hashPassword,
  json,
  readJson,
  sameOrigin,
  sha256,
} from "../../_shared/auth.js";

const RATE_LIMIT_WINDOW = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 10;

function hashesMatch(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) {
    difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return difference === 0;
}

async function registrarFalha(db, identifierHash, agora) {
  const anterior = await db.prepare(
    "SELECT window_started_at, attempts FROM login_attempts WHERE identifier_hash = ?"
  ).bind(identifierHash).first();
  const inicio = anterior && anterior.window_started_at > agora - RATE_LIMIT_WINDOW
    ? anterior.window_started_at
    : agora;
  const tentativas = anterior && inicio === anterior.window_started_at
    ? anterior.attempts + 1
    : 1;
  await db.prepare(
    "INSERT INTO login_attempts (identifier_hash, window_started_at, attempts) VALUES (?, ?, ?) " +
    "ON CONFLICT(identifier_hash) DO UPDATE SET window_started_at = excluded.window_started_at, attempts = excluded.attempts"
  ).bind(identifierHash, inicio, tentativas).run();
  return tentativas;
}

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "Origem não permitida." }, 403);
  if (!env.DB) return json({ error: "O banco D1 ainda não está configurado." }, 503);

  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, 400);
  if (!parsed.data || typeof parsed.data !== "object" || Array.isArray(parsed.data)) {
    return json({ error: "Dados de acesso inválidos." }, 400);
  }

  const username = String(parsed.data.username || "").trim();
  const password = String(parsed.data.password || "");
  if (!username || username.length > 40 || !password || password.length > 256) {
    return json({ error: "Usuário ou senha inválidos." }, 401);
  }

  const agora = Date.now();
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const rateKey = await sha256(username.toLowerCase() + "|" + ip);
  await env.DB.prepare("DELETE FROM login_attempts WHERE window_started_at <= ?")
    .bind(agora - RATE_LIMIT_WINDOW)
    .run();
  const limite = await env.DB.prepare(
    "SELECT window_started_at, attempts FROM login_attempts WHERE identifier_hash = ?"
  ).bind(rateKey).first();
  if (
    limite &&
    limite.window_started_at > agora - RATE_LIMIT_WINDOW &&
    limite.attempts >= MAX_LOGIN_ATTEMPTS
  ) {
    return json({ error: "Muitas tentativas. Aguarde 15 minutos e tente novamente." }, 429);
  }

  const user = await env.DB.prepare(
    "SELECT id, username, password_salt, password_hash FROM users WHERE username_key = ?"
  ).bind(username.toLowerCase()).first();
  const salt = user ? user.password_salt : "00000000000000000000000000000000";
  const passwordHash = await hashPassword(password, salt);
  if (!user || !hashesMatch(passwordHash, user.password_hash)) {
    const tentativas = await registrarFalha(env.DB, rateKey, agora);
    if (tentativas >= MAX_LOGIN_ATTEMPTS) {
      return json({ error: "Muitas tentativas. Aguarde 15 minutos e tente novamente." }, 429);
    }
    return json({ error: "Usuário ou senha inválidos." }, 401);
  }

  await env.DB.prepare("DELETE FROM login_attempts WHERE identifier_hash = ?")
    .bind(rateKey)
    .run();
  const sessionCookie = await createSession(env.DB, user.id, request);
  return json({ user: { username: user.username } }, 200, { "Set-Cookie": sessionCookie });
}
