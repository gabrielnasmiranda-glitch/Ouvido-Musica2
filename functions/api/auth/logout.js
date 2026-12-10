import {
  deleteSession,
  json,
  sameOrigin,
} from "../../_shared/auth.js";

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "Origem não permitida." }, 403);
  if (!env.DB) return json({ error: "O banco D1 ainda não está configurado." }, 503);

  const cookie = await deleteSession(request, env.DB);
  return new Response(null, {
    status: 204,
    headers: {
      "Cache-Control": "no-store",
      "Set-Cookie": cookie,
    },
  });
}
