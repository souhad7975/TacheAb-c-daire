"use strict";

const message = document.getElementById("admin-message");
const loginForm = document.getElementById("admin-login-form");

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
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "La demande a échoué.");
    window.location.assign("/history.html");
  } catch (error) {
    message.textContent = error.message || "Connexion impossible.";
  } finally {
    button.disabled = false;
  }
}

async function initializeAdminLogin() {
  try {
    const sessionResponse = await fetch("/api/session", { cache: "no-store" });
    if (!sessionResponse.ok) throw new Error("Impossible de vérifier l'état du serveur.");
    const { user } = await sessionResponse.json();
    if (user) {
      window.location.replace(user.role === "admin" ? "/history.html" : "/");
      return;
    }
  } catch (error) {
    message.textContent = error.message || "Serveur indisponible.";
  }
}

loginForm.addEventListener("submit", event => {
  event.preventDefault();
  if (event.currentTarget.reportValidity()) submitForm("/api/admin-login", event.currentTarget);
});

initializeAdminLogin();
