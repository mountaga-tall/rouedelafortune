import { ensureSchema, getSql } from "../lib/server/db.js";
import { setCustomerSession } from "../lib/server/auth.js";
import { json, methodNotAllowed, originAllowed, readJson } from "../lib/server/http.js";
import { normalizeTicketNumber } from "../lib/server/receipt.js";

const PRIVACY_NOTICE_VERSION = "2026-11-28-v3";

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

  try {
    const body = await readJson(req, 16_384);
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
    try {
      ticket = normalizeTicketNumber(body.receiptTicketNumber);
    } catch (error) {
      return json(res, 400, { error: error.message || "Numéro de ticket invalide." });
    }

    await ensureSchema();
    const sql = getSql();

    // Contrôle rapide pour afficher un message clair. L'index UNIQUE en base
    // reste la protection définitive contre deux demandes simultanées.
    const existing = await sql`
      SELECT id FROM customer_receipts
      WHERE ticket_number_normalized = ${ticket.normalized}
      LIMIT 1
    `;
    if (existing.length) {
      return json(res, 409, {
        error: "Ce numéro de ticket a déjà été enregistré. Chaque ticket ne peut être utilisé qu'une seule fois."
      });
    }

    const customers = await sql`
      INSERT INTO customers (
        first_name, last_name, phone, email, privacy_notice_version,
        privacy_consent_at, marketing_consent, marketing_consent_at,
        last_seen_at, updated_at
      )
      VALUES (
        ${firstName}, ${lastName}, ${phone}, ${email}, ${PRIVACY_NOTICE_VERSION},
        NOW(), ${marketingConsent},
        CASE WHEN ${marketingConsent} THEN NOW() ELSE NULL END,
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
    `;
    const customerId = customers[0].id;

    // La contrainte UNIQUE sur ticket_number_normalized protège aussi contre
    // les inscriptions concurrentes et les variantes de casse/ponctuation.
    const saved = await sql`
      INSERT INTO customer_receipts (
        customer_id, ticket_number, ticket_number_normalized, status
      )
      VALUES (
        ${customerId}::uuid, ${ticket.display}, ${ticket.normalized}, 'pending'
      )
      RETURNING id
    `;

    setCustomerSession(res, customerId);
    return json(res, 201, {
      ok: true,
      participant: { firstName: customers[0].first_name },
      receiptStatus: "pending",
      message: "Numéro de ticket enregistré. L'équipe EL PATRÓN vérifie le ticket dans le système de caisse ; votre tour sera débloqué après validation."
    });
  } catch (error) {
    if (error?.code === "23505") {
      return json(res, 409, {
        error: "Ce numéro de ticket a déjà été enregistré. Chaque ticket ne peut être utilisé qu'une seule fois."
      });
    }
    console.error("Erreur inscription EL PATRÓN:", error?.message || "Erreur inconnue");
    const status = Number(error?.statusCode) === 413 ? 413 : 500;
    return json(res, status, {
      error: status === 413
        ? "Les informations envoyées sont trop volumineuses."
        : "Impossible d'enregistrer votre inscription pour le moment. Réessayez."
    });
  }
}
