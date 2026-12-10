import {
  authenticatedUser,
  json,
  readJson,
  sameOrigin,
} from "../_shared/auth.js";

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "O banco D1 ainda não está configurado." }, 503);
  const user = await authenticatedUser(request, env.DB);
  if (!user) return json({ error: "Sessão online expirada." }, 401);

  const row = await env.DB.prepare(
    "SELECT data_json, updated_at FROM user_state WHERE user_id = ?"
  ).bind(user.id).first();

  return json({
    user: { username: user.username },
    state: row ? JSON.parse(row.data_json) : null,
    updatedAt: row ? row.updated_at : 0,
  });
}

export async function onRequestPut({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "Origem não permitida." }, 403);
  if (!env.DB) return json({ error: "O banco D1 ainda não está configurado." }, 503);

  const user = await authenticatedUser(request, env.DB);
  if (!user) return json({ error: "Sessão online expirada." }, 401);

  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, 400);
  if (!parsed.data || typeof parsed.data !== "object" || Array.isArray(parsed.data)) {
    return json({ error: "Dados de sincronização inválidos." }, 400);
  }

  const state = parsed.data.state;
  if (!isObject(state) || !isObject(state.progress) || !isObject(state.settings)) {
    return json({ error: "Formato de progresso inválido." }, 400);
  }
  if (!["piano", "violao"].includes(state.settings.instrumento)) {
    return json({ error: "Instrumento inválido." }, 400);
  }

  const dataJson = JSON.stringify({
    progress: state.progress,
    settings: { instrumento: state.settings.instrumento },
  });
  if (new TextEncoder().encode(dataJson).length > 262144) {
    return json({ error: "O progresso excede o limite permitido." }, 413);
  }

  const updatedAt = Date.now();
  await env.DB.prepare(
    "INSERT INTO user_state (user_id, data_json, updated_at) VALUES (?, ?, ?) " +
    "ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at"
  ).bind(user.id, dataJson, updatedAt).run();

  return json({ updatedAt });
}
