"use strict";

const list = document.getElementById("history-list");
const message = document.getElementById("history-message");
const formatDate = value => new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short"
}).format(new Date(value));
const formatDueDate = value => new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeZone: "UTC"
}).format(new Date(`${value}T00:00:00Z`));

async function logout() {
  await fetch("/api/logout", { method: "POST" });
  window.location.assign("/login.html");
}

function renderRecord(record) {
  const statusLabels = { submitted: "À valider", approved: "Validée", rejected: "Refusée" };
  const proofs = record.proofs?.length ? record.proofs : [{
    name: record.proof_name,
    mime: record.proof_mime,
    url: record.proofUrl
  }];
  const proofItems = proofs.map(proof => `
    <li class="history-proof">
      ${proof.mime.startsWith("image/")
        ? `<img src="${proof.url}" alt="Aperçu de ${escapeHtml(proof.name)}">`
        : `<span class="file-type">${escapeHtml(proof.name.split(".").pop().toUpperCase())}</span>`}
      <div class="history-proof-details">
        <strong>${escapeHtml(proof.name)}</strong>
        <a href="${proof.url}" target="_blank" rel="noopener">Ouvrir / télécharger</a>
      </div>
    </li>
  `).join("");
  const events = record.events.map(event => `
    <div class="history-event">${escapeHtml(event.actor_name)} · ${escapeHtml(event.action)} · ${formatDate(event.created_at)}${event.note ? ` — ${escapeHtml(event.note)}` : ""}</div>
  `).join("");
  const decision = `<p class="history-meta">${record.reviewer_name ? `Décision de ${escapeHtml(record.reviewer_name)} le ${formatDate(record.reviewed_at)}` : ""}${record.review_note ? ` — ${escapeHtml(record.review_note)}` : ""}</p>`;
  return `
    <article class="history-record">
      <div class="history-top">
        <h2>${escapeHtml(record.task_id)} — ${escapeHtml(record.task_title)}</h2>
        <span class="history-meta">${formatDate(record.submitted_at)}</span>
      </div>
      <p class="history-meta">${escapeHtml(record.display_name)} (@${escapeHtml(record.username)}) · Équipe ${escapeHtml(record.teamName)} · Attribuée à ${escapeHtml(record.task_assignee)} · ${record.task_points} pts · Échéance ${formatDueDate(record.task_due_at)}</p>
      <p>${escapeHtml(record.task_description)}</p>
      <p class="tid">${escapeHtml(statusLabels[record.status] || record.status)}</p>
      <h3>Preuves envoyées (${proofs.length})</h3>
      <ul class="history-proofs">${proofItems}</ul>
      ${events}
      ${decision}
    </article>
  `;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

async function loadHistory() {
  message.textContent = "Chargement de l'historique…";
  try {
    const response = await fetch("/api/history", { cache: "no-store" });
    const result = await response.json();
    if (response.status === 401 || response.status === 403) {
      window.location.assign("/login.html");
      return;
    }
    if (!response.ok) throw new Error(result.error || "Impossible de charger l'historique.");
    list.innerHTML = result.records.map(renderRecord).join("");
    message.textContent = result.records.length
      ? `${result.records.length} décision(s) dans l'historique.`
      : "Aucune tâche validée ou refusée pour le moment.";
  } catch (error) {
    message.textContent = error.message || "Impossible de charger l'historique.";
  }
}

document.getElementById("logout-button").addEventListener("click", logout);
document.getElementById("refresh-history").addEventListener("click", loadHistory);

fetch("/api/session", { cache: "no-store" })
  .then(async response => {
    if (!response.ok) throw new Error("Impossible de vérifier la session. Réessaie dans un instant.");
    return response.json();
  })
  .then(({ user }) => {
    if (!user || user.role !== "admin") {
      window.location.replace("/login.html");
      return;
    }
    document.getElementById("admin-label").textContent = `Connecté : ${user.displayName}`;
    loadHistory();
  })
  .catch(() => window.location.replace("/login.html"));
