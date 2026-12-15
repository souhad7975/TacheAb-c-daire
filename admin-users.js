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
  const result = await response.json();
  if (response.status === 401 || response.status === 403) {
    window.location.assign("/admin-login.html");
    return;
  }
  if (!response.ok) throw new Error(result.error || "Impossible de charger les comptes.");
  userCount.textContent = `${result.users.length} compte(s) utilisateur(s).`;
  const registeredNames = new Set(result.users.map(user => user.username.toLowerCase()));
  const expected = result.expectedAssignees || [];
  const registeredAssignees = expected.filter(person => registeredNames.has(person.username.toLowerCase())).length;
  document.getElementById("expected-people").textContent =
    `${registeredAssignees}/${expected.length} comptes créés pour les ${expected.length} personnes nommées sur les tâches : ${expected.map(person => `${person.name} (@${person.username})`).join(", ")}.`;
  userList.replaceChildren(...result.users.map(user => {
    const item = document.createElement("li");
    item.textContent = `${user.display_name} (@${user.username}) · ${teamNames[user.team]} · créé le ${new Date(user.created_at).toLocaleDateString("fr-FR")}`;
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
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Impossible de créer le compte.");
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
  .then(response => response.json())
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
