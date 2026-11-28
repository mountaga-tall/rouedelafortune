import { ensureSchema, getSql } from "../../lib/server/db.js";
import { isAdmin } from "../../lib/server/auth.js";
import { json, methodNotAllowed, originAllowed, readJson } from "../../lib/server/http.js";

export default async function handler(req, res) {
  if (!isAdmin(req)) return json(res, 401, { error: "Authentification administrateur requise." });
  if (!originAllowed(req)) return json(res, 403, { error: "Origine non autorisée." });

  try {
    await ensureSchema();
    const sql = getSql();

    if (req.method === "GET") {
      const receipts = await sql`
        SELECT r.id, r.ticket_number, r.submitted_at,
               c.first_name, c.last_name, c.phone, c.email
        FROM customer_receipts r
        INNER JOIN customers c ON c.id = r.customer_id
        WHERE r.status = 'pending'
        ORDER BY r.submitted_at ASC
        LIMIT 100
      `;
      return json(res, 200, { receipts });
    }

    if (req.method === "POST") {
      const body = await readJson(req);
      const receiptId = String(body.receiptId || "");
      const decision = String(body.decision || "");
      if (!/^[0-9a-f-]{36}$/i.test(receiptId) || !["approve", "reject"].includes(decision)) {
        return json(res, 400, { error: "Décision ou ticket invalide." });
      }

      const status = decision === "approve" ? "approved" : "rejected";
      const rows = await sql`
        UPDATE customer_receipts
        SET status = ${status}, reviewed_at = NOW(),
            reserved_challenge_id = NULL, reserved_until = NULL
        WHERE id = ${receiptId}::uuid AND status = 'pending'
        RETURNING id, ticket_number
      `;
      if (!rows.length) {
        return json(res, 409, { error: "Ce ticket a déjà été traité ou n'est plus en attente." });
      }
      return json(res, 200, {
        ok: true, receiptId: rows[0].id,
        ticketNumber: rows[0].ticket_number, status
      });
    }

    return methodNotAllowed(res, ["GET", "POST"]);
  } catch (error) {
    console.error("Erreur validation des tickets EL PATRÓN:", error?.message || "Erreur inconnue");
    return json(res, 500, { error: "Impossible de traiter les tickets pour le moment." });
  }
}
