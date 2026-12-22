"use strict";

const list = document.getElementById("leaderboard-list");
const message = document.getElementById("leaderboard-message");
const formatPoints = value => `${value} pt${value === 1 ? "" : "s"}`;
const teamNames = {
  vendeur: "Vendeur",
  acheteur: "Acheteur",
  mobile: "Mobile et suivi",
  backend: "Backend",
  securite: "Sécurité"
};
let isAdmin = false;

async function logout() {
  await fetch("/api/logout", { method: "POST" });
  window.location.assign(isAdmin ? "/admin-login.html" : "/login.html");
}

async function loadLeaderboard() {
  message.textContent = "Calcul du classement…";
  try {
    const response = await fetch("/api/admin/leaderboard", { cache: "no-store" });
    const result = await response.json().catch(() => ({}));
    if (response.status === 401) {
      window.location.assign("/login.html");
      return;
    }
    if (response.status === 403) throw new Error("Cette page est réservée aux utilisateurs connectés.");
    if (!response.ok) throw new Error(result.error || `Impossible de charger le classement (HTTP ${response.status}).`);
    const records = result.records || [];
    list.replaceChildren(...records.map(record => {
      const row = document.createElement("tr");
      const team = teamNames[record.team] || record.team || "Sans équipe";
      const cells = [
        `#${record.rank}`,
        `${record.displayName} (@${record.username}) · ${team}${record.accountExists ? "" : " · compte à créer"}`,
        formatPoints(record.scorePoints),
        `${formatPoints(record.onTimePoints)} · ${record.onTimeTasks} tâche(s)`,
        `${formatPoints(record.latePoints)} · ${record.lateTasks} tâche(s)`,
        `${formatPoints(record.pendingPoints)} · ${record.pendingTasks} tâche(s)`,
        `${formatPoints(record.undeliveredPoints)} · ${record.undeliveredTasks} tâche(s)`,
        formatPoints(record.overduePenaltyPoints)
      ];
      for (const [index, value] of cells.entries()) {
        const cell = document.createElement(index === 0 ? "th" : "td");
        if (index === 0) cell.scope = "row";
        cell.textContent = value;
        row.append(cell);
      }
      return row;
    }));
    message.textContent = records.length
      ? `${records.length} membre(s) classé(s). Score basé sur les dernières décisions validées.`
      : "Aucune tâche assignée à afficher.";
  } catch (error) {
    message.textContent = error.message || "Impossible de charger le classement.";
  }
}

document.getElementById("logout-button").addEventListener("click", logout);
document.getElementById("refresh-leaderboard").addEventListener("click", loadLeaderboard);

fetch("/api/session", { cache: "no-store" })
  .then(async response => {
    if (!response.ok) throw new Error("Impossible de vérifier la session. Réessaie dans un instant.");
    return response.json();
  })
  .then(({ user }) => {
    if (!user) {
      window.location.replace("/login.html");
      return;
    }
    document.getElementById("user-label").textContent = `Connecté : ${user.displayName}`;
    isAdmin = user.role === "admin";
    document.getElementById("history-link").hidden = user.role !== "admin";
    document.getElementById("admin-users-link").hidden = user.role !== "admin";
    document.getElementById("page-title").textContent =
      user.role === "admin" ? "Administration" : "Classement";
    return loadLeaderboard();
  })
  .catch(error => {
    message.textContent = error.message || "Impossible de vérifier la session.";
  });
