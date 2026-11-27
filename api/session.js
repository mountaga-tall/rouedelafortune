import { ensureSchema, getSql } from "../lib/server/db.js";
import { getCustomerId } from "../lib/server/auth.js";
import { json, methodNotAllowed } from "../lib/server/http.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return methodNotAllowed(res, ["GET"]);
  const customerId = getCustomerId(req);
  if (!customerId) return json(res, 401, { authenticated: false });

  try {
    await ensureSchema();
    const sql = getSql();

    await sql\`
      UPDATE customer_receipts
      SET status = 'approved', reserved_challenge_id = NULL, reserved_until = NULL
      WHERE customer_id = \${customerId}::uuid
        AND status = 'reserved' AND reserved_until <= NOW()
    \`;
    await sql\`
      UPDATE spin_challenges
      SET completed_at = NOW()
      WHERE customer_id = \${customerId}::uuid
        AND completed_at IS NULL AND expires_at <= NOW()
    \`;

    const rows = await sql\`
      SELECT c.first_name, c.last_name, c.phone, c.email,
        (SELECT COUNT(*)::int FROM customer_receipts r
          WHERE r.customer_id = c.id AND r.status = 'approved') AS approved_receipts,
        (SELECT COUNT(*)::int FROM customer_receipts r
          WHERE r.customer_id = c.id AND r.status IN ('pending', 'reserved')) AS pending_receipts,
        (SELECT COUNT(*)::int FROM customer_receipts r
          WHERE r.customer_id = c.id AND r.status = 'reserved') AS reserved_receipts,
        (SELECT COUNT(*)::int FROM customer_receipts r
          WHERE r.customer_id = c.id AND r.status = 'rejected') AS rejected_receipts
      FROM customers c WHERE c.id = \${customerId}::uuid LIMIT 1
    \`;
    if (!rows.length) return json(res, 401, { authenticated: false });

    return json(res, 200, {
      authenticated: true,
      firstName: rows[0].first_name,
      lastName: rows[0].last_name,
      phone: rows[0].phone,
      email: rows[0].email,
      canPlay: Number(rows[0].approved_receipts) > 0,
      pendingReceipts: Number(rows[0].pending_receipts),
      reservedReceipts: Number(rows[0].reserved_receipts),
      rejectedReceipts: Number(rows[0].rejected_receipts)
    });
  } catch (error) {
    console.error("Erreur session EL PATRÓN:", error?.message || "Erreur inconnue");
    return json(res, 500, { error: "Vérification de session indisponible." });
  }
}
