const loginPanel = document.getElementById("loginPanel");
const dashboard = document.getElementById("dashboard");
const loginForm = document.getElementById("loginForm");
const loginButton = document.getElementById("loginButton");
const loginStatus = document.getElementById("loginStatus");
const adminPassword = document.getElementById("adminPassword");
const dashboardStatus = document.getElementById("dashboardStatus");
const customersTable = document.getElementById("customersTable");
const spinsTable = document.getElementById("spinsTable");
const searchForm = document.getElementById("searchForm");
const searchInput = document.getElementById("searchInput");
let latestCustomers = [];

function showStatus(target, message) {
  target.textContent = message || "";
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("fr-FR");
}

function cell(row, value, className) {
  const td = document.createElement("td");
  if (className) td.className = className;
  td.textContent = value == null || value === "" ? "—" : String(value);
  row.appendChild(td);
  return td;
}

function emptyRow(target, colspan, message) {
  const row = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = colspan;
  td.className = "empty-cell";
  td.textContent = message;
  row.appendChild(td);
  target.replaceChildren(row);
}

function renderCustomers(customers) {
  customersTable.replaceChildren();
  if (!customers.length) return emptyRow(customersTable, 7, "Aucun participant trouvé.");

  for (const customer of customers) {
    const row = document.createElement("tr");
    const name = document.createElement("td");
    name.textContent = customer.first_name + " " + customer.last_name;
    row.appendChild(name);
    cell(row, customer.phone);
    cell(row, customer.email);
    cell(row, customer.total_spins);
    cell(row, customer.total_wins);
    cell(row, customer.marketing_consent ? "Oui" : "Non");
    cell(row, formatDate(customer.created_at));
    customersTable.appendChild(row);
  }
}

function renderSpins(spins) {
  spinsTable.replaceChildren();
  if (!spins.length) return emptyRow(spinsTable, 6, "Aucune participation pour le moment.");

  for (const spin of spins) {
    const row = document.createElement("tr");
    cell(row, formatDate(spin.played_at));
    cell(row, spin.spin_number);
    cell(row, spin.first_name + " " + spin.last_name);
    cell(row, spin.phone);
    const result = document.createElement("td");
    const pill = document.createElement("span");
    pill.className = spin.is_win ? "win-pill" : "lose-pill";
    pill.textContent = spin.is_win ? "GAGNÉ · " + spin.prize_label : "PAS DE GAIN";
    result.appendChild(pill);
    row.appendChild(result);
    cell(row, spin.validation_code);
    spinsTable.appendChild(row);
  }
}


function renderReceiptReviews(receipts) {
  const target = document.getElementById("receiptReviewList");
  target.replaceChildren();
  if (!receipts.length) {
    const empty = document.createElement("p");
    empty.className = "empty-cell";
    empty.textContent = "Aucun reçu en attente de vérification.";
    target.appendChild(empty);
    return;
  }

  for (const receipt of receipts) {
    const card = document.createElement("article");
    card.className = "receipt-review-card";

    const imageLink = document.createElement("a");
    imageLink.href = "/api/admin/receipt-image?receiptId=" + encodeURIComponent(receipt.id);
    imageLink.target = "_blank";
    imageLink.rel = "noopener";
    imageLink.className = "receipt-review-image-link";

    const image = document.createElement("img");
    image.alt = "Photo du reçu " + receipt.ticket_number;
    image.loading = "lazy";
    image.className = "receipt-review-image";
    imageLink.appendChild(image);
    card.appendChild(imageLink);

    const ocrResult = document.createElement("p");
    ocrResult.className = "receipt-ocr-result";
    ocrResult.textContent = "Lecture automatique du ticket, du montant et de la date en cours…";
    card.appendChild(ocrResult);

    async function readReceiptFromImage() {
      try {
        if (image.decode) await image.decode();
        const { recognizeReceiptImage } = await import("./receipt-ocr.js");
        const scan = await recognizeReceiptImage(image);
        const normalize = value => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        const ticketMatches = Boolean(scan.ticketNumber) &&
          normalize(scan.ticketNumber) === normalize(receipt.ticket_number);
        const amountLabel = scan.amountCfa == null
          ? "non détecté"
          : scan.amountCfa.toLocaleString("fr-FR") + " F CFA" +
            (scan.amountCfa >= 4000 ? " (minimum atteint)" : " (inférieur à 4 000 F CFA)");
        const ticketLabel = !scan.ticketNumber
          ? "non détecté — comparer à la photo"
          : scan.ticketNumber + (ticketMatches ? " (correspond)" : " (DIFFÉRENT du numéro saisi)");
        ocrResult.textContent = [
          "LECTURE OCR INDICATIVE · " + scan.confidence + " % de confiance",
          "Numéro lu : " + ticketLabel,
          "Montant lu : " + amountLabel,
          "Date lue : " + (scan.date || "non détectée"),
          "Confirmez chaque information sur le reçu original avant toute décision."
        ].join("\n");
      } catch (error) {
        console.warn("OCR admin impossible:", error?.message || error);
        ocrResult.textContent = "Lecture OCR indisponible. Vérifiez manuellement le numéro, le montant et la date sur la photo.";
      }
    }

    image.addEventListener("load", readReceiptFromImage, { once: true });
    image.addEventListener("error", () => {
      ocrResult.textContent = "Impossible de charger la photo pour la lecture automatique.";
    }, { once: true });
    image.src = imageLink.href;

    const title = document.createElement("h4");
    title.textContent = "Ticket " + receipt.ticket_number;
    card.appendChild(title);

    const details = document.createElement("p");
    details.textContent = receipt.first_name + " " + receipt.last_name + " · " + receipt.phone;
    card.appendChild(details);

    const email = document.createElement("p");
    email.textContent = receipt.email;
    card.appendChild(email);

    const date = document.createElement("p");
    date.className = "receipt-review-date";
    date.textContent = "Reçu le " + formatDate(receipt.submitted_at);
    card.appendChild(date);

    const actions = document.createElement("div");
    actions.className = "receipt-review-actions";

    const approve = document.createElement("button");
    approve.type = "button";
    approve.textContent = "Valider le reçu";
    approve.className = "receipt-approve-button";
    approve.addEventListener("click", () => reviewReceipt(receipt.id, "approve", approve, reject));
    actions.appendChild(approve);

    const reject = document.createElement("button");
    reject.type = "button";
    reject.textContent = "Refuser";
    reject.className = "receipt-reject-button";
    reject.addEventListener("click", () => reviewReceipt(receipt.id, "reject", approve, reject));
    actions.appendChild(reject);

    card.appendChild(actions);
    target.appendChild(card);
  }
}

async function loadReceiptReviews() {
  const target = document.getElementById("receiptReviewList");
  try {
    const response = await fetch("/api/admin/receipts", {
      credentials: "same-origin",
      cache: "no-store"
    });
    const data = await response.json();
    if (response.status === 401) {
      dashboard.hidden = true;
      loginPanel.hidden = false;
      showStatus(loginStatus, "Votre session a expiré. Reconnectez-vous.");
      return;
    }
    if (!response.ok) throw new Error(data.error || "Impossible de charger les reçus.");
    renderReceiptReviews(data.receipts || []);
  } catch (error) {
    target.textContent = error.message || "Erreur de chargement des reçus.";
  }
}

async function reviewReceipt(receiptId, decision, approveButton, rejectButton) {
  approveButton.disabled = true;
  rejectButton.disabled = true;
  try {
    const response = await fetch("/api/admin/receipts", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ receiptId, decision })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Validation impossible.");
    showStatus(dashboardStatus, decision === "approve"
      ? "Ticket " + data.ticketNumber + " validé. Le tour est débloqué."
      : "Ticket " + data.ticketNumber + " refusé.");
    await loadReceiptReviews();
  } catch (error) {
    showStatus(dashboardStatus, error.message || "Erreur de validation.");
    approveButton.disabled = false;
    rejectButton.disabled = false;
  }
}

async function loadDashboard() {
  showStatus(dashboardStatus, "Chargement des données…");
  try {
    const query = new URLSearchParams();
    if (searchInput.value.trim()) query.set("search", searchInput.value.trim());
    const response = await fetch("/api/admin/data?" + query.toString(), {
      credentials: "same-origin",
      cache: "no-store"
    });
    const data = await response.json();
    if (response.status === 401) {
      dashboard.hidden = true;
      loginPanel.hidden = false;
      showStatus(loginStatus, "Votre session a expiré. Reconnectez-vous.");
      return;
    }
    if (!response.ok) throw new Error(data.error || "Chargement impossible.");

    latestCustomers = data.customers || [];
    document.getElementById("totalCustomers").textContent = data.totals?.customers ?? 0;
    document.getElementById("totalSpins").textContent = data.game?.totalSpins ?? data.totals?.spins ?? 0;
    document.getElementById("totalWins").textContent = data.totals?.wins ?? 0;
    document.getElementById("spinsUntilNextPrize").textContent = data.game?.prizePending
      ? "Lot réservé"
      : `${data.game?.spinsUntilNextPrize ?? 25} tours`;
    renderCustomers(latestCustomers);
    renderSpins(data.recentSpins || []);
    document.getElementById("truncatedNotice").hidden = !data.truncated;
    await loadReceiptReviews();
    showStatus(dashboardStatus, "");
  } catch (error) {
    showStatus(dashboardStatus, error.message || "Erreur réseau.");
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showStatus(loginStatus, "");
  loginButton.disabled = true;
  loginButton.textContent = "Connexion…";
  try {
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ password: adminPassword.value })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Connexion refusée.");
    adminPassword.value = "";
    loginPanel.hidden = true;
    dashboard.hidden = false;
    await loadDashboard();
  } catch (error) {
    showStatus(loginStatus, error.message || "Connexion impossible.");
  } finally {
    loginButton.disabled = false;
    loginButton.textContent = "Se connecter";
  }
});

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  loadDashboard();
});

document.getElementById("refreshButton").addEventListener("click", loadDashboard);

document.getElementById("logoutButton").addEventListener("click", async () => {
  try {
    const response = await fetch("/api/admin/logout", { method: "POST", credentials: "same-origin" });
    if (!response.ok) throw new Error("La déconnexion n'a pas pu être confirmée.");
    dashboard.hidden = true;
    loginPanel.hidden = false;
    showStatus(loginStatus, "Vous êtes déconnecté.");
  } catch (error) {
    showStatus(dashboardStatus, error.message || "Déconnexion impossible. Réessayez.");
  }
});

function csvValue(value) {
  let text = value == null ? "" : String(value);
  // Empêche l'exécution de formules lors de l'ouverture du CSV dans un tableur.
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

document.getElementById("exportButton").addEventListener("click", () => {
  const columns = [
    ["Prénom", "first_name"], ["Nom", "last_name"], ["Téléphone", "phone"],
    ["E-mail", "email"], ["Participations", "total_spins"], ["Gains", "total_wins"],
    ["Consentement offres", "marketing_consent"], ["Inscription", "created_at"]
  ];
  const lines = [
    columns.map(([label]) => csvValue(label)).join(";"),
    ...latestCustomers.map(customer => columns.map(([, key]) => {
      let value = customer[key];
      if (key === "marketing_consent") value = value ? "Oui" : "Non";
      if (key === "created_at") value = formatDate(value);
      return csvValue(value);
    }).join(";"))
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "contacts-el-patron.csv";
  link.click();
  URL.revokeObjectURL(url);
});

// Retrouve une session administrateur encore active après rechargement.
loadDashboard();
