"use strict";

const userList = document.getElementById("user-list");
const userCount = document.getElementById("user-count");
const message = document.getElementById("users-message");
const teamNames = {
  vendeur: "Vendeur",
  acheteur: "Acheteur",
  mobile: "Mobile et suivi",
  backend: "Backend",
  securite: "Sécurité"
};

function makeButton(label, action, className = "form-button") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  button.addEventListener("click", action);
  return button;
}

async function logout() {
  await fetch("/api/logout", { method: "POST" });
  window.location.assign("/admin-login.html");
}

function makeField(labelText, name, value, type = "text") {
  const label = document.createElement("label");
  label.textContent = labelText;
  const input = document.createElement("input");
  input.name = name;
  input.type = type;
  input.value = value || "";
  input.required = type !== "password";
  if (name === "username") {
    input.minLength = 3;
    input.maxLength = 30;
    input.autocomplete = "off";
  }
  if (name === "displayName") {
    input.minLength = 2;
    input.maxLength = 50;
  }
  if (type === "password") {
    input.minLength = 12;
    input.maxLength = 128;
    input.autocomplete = "new-password";
    input.placeholder = "Laisser vide pour conserver le mot de passe";
  }
  label.append(input);
  return { label, input };
}

function makeTeamField(value) {
  const label = document.createElement("label");
  label.textContent = "Équipe";
  const select = document.createElement("select");
  select.name = "team";
  for (const [team, name] of Object.entries(teamNames)) {
    const option = document.createElement("option");
    option.value = team;
    option.textContent = name;
    option.selected = team === value;
    select.append(option);
  }
  label.append(select);
  return { label, input: select };
}

function renderEditor(account, item, assigned) {
  const form = document.createElement("form");
  form.className = "auth-form account-edit-form";
  const displayName = makeField("Nom affiché", "displayName", account.display_name);
  const username = makeField("Nom d'utilisateur", "username", account.username);
  const team = makeTeamField(account.team);
  const password = makeField("Nouveau mot de passe provisoire (optionnel)", "password", "", "password");
  if (assigned) {
    username.input.disabled = true;
    team.input.disabled = true;
  }
  form.append(displayName.label, username.label, team.label, password.label);
  if (assigned) {
    const note = document.createElement("p");
    note.className = "history-meta";
    note.textContent = "Le nom d'utilisateur et l'équipe sont associés à cette personne; seuls le nom affiché et le mot de passe peuvent changer.";
    form.append(note);
  }
  const actions = document.createElement("div");
  actions.className = "account-actions";
  const save = document.createElement("button");
  save.type = "submit";
  save.className = "form-button";
  save.textContent = "Enregistrer";
  actions.append(save, makeButton("Annuler", () => loadUsers()));
  form.append(actions);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    save.disabled = true;
    const values = Object.fromEntries(new FormData(form).entries());
    if (!values.password) delete values.password;
    try {
      const response = await fetch(`/api/admin/users/${account.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || `Impossible de modifier le compte (HTTP ${response.status}).`);
      }
      if (await loadUsers()) message.textContent = `Compte de ${values.displayName} modifié.`;
    } catch (error) {
      message.textContent = error.message || "Impossible de modifier le compte.";
      save.disabled = false;
    }
  });
  item.append(form);
}

function renderAccount(account, assignedUsernames) {
  const item = document.createElement("li");
  item.className = "account-entry";
  const details = document.createElement("div");
  const role = account.role === "admin" ? "Administrateur" : "Utilisateur";
  const team = account.team ? ` · ${teamNames[account.team]}` : "";
  const source = account.creation_method === "admin"
    ? ` · créé par ${account.created_by_name || "un administrateur"}`
    : account.creation_method === "system" ? " · compte administrateur initial" : " · inscription";
  const status = account.is_active ? " · Actif" : " · Désactivé";
  details.textContent = `${account.display_name} (@${account.username}) · ${role}${team}${source} · créé le ${new Date(account.created_at).toLocaleDateString("fr-FR")}${status}`;
  item.append(details);
  if (account.role !== "user") return item;

  const actions = document.createElement("div");
  actions.className = "account-actions";
  if (account.is_active) {
    const assigned = assignedUsernames.has(account.username.toLowerCase());
    actions.append(makeButton("Modifier", () => {
      item.replaceChildren(details);
      renderEditor(account, item, assigned);
    }));
    actions.append(makeButton("Désactiver", async () => {
      if (!window.confirm(`Désactiver le compte de ${account.display_name} ? Son historique et ses preuves seront conservés.`)) return;
      try {
        const response = await fetch(`/api/admin/users/${account.id}`, { method: "DELETE" });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(result.error || `Impossible de supprimer le compte (HTTP ${response.status}).`);
        }
        if (await loadUsers()) {
          message.textContent = `Le compte de ${account.display_name} est désactivé. Son historique est conservé.`;
        }
      } catch (error) {
        message.textContent = error.message || "Impossible de supprimer le compte.";
      }
    }, "form-button account-delete"));
  } else {
    actions.append(makeButton("Réactiver", async () => {
      try {
        const response = await fetch(`/api/admin/users/${account.id}/restore`, { method: "POST" });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(result.error || `Impossible de réactiver le compte (HTTP ${response.status}).`);
        }
        if (await loadUsers()) message.textContent = `Le compte de ${account.display_name} est réactivé.`;
      } catch (error) {
        message.textContent = error.message || "Impossible de réactiver le compte.";
      }
    }));
  }
  actions.append(makeButton("Supprimer définitivement", async () => {
    if (!window.confirm(`Supprimer définitivement le compte de ${account.display_name} ? Ses tâches, validations et preuves resteront dans l'historique, sans être associées au compte. Cette action est irréversible.`)) return;
    try {
      const response = await fetch(`/api/admin/users/${account.id}/permanent`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || `Impossible de supprimer définitivement le compte (HTTP ${response.status}).`);
      }
      if (await loadUsers()) {
        message.textContent = `Le compte de ${account.display_name} est supprimé définitivement. L'historique et les preuves sont conservés sans association au compte.`;
      }
    } catch (error) {
      message.textContent = error.message || "Impossible de supprimer définitivement le compte.";
    }
  }, "form-button account-delete"));
  item.append(actions);
  return item;
}

async function loadUsers() {
  userCount.textContent = "Chargement des comptes du site…";
  message.textContent = "";
  try {
    const response = await fetch("/api/admin/users", { cache: "no-store" });
    const result = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 403) {
      window.location.assign("/admin-login.html");
      return false;
    }
    if (!response.ok) {
      throw new Error(result.error || `Impossible de charger les comptes (HTTP ${response.status}).`);
    }
    if (!Array.isArray(result.users) || !Array.isArray(result.expectedAssignees)) {
      throw new Error("La réponse du serveur ne contient pas la liste des comptes attendue.");
    }
    const users = result.users;
    const activeUsers = users.filter(account => account.is_active);
    userCount.textContent = `${users.length} compte(s) au total, dont ${activeUsers.filter(account => account.role === "user").length} utilisateur(s) actif(s), ${users.filter(account => account.role === "user" && !account.is_active).length} désactivé(s) et ${activeUsers.filter(account => account.role === "admin").length} administrateur(s).`;
    const registeredNames = new Set(activeUsers.map(account => account.username.toLowerCase()));
    const expected = [...result.expectedAssignees].sort((left, right) =>
      left.name.localeCompare(right.name, "fr")
    );
    const registeredAssignees = expected.filter(person => registeredNames.has(person.username.toLowerCase())).length;
    document.getElementById("expected-people").textContent =
      `${registeredAssignees}/${expected.length} comptes actifs pour les personnes autorisées : ${expected.map(person => {
        const status = registeredNames.has(person.username.toLowerCase()) ? "compte actif" : "compte manquant";
        const team = teamNames[person.team] || "Équipe non définie";
        return `${person.name} (@${person.username}) — ${team} — ${status}`;
      }).join("; ")}.`;
    const assignedUsernames = new Set(expected.map(person => person.username.toLowerCase()));
    const accountItems = users.map(account => renderAccount(account, assignedUsernames));
    if (!users.some(account => account.role === "user")) {
      const emptyState = document.createElement("li");
      emptyState.textContent = "Aucun compte utilisateur n'est enregistré sur ce site. Les comptes de l'ancienne base locale doivent être recréés ici.";
      accountItems.push(emptyState);
    }
    userList.replaceChildren(...accountItems);
    return true;
  } catch (error) {
    userCount.textContent = "Impossible de charger les comptes.";
    userList.replaceChildren();
    message.textContent = error.message || "Impossible de charger les comptes. Vérifie la connexion puis réessaie.";
    return false;
  }
}

document.getElementById("logout-button").addEventListener("click", logout);
document.getElementById("refresh-users").addEventListener("click", loadUsers);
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
    if (await loadUsers()) {
      message.textContent = `Compte utilisateur créé pour ${result.user.displayName}. Remets ses identifiants en privé.`;
    }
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
    userCount.textContent = "Impossible de vérifier l'administrateur.";
    message.textContent = error.message || "Impossible de charger les comptes.";
  });
