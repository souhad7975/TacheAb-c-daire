"use strict";

const TASKS_MIN = [
  { id: "V1", team: 0, phase: 0, pts: 20, assignedTo: "Kwami", assignedUsername: "kwami" },
  { id: "V2", team: 0, phase: 1, pts: 30, assignedTo: "Abdou", assignedUsername: "abdou" },
  { id: "V3", team: 0, phase: 2, pts: 30, assignedTo: "Abdou", assignedUsername: "abdou" },
  { id: "V4", team: 0, phase: 3, pts: 40, assignedTo: "Kwami", assignedUsername: "kwami" },
  { id: "V5", team: 0, phase: 4, pts: 40, assignedTo: "Kwami", assignedUsername: "kwami" },
  { id: "A1", team: 1, phase: 0, pts: 20, assignedTo: "Wassi", assignedUsername: "wassi" },
  { id: "A2", team: 1, phase: 1, pts: 25, assignedTo: "Irène", assignedUsername: "irene" },
  { id: "A3", team: 1, phase: 2, pts: 30, assignedTo: "Wassi", assignedUsername: "wassi" },
  { id: "A4", team: 1, phase: 3, pts: 40, assignedTo: "Wassi", assignedUsername: "wassi" },
  { id: "A5", team: 1, phase: 4, pts: 30, assignedTo: "Irène", assignedUsername: "irene" },
  { id: "A6", team: 1, phase: 5, pts: 40, assignedTo: "Wassi", assignedUsername: "wassi" },
  { id: "A7", team: 1, phase: 5, pts: 30, assignedTo: "Irène", assignedUsername: "irene" },
  { id: "M1", team: 2, phase: 0, pts: 20, assignedTo: "Bienvenu", assignedUsername: "bienvenu" },
  { id: "M2", team: 2, phase: 1, pts: 25, assignedTo: "Bienvenu", assignedUsername: "bienvenu" },
  { id: "M3", team: 2, phase: 2, pts: 30, assignedTo: "Bienvenu", assignedUsername: "bienvenu" },
  { id: "M4", team: 2, phase: 3, pts: 40, assignedTo: "Souhad", assignedUsername: "souhad" },
  { id: "M5", team: 2, phase: 4, pts: 30, assignedTo: "Bienvenu", assignedUsername: "bienvenu" },
  { id: "M6", team: 2, phase: 5, pts: 30, assignedTo: "Bienvenu", assignedUsername: "bienvenu" },
  { id: "M7", team: 2, phase: 5, pts: 25, assignedTo: "Souhad", assignedUsername: "souhad" },
  { id: "M8", team: 2, phase: 5, pts: 10, assignedTo: "Souhad", assignedUsername: "souhad" },
  { id: "F1", team: -1, phase: 6, pts: 100, assignedTo: "Responsable du projet", assignedUsername: "responsable-du-projet" }
];
const DEPS = {
  A2: ["V2"], M2: ["V2"], A3: ["V3"], M3: ["V2", "V3"],
  A4: ["V4"], M4: ["V3", "V4"], M5: ["V4"], M6: ["V4"], V5: ["A5"]
};
const TEAM_NAMES = {
  vendeur: "Vendeur",
  acheteur: "Acheteur",
  mobile: "Mobile et suivi",
  backend: "Backend",
  securite: "Sécurité"
};
const MAX_PROOF_FILES = 5;
const MAX_PROOF_FILE_BYTES = 5 * 1024 * 1024;
const MAX_PROOF_TOTAL_BYTES = 15 * 1024 * 1024;
const MIME_BY_EXTENSION = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain"
};
const ACCEPTED_PROOF_MIMES = new Set(Object.values(MIME_BY_EXTENSION));
const pending = new Map();
const previewUrls = new Map();
let currentUser = null;
let approvedTasks = new Set();
let mySubmissions = {};
let latestSubmissions = {};
let pendingTaskIds = new Set();

const esc = value => String(value ?? "").replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);
const message = text => {
  const element = document.getElementById("msg");
  if (element) element.textContent = text || "";
};
const formatDate = value => new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium", timeStyle: "short"
}).format(new Date(value));
const formatDueDate = value => new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium", timeZone: "UTC"
}).format(new Date(`${value}T00:00:00Z`));
const fileMime = file => {
  if (ACCEPTED_PROOF_MIMES.has(file.type)) return file.type;
  const extension = file.name.split(".").pop().toLowerCase();
  return file.type === "" || file.type === "application/octet-stream"
    ? MIME_BY_EXTENSION[extension] || ""
    : file.type;
};
const formatFileSize = bytes => bytes < 1024
  ? `${bytes} o`
  : bytes < 1024 * 1024
    ? `${Math.round(bytes / 1024)} Ko`
    : `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;

function renderReviewRecord(record) {
  const proofs = record.proofs?.length ? record.proofs : [{
    name: record.proof_name,
    mime: record.proof_mime,
    url: record.proofUrl
  }];
  const proofItems = proofs.map(proof => `
    <li class="history-proof">
      ${(proof.mime || "").startsWith("image/")
        ? `<img src="${esc(proof.url)}" alt="Aperçu de ${esc(proof.name)}">`
        : `<span class="file-type">${esc(proof.name.split(".").pop().toUpperCase())}</span>`}
      <div class="history-proof-details">
        <strong>${esc(proof.name)}</strong>
        <a href="${esc(proof.url)}" target="_blank" rel="noopener">Ouvrir / télécharger</a>
      </div>
    </li>
  `).join("");
  return `
    <article class="history-record review-record">
      <div class="history-top">
        <h3>${esc(record.task_id)} — ${esc(record.task_title)}</h3>
        <span class="history-meta">${formatDate(record.submitted_at)}</span>
      </div>
      <p class="history-meta">${esc(record.display_name)} (@${esc(record.username)}) · Équipe ${esc(record.teamName)} · Attribuée à ${esc(record.task_assignee)} · ${record.task_points} pts · Échéance ${formatDueDate(record.task_due_at)}</p>
      <p>${esc(record.task_description)}</p>
      <h4>Preuves envoyées (${proofs.length})</h4>
      <ul class="history-proofs">${proofItems}</ul>
      <label class="meta" for="review-note-${record.id}">Commentaire (facultatif)</label>
      <textarea class="review-note" id="review-note-${record.id}" maxlength="500" rows="2"></textarea>
      <div class="history-actions">
        <button class="history-action" data-queue-review="approved" data-id="${record.id}">Valider</button>
        <button class="history-action reject" data-queue-review="rejected" data-id="${record.id}">Refuser</button>
      </div>
    </article>
  `;
}

async function loadReviewQueue() {
  const queueMessage = document.getElementById("review-queue-message");
  queueMessage.textContent = "Chargement des travaux à vérifier…";
  const response = await fetch("/api/review-queue", { cache: "no-store" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Impossible de charger les travaux à vérifier.");
  const queue = document.getElementById("review-queue-list");
  queue.innerHTML = result.records.map(renderReviewRecord).join("");
  queueMessage.textContent = result.records.length
    ? `${result.records.length} envoi(s) en attente de vérification.`
    : "Aucun travail n'attend de vérification.";
}

function releasePreviews(taskId) {
  for (const url of previewUrls.get(taskId) || []) {
    if (url) URL.revokeObjectURL(url);
  }
  previewUrls.delete(taskId);
}

function missingFor(task) {
  const missing = [];
  if (task.team < 0) {
    TASKS_MIN.filter(item => item.phase === task.phase - 1)
      .forEach(item => { if (!approvedTasks.has(item.id)) missing.push(item.id); });
  } else {
    const chain = TASKS_MIN.filter(item => item.team === task.team).sort((a, b) => a.phase - b.phase);
    const index = chain.findIndex(item => item.id === task.id);
    if (index > 0 && !approvedTasks.has(chain[index - 1].id)) missing.push(chain[index - 1].id);
  }
  (DEPS[task.id] || []).forEach(id => { if (!approvedTasks.has(id)) missing.push(id); });
  return [...new Set(missing)];
}

function taskSlot(task) {
  const own = mySubmissions[task.id];
  const latest = latestSubmissions[task.id];
  if (approvedTasks.has(task.id)) {
    return `<div class="status ok">Tâche validée${own?.reviewed_at ? ` le ${formatDate(own.reviewed_at)}` : ""}</div>`;
  }
  if (currentUser?.role === "admin" && latest?.status === "submitted") {
    return `<div class="wait">Preuve reçue de ${esc(latest.submitted_by)} le ${formatDate(latest.submitted_at)} · <a href="/#suivi">à traiter dans Suivi</a></div>`;
  }
  if (own?.status === "submitted") {
    return `<div class="wait">Preuve envoyée le ${formatDate(own.submitted_at)} · en attente de validation</div>`;
  }
  if (!currentUser && pendingTaskIds.has(task.id)) {
    return `<div class="wait">Preuve envoyée · en attente de validation</div>`;
  }
  if (!currentUser) return `<div class="lk"><a href="/login.html">Connecte-toi</a> pour envoyer la preuve.</div>`;
  if (currentUser.role !== "admin" && task.team < 0) {
    return `<div class="lk">Cette tâche finale est réservée à l'administrateur.</div>`;
  }
  if (pendingTaskIds.has(task.id)) {
    return `<div class="wait">Une preuve est déjà en attente de validation.</div>`;
  }
  if (currentUser.role !== "admin" && TEAM_NAMES[currentUser.team] && task.team >= 0
    && task.team !== { vendeur: 0, acheteur: 1, mobile: 2 }[currentUser.team]) {
    return `<div class="lk">Tâche réservée à l'équipe ${esc(TEAM_NAMES[currentUser.team] === "Mobile et suivi" ? "Mobile" : TEAM_NAMES[currentUser.team])} : connecte-toi avec le compte de l'équipe concernée.</div>`;
  }
  if (currentUser.role !== "admin" && task.assignedUsername !== currentUser.username.toLowerCase()) {
    return `<div class="lk">Tâche assignée à ${esc(task.assignedTo)}.</div>`;
  }
  if (own?.status === "rejected") {
    const note = own.review_note ? ` — ${esc(own.review_note)}` : "";
    return `<div class="dep">Preuve refusée${note}. Tu peux envoyer une nouvelle preuve.</div>${uploadControl(task)}`;
  }
  const missing = missingFor(task);
  if (missing.length) return `<div class="lk">En attente de : ${esc(missing.join(", "))}</div>`;
  return uploadControl(task);
}

function uploadControl(task) {
  const files = pending.get(task.id) || [];
  let previews = previewUrls.get(task.id);
  if (files.length && !previews) {
    previews = files.map(file => fileMime(file).startsWith("image/")
      ? URL.createObjectURL(file)
      : null);
    previewUrls.set(task.id, previews);
  }
  const selectedFiles = files.map((file, index) => `
    <li class="proof-selection-item">
      ${previews?.[index] ? `<img class="proof-thumb" src="${esc(previews[index])}" alt="">` : `<span class="file-type">${esc(file.name.split(".").pop().toUpperCase())}</span>`}
      <span class="proof-file-details"><strong>${esc(file.name)}</strong><small>${formatFileSize(file.size)}</small></span>
    </li>
  `).join("");
  return `<div class="upload-panel">
    <label class="file-picker">Ajouter des fichiers
      <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,.docx,.txt" data-file="${esc(task.id)}" multiple>
    </label>
    <p class="upload-help">Jusqu'à ${MAX_PROOF_FILES} fichiers : images, PDF, DOCX ou TXT. 5 Mo par fichier, 15 Mo au total.</p>
    ${files.length ? `<ul class="proof-selection">${selectedFiles}</ul>` : ""}
    <div class="row"><button data-act="send" data-id="${esc(task.id)}" ${files.length ? "" : "disabled"}>Envoyer ${files.length || "les"} preuve${files.length > 1 || files.length === 0 ? "s" : ""}</button></div>
  </div>`;
}

function renderAll() {
  document.querySelectorAll(".act[data-tid]").forEach(element => {
    const task = TASKS_MIN.find(item => item.id === element.dataset.tid);
    if (task) element.innerHTML = taskSlot(task);
  });
}

async function loadState() {
  const response = await fetch("/api/tasks", { cache: "no-store" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Impossible de charger l'état des tâches.");
  approvedTasks = new Set(result.approvedTasks);
  mySubmissions = result.mySubmissions;
  latestSubmissions = result.latestSubmissions || {};
  pendingTaskIds = new Set(result.pendingTaskIds || []);
}

const menuToggle = document.getElementById("menu-toggle");
const sidebar = document.getElementById("site-sidebar");
const sidebarBackdrop = document.getElementById("sidebar-backdrop");
const sidebarClose = document.getElementById("sidebar-close");

function setSidebarOpen(open) {
  sidebar.classList.toggle("is-open", open);
  sidebar.setAttribute("aria-hidden", String(!open));
  menuToggle.setAttribute("aria-expanded", String(open));
  sidebarBackdrop.hidden = !open;
  document.body.classList.toggle("sidebar-open", open);
  if (open) sidebarClose.focus();
  else menuToggle.focus({ preventScroll: true });
}

menuToggle.addEventListener("click", () => setSidebarOpen(true));
sidebarClose.addEventListener("click", () => setSidebarOpen(false));
sidebarBackdrop.addEventListener("click", () => setSidebarOpen(false));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && sidebar.classList.contains("is-open")) {
    setSidebarOpen(false);
  }
});
sidebar.addEventListener("keydown", event => {
  if (event.key !== "Tab") return;
  const focusable = Array.from(sidebar.querySelectorAll('a[href]:not([hidden]),button:not([hidden])'))
    .filter(element => element.getClientRects().length);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

document.querySelectorAll(".sidebar-links a").forEach(link => {
  link.addEventListener("click", event => {
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    window.history.pushState(null, "", link.hash);
    setSidebarOpen(false);
    const headerHeight = document.querySelector("header.top").getBoundingClientRect().height;
    const targetTop = window.scrollY + target.getBoundingClientRect().top - headerHeight - 8;
    const previousBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, Math.max(0, targetTop));
    document.documentElement.style.scrollBehavior = previousBehavior;
  });
});

async function initialize() {
  const authLink = document.getElementById("auth-link");
  const historyLink = document.getElementById("history-link");
  const adminUsersLink = document.getElementById("admin-users-link");
  const leaderboardLink = document.getElementById("leaderboard-link");
  const userLabel = document.getElementById("user-label");
  const logoutButton = document.getElementById("logout-button");
  const accountIntro = document.getElementById("account-intro");
  const accountCta = document.getElementById("account-cta");
  const accountState = document.getElementById("account-state");
  try {
    const response = await fetch("/api/session", { cache: "no-store" });
    const result = await response.json();
    currentUser = result.user;
    if (!currentUser) {
      window.location.replace("/login.html");
      return;
    }
    if (currentUser) {
      authLink.hidden = true;
      userLabel.hidden = false;
      userLabel.textContent = `${currentUser.displayName} · ${currentUser.role === "admin" ? "Administrateur" : TEAM_NAMES[currentUser.team]}`;
      logoutButton.hidden = false;
      accountCta.hidden = true;
      accountState.hidden = false;
      accountState.textContent = currentUser.role === "admin"
        ? `Session active pour ${currentUser.displayName}. Le suivi, l'historique et les comptes sont accessibles dans le programme.`
        : `Session active · équipe ${TEAM_NAMES[currentUser.team]}. Les cartes indiquent les tâches qui te sont attribuées et disponibles.`;
      historyLink.hidden = currentUser.role !== "admin";
      adminUsersLink.hidden = currentUser.role !== "admin";
      leaderboardLink.hidden = false;
      accountIntro.textContent = currentUser.role === "admin"
        ? "Tu es connecté en tant qu'administrateur. Consulte Suivi pour traiter les preuves, puis Historique pour les décisions enregistrées."
        : ["backend", "securite"].includes(currentUser.team)
          ? `Tu es connecté à l'équipe ${TEAM_NAMES[currentUser.team]}. Aucune tâche dédiée n'est encore attribuée à cette équipe.`
          : `Tu es connecté à l'équipe ${TEAM_NAMES[currentUser.team]}. Envoie les preuves depuis les tâches débloquées.`;
      await loadState();
      if (currentUser.role === "admin") {
        document.getElementById("review-queue-panel").hidden = false;
        try {
          await loadReviewQueue();
        } catch (error) {
          document.getElementById("review-queue-message").textContent =
            error.message || "Impossible de charger les travaux à vérifier.";
        }
      }
    }
    renderAll();
    if (new URLSearchParams(location.search).has("access")) {
      message("La page historique est réservée aux administrateurs.");
    }
  } catch (error) {
    message(error.message || "Serveur indisponible. Lance le serveur pour envoyer des preuves.");
    renderAll();
  }

  logoutButton.addEventListener("click", async () => {
    await fetch("/api/logout", { method: "POST" });
    window.location.assign("/login.html");
  });
}

document.addEventListener("click", async event => {
  const reviewButton = event.target.closest("button[data-queue-review]");
  if (reviewButton) {
    const noteField = document.getElementById(`review-note-${reviewButton.dataset.id}`);
    reviewButton.disabled = true;
    message("Enregistrement de la décision…");
    try {
      const response = await fetch(`/api/submissions/${reviewButton.dataset.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: reviewButton.dataset.queueReview,
          note: noteField.value
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "La décision n'a pas été enregistrée.");
      await Promise.all([loadReviewQueue(), loadState()]);
      renderAll();
      message(result.status === "approved"
        ? "Tâche validée et ajoutée à l'historique."
        : "Envoi refusé et décision ajoutée à l'historique.");
    } catch (error) {
      message(error.message || "La décision n'a pas été enregistrée.");
      reviewButton.disabled = false;
    }
    return;
  }

  const button = event.target.closest("button[data-act]");
  if (!button || button.dataset.act !== "send") return;
  const files = pending.get(button.dataset.id);
  if (!files?.length) return;
  button.disabled = true;
  message(`Préparation de ${files.length} preuve(s)…`);
  try {
    const encodedFiles = await Promise.all(files.map(file => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== "string") {
          reject(new Error(`Impossible de lire ${file.name}.`));
          return;
        }
        const base64 = reader.result.split(",", 2)[1];
        if (!base64) {
          reject(new Error(`Impossible de lire ${file.name}.`));
          return;
        }
        resolve({
          fileName: file.name,
          dataUrl: `data:${fileMime(file)};base64,${base64}`
        });
      };
      reader.onerror = () => reject(new Error(`Impossible de lire ${file.name}.`));
      reader.readAsDataURL(file);
    })));
    const response = await fetch("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId: button.dataset.id, files: encodedFiles })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "L'envoi a échoué.");
    pending.delete(button.dataset.id);
    releasePreviews(button.dataset.id);
    message(`${result.proofCount} preuve(s) envoyée(s). Elles apparaîtront dans l'historique de validation.`);
    await loadState();
    renderAll();
  } catch (error) {
    message(error.message || "L'envoi a échoué.");
    button.disabled = false;
  }
});

document.getElementById("refresh-review-queue").addEventListener("click", async () => {
  const button = document.getElementById("refresh-review-queue");
  button.disabled = true;
  try {
    await loadReviewQueue();
  } catch (error) {
    document.getElementById("review-queue-message").textContent =
      error.message || "Impossible de charger les travaux à vérifier.";
  } finally {
    button.disabled = false;
  }
});

document.addEventListener("change", event => {
  const input = event.target.closest("input[data-file]");
  if (!input) return;
  const files = Array.from(input.files || []);
  if (!files.length) return;
  if (files.length > MAX_PROOF_FILES) {
    message(`Tu peux joindre au maximum ${MAX_PROOF_FILES} fichiers à un envoi.`);
    input.value = "";
    return;
  }
  const unsupported = files.find(file => !ACCEPTED_PROOF_MIMES.has(fileMime(file)));
  if (unsupported) {
    message(`${unsupported.name} n'est pas dans un format accepté. Choisis une image, un PDF, un DOCX ou un TXT.`);
    input.value = "";
    return;
  }
  const oversized = files.find(file => file.size > MAX_PROOF_FILE_BYTES);
  if (oversized) {
    message(`${oversized.name} dépasse la limite de 5 Mo.`);
    input.value = "";
    return;
  }
  const totalBytes = files.reduce((total, file) => total + file.size, 0);
  if (totalBytes > MAX_PROOF_TOTAL_BYTES) {
    message("La taille totale des preuves ne peut pas dépasser 15 Mo.");
    input.value = "";
    return;
  }
  releasePreviews(input.dataset.file);
  pending.set(input.dataset.file, files);
  message("");
  renderAll();
});

initialize();
