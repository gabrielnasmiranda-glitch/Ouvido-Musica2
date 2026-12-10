import {
  hashPassword,
  json,
  newSession,
  randomHex,
  readJson,
  sameOrigin,
} from "../../_shared/auth.js";

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "Origem não permitida." }, 403);
  if (!env.DB) return json({ error: "O banco D1 ainda não está configurado." }, 503);

  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, 400);
  if (!parsed.data || typeof parsed.data !== "object" || Array.isArray(parsed.data)) {
    return json({ error: "Dados de cadastro inválidos." }, 400);
  }

  const username = String(parsed.data.username || "").trim();
  const password = String(parsed.data.password || "");
  if (!username || username.length > 40) {
    return json({ error: "O usuário deve ter entre 1 e 40 caracteres." }, 400);
  }
  if (password.length < 8 || password.length > 256) {
    return json({ error: "A senha deve ter entre 8 e 256 caracteres para a conta online." }, 400);
  }

  const id = randomHex(16);
  const salt = randomHex(16);
  const passwordHash = await hashPassword(password, salt);
  const usernameKey = username.toLowerCase();
  const session = await newSession(request);

  try {
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO users (id, username, username_key, password_salt, password_hash, created_at) " +
        "VALUES (?, ?, ?, ?, ?, ?)"
      ).bind(id, username, usernameKey, salt, passwordHash, Date.now()),
      env.DB.prepare(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)"
      ).bind(session.tokenHash, id, session.expiresAt),
    ]);
  } catch (error) {
    if (String(error).toLowerCase().includes("unique")) {
      return json({ error: "Esse usuário já possui uma conta online." }, 409);
    }
    console.error("Falha ao criar conta online:", error);
    return json({ error: "Não foi possível criar a conta online." }, 500);
  }

  return json({ user: { username } }, 201, { "Set-Cookie": session.cookie });
}
