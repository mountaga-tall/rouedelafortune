import { randomUUID } from "node:crypto";
import { put, del } from "@vercel/blob";
import { ensureSchema, getSql } from "../lib/server/db.js";
import { setCustomerSession } from "../lib/server/auth.js";
import { json, methodNotAllowed, originAllowed, readJson } from "../lib/server/http.js";
import { normalizeTicketNumber, parseReceiptDataUrl } from "../lib/server/receipt.js";

const PRIVACY_NOTICE_VERSION = "2026-11-27-v2";

function normalizePhone(value) {
  let phone = String(value || "").trim().replace(/[\s().-]/g, "");
  if (/^0\d{9}$/.test(phone)) phone = "+225" + phone.slice(1);
  else if (/^225\d{8,10}$/.test(phone)) phone = "+" + phone;
  if (!/^\+\d{8,15}$/.test(phone)) return null;
  return phone;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return methodNotAllowed(res, ["POST"]);
  if (!originAllowed(req)) return json(res, 403, { error: "Origine non autorisée." });
  let uploadedPathname = null;
  let oldRejectedPathname = null;

  try {
    const body = await readJson(req, 2_650_000);
    if (body.website) return json(res, 400, { error: "Inscription invalide." });

    const firstName = String(body.firstName || "").trim().replace(/\s+/g, " ");
    const lastName = String(body.lastName || "").trim().replace(/\s+/g, " ");
    const email = String(body.email || "").trim().toLowerCase();
    const phone = normalizePhone(body.phone);
    const privacyConsent = body.privacyConsent === true;
    const marketingConsent = body.marketingConsent === true;

    if (firstName.length < 2 || firstName.length > 80) return json(res, 400, { error: "Le prénom doit contenir entre 2 et 80 caractères." });
    if (lastName.length < 2 || lastName.length > 80) return json(res, 400, { error: "Le nom doit contenir entre 2 et 80 caractères." });
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(res, 400, { error: "Adresse e-mail invalide." });
    if (!phone) return json(res, 400, { error: "Téléphone invalide. Exemple : 07 00 00 00 00." });
    if (!privacyConsent) return json(res, 400, { error: "Le consentement au traitement des données est nécessaire pour participer." });

    let ticket;
    let receipt;
    try {
      ticket = normalizeTicketNumber(body.receiptTicketNumber);
      receipt = parseReceiptDataUrl(body.receiptDataUrl);
    } catch (error) {
      return json(res, 400, { error: error.message || "Numéro ou photo du reçu invalide." });
    }

    await ensureSchema();
    const sql = getSql();
    const customerRows = await sql\`SELECT id FROM customers WHERE email = \${email} LIMIT 1\`;
    const knownCustomerId = customerRows[0]?.id || null;
    const existingRows = await sql\`
      SELECT id, customer_id, status, image_pathname
      FROM customer_receipts
      WHERE ticket_number_normalized = \${ticket.normalized}
      LIMIT 1
    \`;
    const existing = existingRows[0] || null;

    if (existing && (
      String(existing.customer_id) !== String(knownCustomerId) ||
      existing.status !== "rejected"
    )) {
      return json(res, 409, { error: "Ce numéro de ticket a déjà été enregistré. Chaque ticket donne droit à un seul tour." });
    }

    const duplicateImage = await sql\`
      SELECT id FROM customer_receipts
      WHERE image_sha256 = \${receipt.sha256}
        AND (\${existing?.id || null}::uuid IS NULL OR id <> \${existing?.id || null}::uuid)
      LIMIT 1
    \`;
    if (duplicateImage.length) return json(res, 409, { error: "Cette photo de reçu a déjà été utilisée." });

    const customers = await sql\`
      INSERT INTO customers (
        first_name, last_name, phone, email, privacy_notice_version,
        privacy_consent_at, marketing_consent, marketing_consent_at,
        last_seen_at, updated_at
      )
      VALUES (
        \${firstName}, \${lastName}, \${phone}, \${email}, \${PRIVACY_NOTICE_VERSION},
        NOW(), \${marketingConsent},
        CASE WHEN \${marketingConsent} THEN NOW() ELSE NULL END,
        NOW(), NOW()
      )
      ON CONFLICT (email) DO UPDATE SET
        first_name = EXCLUDED.first_name,
        last_name = EXCLUDED.last_name,
        phone = EXCLUDED.phone,
        privacy_notice_version = EXCLUDED.privacy_notice_version,
        privacy_consent_at = NOW(),
        marketing_consent = EXCLUDED.marketing_consent,
        marketing_consent_at = EXCLUDED.marketing_consent_at,
        last_seen_at = NOW(),
        updated_at = NOW()
      RETURNING id, first_name
    \`;
    const customerId = customers[0].id;
    if (existing && String(existing.customer_id) !== String(customerId)) {
      return json(res, 409, { error: "Ce numéro de ticket est déjà associé à un autre compte." });
    }

    const blob = await put(
      \`receipts/\${customerId}/\${randomUUID()}.jpg\`,
      receipt.buffer,
      { access: "private", contentType: "image/jpeg", addRandomSuffix: true }
    );
    uploadedPathname = blob.pathname;

    let saved;
    if (existing) {
      oldRejectedPathname = existing.image_pathname;
      saved = await sql\`
        UPDATE customer_receipts
        SET ticket_number = \${ticket.display}, image_pathname = \${blob.pathname},
            image_sha256 = \${receipt.sha256}, status = 'pending',
            submitted_at = NOW(), reviewed_at = NULL,
            reserved_challenge_id = NULL, reserved_until = NULL, consumed_at = NULL
        WHERE id = \${existing.id}::uuid
          AND customer_id = \${customerId}::uuid AND status = 'rejected'
        RETURNING id
      \`;
    } else {
      saved = await sql\`
        INSERT INTO customer_receipts (
          customer_id, ticket_number, ticket_number_normalized,
          image_pathname, image_sha256, status
        )
        VALUES (
          \${customerId}::uuid, \${ticket.display}, \${ticket.normalized},
          \${blob.pathname}, \${receipt.sha256}, 'pending'
        )
        RETURNING id
      \`;
    }

    if (!saved.length) {
      await del(blob.pathname, { access: "private" });
      uploadedPathname = null;
      return json(res, 409, { error: "Ce numéro de ticket est déjà utilisé ou a été traité." });
    }

    uploadedPathname = null;
    if (oldRejectedPathname && oldRejectedPathname !== blob.pathname) {
      try { await del(oldRejectedPathname, { access: "private" }); }
      catch (error) { console.warn("Ancienne photo de reçu non supprimée:", error?.message || "Erreur inconnue"); }
    }

    setCustomerSession(res, customerId);
    return json(res, 201, {
      ok: true,
      participant: { firstName: customers[0].first_name },
      receiptStatus: "pending",
      message: "Reçu envoyé. L'équipe EL PATRÓN vérifie le numéro, le montant et la date ; votre tour sera débloqué après validation."
    });
  } catch (error) {
    if (uploadedPathname) {
      try { await del(uploadedPathname, { access: "private" }); } catch {}
    }
    if (error?.code === "23505") return json(res, 409, { error: "Ce numéro de ticket ou cette photo a déjà été utilisé." });
    console.error("Erreur inscription EL PATRÓN:", error?.message || "Erreur inconnue");
    const status = Number(error?.statusCode) === 413 ? 413 : 500;
    return json(res, status, {
      error: status === 413
        ? "La photo est trop volumineuse. Reprenez-la ou compressez-la avant l'envoi."
        : "Impossible d'enregistrer le reçu pour le moment. Réessayez."
    });
  }
}

export const config = { api: { bodyParser: { sizeLimit: "3mb" } } };
