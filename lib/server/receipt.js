export function normalizeTicketNumber(value) {
  const display = String(value || "").trim().toUpperCase().replace(/\s+/g, " ");
  const normalized = display.replace(/[^A-Z0-9]/g, "");
  if (display.length > 40 || normalized.length < 4 || normalized.length > 40) {
    throw new Error("Numéro de ticket invalide. Saisissez le numéro imprimé sur votre ticket (4 à 40 lettres ou chiffres).");
  }
  return { display, normalized };
}
