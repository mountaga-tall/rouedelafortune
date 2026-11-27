import { createHash } from "node:crypto";

export function normalizeTicketNumber(value) {
  const display = String(value || "").trim().toUpperCase().replace(/\s+/g, " ");
  const normalized = display.replace(/[\s\-\/#.:]/g, "");
  if (display.length > 40 || !/^[A-Z0-9]{4,40}$/.test(normalized)) {
    throw new Error("Numéro de ticket invalide. Vérifiez le numéro imprimé sur le reçu (4 à 40 lettres ou chiffres).");
  }
  return { display, normalized };
}

export function parseReceiptDataUrl(value) {
  if (typeof value !== "string" || value.length > 2_500_000) {
    throw new Error("Ajoutez une photo du reçu de moins de 1,8 Mo après compression.");
  }
  const match = value.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) throw new Error("Le reçu doit être une photo JPEG valide.");
  const buffer = Buffer.from(match[1], "base64");
  if (buffer.length < 6 || buffer.length > 1_800_000 ||
      buffer.toString("base64") !== match[1] ||
      buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff ||
      buffer[buffer.length-2] !== 0xff || buffer[buffer.length-1] !== 0xd9) {
    throw new Error("La photo du reçu est illisible ou trop volumineuse.");
  }
  return { buffer, size: buffer.length, sha256: createHash("sha256").update(buffer).digest("hex") };
}
