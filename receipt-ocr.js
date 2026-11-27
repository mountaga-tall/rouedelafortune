const EXCLUDED_TICKET_WORDS = new Set([
  "TICKET", "FACTURE", "RECU", "REÇU", "NUMERO", "NUMÉRO", "REFERENCE",
  "REF", "DATE", "TOTAL", "MONTANT", "CLIENT", "CFA", "FCFA", "XOF", "NO"
]);

function validDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

function extractDate(text) {
  let match = text.match(/\b(20\d{2})[./-](0?[1-9]|1[0-2])[./-](0?[1-9]|[12]\d|3[01])\b/);
  if (match) return validDate(Number(match[1]), Number(match[2]), Number(match[3]));

  match = text.match(/\b(0?[1-9]|[12]\d|3[01])[./-](0?[1-9]|1[0-2])[./-](20\d{2})\b/);
  if (match) return validDate(Number(match[3]), Number(match[2]), Number(match[1]));
  return null;
}

function cleanTicketCandidate(value) {
  const candidate = String(value || "").trim().replace(/^[#:=\s]+|[.,;\s]+$/g, "").toUpperCase();
  const compact = candidate.replace(/[^A-Z0-9]/g, "");
  if (compact.length < 4 || compact.length > 40 || !/[0-9]/.test(compact)) return null;
  if (EXCLUDED_TICKET_WORDS.has(compact)) return null;
  return candidate;
}

function extractTicket(text) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const labelled = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (!/(ticket|facture|re[cç]u|num[eé]ro|réf|reference|\bn[°ºo]\b|\bno\b)/i.test(lines[index])) continue;
    for (const line of [lines[index], lines[index + 1] || ""]) {
      const tokens = line.match(/[A-Z0-9]{2,24}(?:[-/_.][A-Z0-9]{2,24})+|[A-Z0-9]{6,40}/gi) || [];
      for (const token of tokens) {
        const candidate = cleanTicketCandidate(token);
        if (candidate) {
          const digits = candidate.replace(/\D/g, "").length;
          labelled.push({ candidate, score: digits * 2 + candidate.length });
        }
      }
    }
  }
  if (labelled.length) return labelled.sort((a, b) => b.score - a.score)[0].candidate;

  const datedId = text.match(/\b20\d{6}[-/]?\d{5,10}\b/);
  if (datedId) return cleanTicketCandidate(datedId[0]);

  const candidates = (text.match(/\b[A-Z0-9]{2,24}(?:[-/_.][A-Z0-9]{2,24})+|[A-Z0-9]{6,40}\b/gi) || [])
    .map(cleanTicketCandidate)
    .filter(Boolean)
    .map(candidate => ({ candidate, score: candidate.replace(/\D/g, "").length * 2 + candidate.length }))
    .filter(item => item.candidate.replace(/\D/g, "").length >= 6);
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.candidate || null;
}

function amountFromLine(line) {
  const values = line.match(/\d[\d\s.,]*\d|\d+/g) || [];
  return values
    .map(value => Number(value.replace(/\D/g, "")))
    .filter(value => Number.isSafeInteger(value) && value >= 100 && value <= 20_000_000);
}

function extractAmount(text) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const ranked = [];
  for (const line of lines) {
    const hasTotalLabel = /\b(total|montant|net|payer|ttc|à payer|a payer)\b/i.test(line);
    const hasCurrency = /\b(cfa|fcfa|xof)\b/i.test(line);
    if (!hasTotalLabel && !hasCurrency) continue;
    const amounts = amountFromLine(line);
    if (!amounts.length) continue;
    const priority = (/ttc|net|à payer|a payer|payer/i.test(line) ? 3 : 0) + (hasTotalLabel ? 2 : 0);
    ranked.push({ amount: Math.max(...amounts), priority });
  }
  ranked.sort((a, b) => b.priority - a.priority || b.amount - a.amount);
  return ranked[0]?.amount ?? null;
}

export function parseReceiptOCRText(text, confidence = 0) {
  const rawText = String(text || "").replace(/\u00a0/g, " ");
  const safeConfidence = Number.isFinite(Number(confidence))
    ? Math.max(0, Math.min(100, Number(confidence)))
    : 0;

  return {
    ticketNumber: extractTicket(rawText),
    amountCfa: extractAmount(rawText),
    date: extractDate(rawText),
    confidence: Math.round(safeConfidence),
    text: rawText.trim().slice(0, 1600)
  };
}

let workerPromise = null;
let recognitionQueue = Promise.resolve();

export function recognizeReceiptImage(image) {
  const job = recognitionQueue.then(async () => {
    if (!globalThis.Tesseract?.createWorker) {
      throw new Error("Le moteur de lecture du reçu n'est pas disponible. Vérifiez votre connexion, puis réessayez.");
    }
    if (!workerPromise) {
      workerPromise = globalThis.Tesseract.createWorker("fra+eng").catch(error => {
        workerPromise = null;
        throw error;
      });
    }
    const worker = await workerPromise;
    const result = await worker.recognize(image);
    return parseReceiptOCRText(result?.data?.text || "", result?.data?.confidence || 0);
  });
  recognitionQueue = job.catch(() => {});
  return job;
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    const currentWorker = workerPromise;
    workerPromise = null;
    if (currentWorker) currentWorker.then(worker => worker.terminate()).catch(() => {});
  });
}
