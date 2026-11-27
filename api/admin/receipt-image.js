import { Readable } from "node:stream";
import { get } from "@vercel/blob";
import { ensureSchema, getSql } from "../../lib/server/db.js";
import { isAdmin } from "../../lib/server/auth.js";
import { json, methodNotAllowed } from "../../lib/server/http.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return methodNotAllowed(res, ["GET"]);
  if (!isAdmin(req)) return json(res, 401, { error: "Authentification administrateur requise." });

  const receiptId = String(req.query?.receiptId || "");
  if (!/^[0-9a-f-]{36}$/i.test(receiptId)) return json(res, 400, { error: "Identifiant de reçu invalide." });

  try {
    await ensureSchema();
    const sql = getSql();
    const rows = await sql\`
      SELECT image_pathname FROM customer_receipts
      WHERE id = \${receiptId}::uuid LIMIT 1
    \`;
    if (!rows.length) return json(res, 404, { error: "Reçu introuvable." });

    const blob = await get(rows[0].image_pathname, { access: "private" });
    if (!blob || blob.statusCode !== 200) return json(res, 404, { error: "Photo du reçu introuvable." });

    res.statusCode = 200;
    res.setHeader("Content-Type", blob.blob.contentType || "image/jpeg");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    Readable.fromWeb(blob.stream).pipe(res);
  } catch (error) {
    console.error("Erreur lecture photo reçu EL PATRÓN:", error?.message || "Erreur inconnue");
    return json(res, 500, { error: "Impossible d'afficher la photo du reçu." });
  }
}
