"use strict";

const message = document.getElementById("auth-message");
const loginPanel = document.getElementById("login-panel");
const registerPanel = document.getElementById("register-panel");

function showPanel(name) {
  loginPanel.hidden = name !== "login";
  registerPanel.hidden = name !== "register";
  message.textContent = "";
}

function formValues(form) {
  return Object.fromEntries(new FormData(form).entries());
}

async function submitForm(endpoint, form) {
  message.textContent = "";
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(formValues(form))
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.error || `Le serveur a répondu avec une erreur (${response.status}). Réessaie plus tard ou préviens un administrateur.`);
    }
    const teamSection = {
      vendeur: "vendeur",
      acheteur: "acheteur",
      mobile: "mobile"
    }[result.user?.team];
    window.location.assign(teamSection ? `/#${teamSection}` : "/");
  } catch (error) {
    message.textContent = error.message || "Connexion impossible.";
  } finally {
    button.disabled = false;
  }
}

async function initializeLogin() {
  try {
    const response = await fetch("/api/session", { cache: "no-store" });
    if (!response.ok) throw new Error("Impossible de vérifier la session.");
    const { user } = await response.json();
    if (user) {
      window.location.replace("/");
      return;
    }
    showPanel("login");
  } catch (error) {
    message.textContent = error.message || "Serveur indisponible.";
  }
}

document.getElementById("login-form").addEventListener("submit", event => {
  event.preventDefault();
  if (event.currentTarget.reportValidity()) submitForm("/api/login", event.currentTarget);
});
document.getElementById("register-form").addEventListener("submit", event => {
  event.preventDefault();
  if (event.currentTarget.reportValidity()) submitForm("/api/register", event.currentTarget);
});
document.getElementById("register-username").addEventListener("change", event => {
  const option = event.currentTarget.selectedOptions[0];
  document.getElementById("register-display-name").value = option.dataset.name || "";
  document.getElementById("register-team").value = option.dataset.team || "";
  document.getElementById("register-team-label").value = option.dataset.teamName || "";
});
document.getElementById("show-register").addEventListener("click", () => showPanel("register"));
document.getElementById("show-login").addEventListener("click", () => showPanel("login"));

initializeLogin();
