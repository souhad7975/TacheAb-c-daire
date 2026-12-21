"use strict";

const userList = document.getElementById("user-list");
const userCount = document.getElementById("user-count");
const message = document.getElementById("users-message");
const teamNames = { vendeur: "Vendeur", acheteur: "Acheteur", mobile: "Mobile et suivi" };

async function logout() {
  await fetch("/api/logout", { method: "POST" });
  window.location.assign("/admin-login.html");
}

async function loadUsers() {
  const response = await fetch("/api/admin/users", { cache: "no-store" });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 403) {
    window.location.assign("/admin-login.html");
    return;
  }
  if (!response.ok) {
    throw new Error(result.error || `Impossible de charger les comptes (HTTP ${response.status}).`);
  }
  const users = result.users || [];
  userCount.textContent = `${users.length} compte(s) au total, dont ${users.filter(user => user.role === "user").length} utilisateur(s) et ${users.filter(user => user.role === "admin").length} administrateur(s).`;
  const registeredNames = new Set(users.map(user => user.username.toLowerCase()));
  const expected = result.expectedAssignees || [];
  const registeredAssignees = expected.filter(person => registeredNames.has(person.username.toLowerCase())).length;
  document.getElementById("expected-people").textContent =
    `${registeredAssignees}/${expected.length} comptes créés pour les ${expected.length} personnes nommées sur les tâches : ${expected.map(person => `${person.name} (@${person.username})`).join(", ")}.`;
  userList.replaceChildren(...users.map(user => {
    const item = document.createElement("li");
    const role = user.role === "admin" ? "Administrateur" : "Utilisateur";
    const team = user.team ? ` · ${teamNames[user.team]}` : "";
    const source = user.creation_method === "admin"
      ? ` · créé par ${user.created_by_name || "un administrateur"}`
      : user.creation_method === "system" ? " · compte administrateur initial" : " · inscription";
    item.textContent = `${user.display_name} (@${user.username}) · ${role}${team}${source} · créé le ${new Date(user.created_at).toLocaleDateString("fr-FR")}`;
    return item;
  }));
}

document.getElementById("logout-button").addEventListener("click", logout);
document.getElementById("create-user-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  message.textContent = "";
  try {
    const response = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form).entries()))
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.error || `Impossible de créer le compte (HTTP ${response.status}).`);
    }
    form.reset();
    message.textContent = `Compte utilisateur créé pour ${result.user.displayName}. Remets ses identifiants en privé.`;
    await loadUsers();
  } catch (error) {
    message.textContent = error.message || "Impossible de créer le compte.";
  } finally {
    button.disabled = false;
  }
});

fetch("/api/session", { cache: "no-store" })
  .then(async response => {
    if (!response.ok) throw new Error("Impossible de vérifier la session. Réessaie dans un instant.");
    return response.json();
  })
  .then(({ user }) => {
    if (!user || user.role !== "admin") {
      window.location.replace("/admin-login.html");
      return;
    }
    document.getElementById("admin-label").textContent = `Connecté : ${user.displayName}`;
    return loadUsers();
  })
  .catch(error => {
    message.textContent = error.message || "Impossible de charger les comptes.";
  });
