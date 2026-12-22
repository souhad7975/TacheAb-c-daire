"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { createServer } = require("../server");
const { DatabaseSync } = require("node:sqlite");

let server;
let dataDir;
let baseUrl;
let adminCode;

async function postJson(route, body, cookie) {
  return fetch(`${baseUrl}${route}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {})
    },
    body: JSON.stringify(body)
  });
}

function sessionCookie(response) {
  const value = response.headers.get("set-cookie");
  assert.ok(value, "expected the server to set a session cookie");
  assert.match(value, /HttpOnly/);
  assert.match(value, /SameSite=Strict/);
  return value.split(";")[0];
}

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "boutique-test-"));
  server = await createServer({ dataDir });
  assert.equal(server.adminAccessInfo.generated, true);
  adminCode = server.adminAccessInfo.code;
  assert.equal(typeof adminCode, "string");
  assert.ok(adminCode.length >= 12);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
});

test("adds account creator fields to an existing SQLite database", async () => {
  const legacyDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "boutique-legacy-test-"));
  const legacyDatabase = new DatabaseSync(path.join(legacyDataDir, "boutique.sqlite"));
  legacyDatabase.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL COLLATE NOCASE UNIQUE,
      display_name TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
      team TEXT,
      created_at TEXT NOT NULL
    );
    INSERT INTO users
      (username, display_name, password_salt, password_hash, role, team, created_at)
    VALUES ('legacy-user', 'Utilisateur existant', 'salt', 'hash', 'user', 'vendeur', '2026-01-01');
  `);
  legacyDatabase.close();

  try {
    const migratedServer = await createServer({ dataDir: legacyDataDir });
    await migratedServer.closeDatabase();
    const migratedDatabase = new DatabaseSync(path.join(legacyDataDir, "boutique.sqlite"), { readOnly: true });
    const user = migratedDatabase.prepare(
      "SELECT created_by, creation_method, is_active FROM users WHERE username = 'legacy-user'"
    ).get();
    migratedDatabase.close();
    assert.equal(user.created_by, null);
    assert.equal(user.creation_method, "registration");
    assert.equal(user.is_active, 1);
  } finally {
    fs.rmSync(legacyDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("migrates SQLite history references so a user can be permanently deleted", async () => {
  const legacyDataDir = path.join(dataDir, "history-migration");
  const uploadsDir = path.join(dataDir, "history-migration-uploads");
  fs.mkdirSync(legacyDataDir, { recursive: true });
  const legacyDatabase = new DatabaseSync(path.join(legacyDataDir, "boutique.sqlite"));
  legacyDatabase.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE users (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL COLLATE NOCASE UNIQUE,
      display_name TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
      team TEXT,
      created_at TEXT NOT NULL
    );
    INSERT INTO users VALUES (1, 'kwami', 'Kwami', 'salt', 'hash', 'user', 'vendeur', '2026-01-01');
    CREATE TABLE tasks (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL,
      assigned_to TEXT NOT NULL, assigned_username TEXT NOT NULL, team TEXT,
      phase INTEGER NOT NULL, points INTEGER NOT NULL, due_at TEXT NOT NULL
    );
    INSERT INTO tasks VALUES ('V1', 'Tâche test', '', 'Kwami', 'kwami', 'vendeur', 0, 20, '2027-01-01');
    CREATE TABLE task_submissions (
      id INTEGER PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE RESTRICT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      submitted_at TEXT NOT NULL, proof_file TEXT NOT NULL, proof_name TEXT NOT NULL,
      proof_mime TEXT NOT NULL, status TEXT NOT NULL,
      reviewed_by INTEGER REFERENCES users(id) ON DELETE RESTRICT, reviewed_at TEXT, review_note TEXT
    );
    INSERT INTO task_submissions VALUES (1, 'V1', 1, '2026-01-01', 'proof.png', 'proof.png', 'image/png', 'approved', NULL, NULL, NULL);
    CREATE TABLE submission_files (
      id INTEGER PRIMARY KEY, submission_id INTEGER NOT NULL REFERENCES task_submissions(id) ON DELETE CASCADE,
      stored_name TEXT NOT NULL, original_name TEXT NOT NULL, mime_type TEXT NOT NULL,
      UNIQUE (submission_id, stored_name)
    );
    INSERT INTO submission_files VALUES (1, 1, 'proof.png', 'proof.png', 'image/png');
    CREATE TABLE task_events (
      id INTEGER PRIMARY KEY, submission_id INTEGER NOT NULL REFERENCES task_submissions(id) ON DELETE RESTRICT,
      actor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      action TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL
    );
    INSERT INTO task_events VALUES (1, 1, 1, 'submitted', NULL, '2026-01-01');
  `);
  legacyDatabase.close();

  let migratedServer;
  let migratedDatabase;
  try {
    migratedServer = await createServer({ dataDir: legacyDataDir, uploadsDir });
    await migratedServer.closeDatabase();
    migratedDatabase = new DatabaseSync(path.join(legacyDataDir, "boutique.sqlite"), { readOnly: true });
    const userReference = migratedDatabase.prepare("PRAGMA table_info(task_submissions)").all()
      .find(column => column.name === "user_id");
    const actorReference = migratedDatabase.prepare("PRAGMA table_info(task_events)").all()
      .find(column => column.name === "actor_id");
    assert.equal(userReference.notnull, 0);
    assert.equal(actorReference.notnull, 0);
    assert.equal(
      migratedDatabase.prepare("PRAGMA foreign_key_list(task_submissions)").all()
        .find(reference => reference.from === "user_id").on_delete,
      "SET NULL"
    );
    assert.equal(
      migratedDatabase.prepare("PRAGMA foreign_key_list(task_events)").all()
        .find(reference => reference.from === "actor_id").on_delete,
      "SET NULL"
    );
    assert.equal(migratedDatabase.prepare("SELECT COUNT(*) AS count FROM task_submissions").get().count, 1);
    assert.equal(migratedDatabase.prepare("SELECT COUNT(*) AS count FROM task_events").get().count, 1);
    assert.equal(migratedDatabase.prepare("SELECT COUNT(*) AS count FROM submission_files").get().count, 1);
    assert.equal(migratedDatabase.prepare("SELECT COUNT(*) AS count FROM assigned_account_claims WHERE username = 'kwami'").get().count, 1);
  } finally {
    if (migratedDatabase) migratedDatabase.close();
    if (migratedServer) await migratedServer.closeDatabase();
  }
});

test("separates logins, protects the program, and preserves admin-only task history", async () => {
  const anonymousProgram = await fetch(`${baseUrl}/`, { redirect: "manual" });
  assert.equal(anonymousProgram.status, 303);
  assert.equal(anonymousProgram.headers.get("location"), "/login.html");
  const anonymousIndex = await fetch(`${baseUrl}/index.html`, { redirect: "manual" });
  assert.equal(anonymousIndex.status, 303);
  assert.equal(anonymousIndex.headers.get("location"), "/login.html");

  const anonymousTasks = await fetch(`${baseUrl}/api/tasks`);
  assert.equal(anonymousTasks.status, 401);
  const anonymousLeaderboard = await fetch(`${baseUrl}/api/admin/leaderboard`);
  assert.equal(anonymousLeaderboard.status, 401);
  const anonymousLeaderboardPage = await fetch(`${baseUrl}/leaderboard.html`, { redirect: "manual" });
  assert.equal(anonymousLeaderboardPage.status, 303);
  assert.equal(anonymousLeaderboardPage.headers.get("location"), "/login.html");

  const adminLoginPage = await fetch(`${baseUrl}/admin-login.html`);
  assert.equal(adminLoginPage.status, 200);
  const adminLoginHtml = await adminLoginPage.text();
  assert.match(adminLoginHtml, /<select name="username"/);
  assert.match(adminLoginHtml, /name="code"/);
  const userLoginPage = await fetch(`${baseUrl}/login.html`);
  assert.match(await userLoginPage.text(), /href="\/admin-login\.html" aria-label="Connexion administrateur"/);

  const adminLoginWithoutCode = await postJson("/api/admin-login", {
    username: "bienvenu"
  });
  assert.equal(adminLoginWithoutCode.status, 401);

  const unauthorizedAdminName = await postJson("/api/admin-login", {
    username: "intruder",
    code: adminCode
  });
  assert.equal(unauthorizedAdminName.status, 401);

  const bienvenuResponse = await postJson("/api/admin-login", {
    username: "bienvenu",
    code: adminCode
  });
  assert.equal(bienvenuResponse.status, 200);
  const adminCookie = sessionCookie(bienvenuResponse);
  const bienvenu = (await bienvenuResponse.json()).user;
  assert.equal(bienvenu.username, "Bienvenu");
  assert.equal(bienvenu.displayName, "Bienvenu");
  assert.equal(bienvenu.role, "admin");

  const adminProgram = await fetch(`${baseUrl}/index.html`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(adminProgram.status, 200);
  const adminProgramHtml = await adminProgram.text();
  assert.match(adminProgramHtml, /id="menu-toggle"/);
  assert.match(adminProgramHtml, /id="sidebar-close">Retour<\/button>/);
  const sidebarNavigation = adminProgramHtml.match(/<nav class="sidebar-links"[\s\S]*?<\/nav>/);
  assert.ok(sidebarNavigation);
  assert.deepEqual(
    [...sidebarNavigation[0].matchAll(/href="#([^"]+)"/g)].map(match => match[1]),
    ["fonctionnement", "dates", "vendeur", "acheteur", "mobile", "preuves", "dependances", "finale", "suivi"]
  );

  const souhadLogin = await postJson("/api/admin-login", {
    username: "souhad",
    code: adminCode
  });
  assert.equal(souhadLogin.status, 200);
  assert.equal((await souhadLogin.json()).user.username, "Souhad");
  const souhadCookie = sessionCookie(souhadLogin);

  const adminOnUserLogin = await postJson("/api/login", {
    username: "Bienvenu",
    password: adminCode
  });
  assert.equal(adminOnUserLogin.status, 401);

  const userOnAdminLogin = await postJson("/api/admin-login", {
    username: "kwami",
    code: "incorrect-shared-code"
  });
  assert.equal(userOnAdminLogin.status, 401);

  const adminHistoryPage = await fetch(`${baseUrl}/history.html`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(adminHistoryPage.status, 200);
  const adminAccountsPage = await fetch(`${baseUrl}/admin-users.html`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(adminAccountsPage.status, 200);
  const adminLeaderboardPage = await fetch(`${baseUrl}/leaderboard.html`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(adminLeaderboardPage.status, 200);

  const unauthorizedSignup = await postJson("/api/register", {
    username: "candidate",
    displayName: "Autre utilisateur",
    password: "StrongUserPass123!",
    team: "vendeur"
  });
  assert.equal(unauthorizedSignup.status, 403);

  const wrongTeamSignup = await postJson("/api/register", {
    username: "kwami",
    displayName: "Kwami",
    password: "KwamiUserPass123!",
    team: "acheteur"
  });
  assert.equal(wrongTeamSignup.status, 400);

  const userResponse = await postJson("/api/register", {
    username: "kwami",
    displayName: "Kwami",
    password: "KwamiUserPass123!",
    team: "vendeur",
    role: "admin"
  });
  assert.equal(userResponse.status, 201);
  const userCookie = sessionCookie(userResponse);
  assert.equal((await userResponse.json()).user.role, "user");
  const repeatedSignup = await postJson("/api/register", {
    username: "kwami",
    displayName: "Kwami",
    password: "KwamiUserPass123!",
    team: "vendeur"
  });
  assert.equal(repeatedSignup.status, 409);

  const assignedAccounts = [
    { username: "Abdou", displayName: "Abdou", password: "AbdouUserPass123!", team: "vendeur" },
    { username: "Wassi", displayName: "Wassi", password: "WassiUserPass123!", team: "acheteur" },
    { username: "irene", displayName: "Irène", password: "IreneUserPass123!", team: "acheteur" }
  ];
  const userCookies = { kwami: userCookie };
  for (const account of assignedAccounts) {
    const created = await postJson("/api/admin/users", account, adminCookie);
    assert.equal(created.status, 201);
    assert.equal((await created.json()).user.role, "user");
    const login = await postJson("/api/login", {
      username: account.username,
      password: account.password
    });
    assert.equal(login.status, 200);
    userCookies[account.username.toLowerCase()] = sessionCookie(login);
  }

  for (const person of [
    { username: "darryl", displayName: "Darryl", team: "backend", password: "DarrylBackendPass123!" },
    { username: "germain", displayName: "Germain", team: "securite", password: "GermainSecurityPass123!" }
  ]) {
    const signup = await postJson("/api/register", person);
    assert.equal(signup.status, 201);
    const signupResult = await signup.json();
    assert.equal(signupResult.user.team, person.team);
    userCookies[person.username] = sessionCookie(signup);
    const duplicate = await postJson("/api/register", person);
    assert.equal(duplicate.status, 409);
  }

  const assignedUserOnAdminLogin = await postJson("/api/admin-login", {
    username: "Kwami",
    code: adminCode
  });
  assert.equal(assignedUserOnAdminLogin.status, 401);

  const usersList = await fetch(`${baseUrl}/api/admin/users`, {
    headers: { Cookie: adminCookie }
  });
  const userListResult = await usersList.json();
  assert.equal(userListResult.users.length, 8);
  assert.equal(userListResult.users.filter(account => account.role === "admin").length, 2);
  assert.equal(
    userListResult.users.find(account => account.username.toLowerCase() === "kwami").creation_method,
    "registration"
  );
  assert.equal(
    userListResult.users.find(account => account.username === "Abdou").created_by_name,
    "Bienvenu"
  );
  assert.deepEqual(
    userListResult.expectedAssignees.map(person => person.name).sort(),
    ["Abdou", "Darryl", "Germain", "Irène", "Kwami", "Wassi"]
  );
  assert.deepEqual(
    userListResult.expectedAssignees.map(({ name, team }) => [name, team]).sort(([left], [right]) => left.localeCompare(right)),
    [
      ["Abdou", "vendeur"],
      ["Darryl", "backend"],
      ["Germain", "securite"],
      ["Irène", "acheteur"],
      ["Kwami", "vendeur"],
      ["Wassi", "acheteur"]
    ]
  );

  const adminCreatedUser = await postJson("/api/admin/users", {
    username: "managed-user",
    displayName: "Compte ajouté par admin",
    password: "ManagedUserPass123!",
    team: "mobile",
    role: "admin"
  }, adminCookie);
  assert.equal(adminCreatedUser.status, 201);
  assert.equal((await adminCreatedUser.json()).user.role, "user");
  const updatedUsers = await fetch(`${baseUrl}/api/admin/users`, {
    headers: { Cookie: adminCookie }
  });
  const managedAccount = (await updatedUsers.json()).users.find(account => account.username === "managed-user");
  assert.equal(managedAccount.created_by_name, "Bienvenu");
  assert.equal(managedAccount.creation_method, "admin");
  assert.equal(managedAccount.is_active, 1);
  const forbiddenEdit = await fetch(`${baseUrl}/api/admin/users/${managedAccount.id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: userCookie
    },
    body: JSON.stringify({ displayName: "Modifié par un utilisateur" })
  });
  assert.equal(forbiddenEdit.status, 403);
  const forbiddenDelete = await fetch(`${baseUrl}/api/admin/users/${managedAccount.id}`, {
    method: "DELETE",
    headers: { Cookie: userCookie }
  });
  assert.equal(forbiddenDelete.status, 403);
  const forbiddenPermanentDelete = await fetch(`${baseUrl}/api/admin/users/${managedAccount.id}/permanent`, {
    method: "DELETE",
    headers: { Cookie: userCookie }
  });
  assert.equal(forbiddenPermanentDelete.status, 403);

  const assignedKwami = userListResult.users.find(account => account.username.toLowerCase() === "kwami");
  const assignedAccountEdit = await fetch(`${baseUrl}/api/admin/users/${assignedKwami.id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: adminCookie
    },
    body: JSON.stringify({ username: "different-name", displayName: "Kwami", team: "acheteur" })
  });
  assert.equal(assignedAccountEdit.status, 409);

  const managedAccountEdit = await fetch(`${baseUrl}/api/admin/users/${managedAccount.id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: adminCookie
    },
    body: JSON.stringify({
      username: "managed-user-renamed",
      displayName: "Compte modifié",
      team: "acheteur",
      password: "ResetManagedPass123!"
    })
  });
  assert.equal(managedAccountEdit.status, 200);
  const renamedLogin = await postJson("/api/login", {
    username: "managed-user-renamed",
    password: "ResetManagedPass123!"
  });
  assert.equal(renamedLogin.status, 200);
  const renamedCookie = sessionCookie(renamedLogin);
  const deactivation = await fetch(`${baseUrl}/api/admin/users/${managedAccount.id}`, {
    method: "DELETE",
    headers: { Cookie: adminCookie }
  });
  assert.equal(deactivation.status, 200);
  const disabledSession = await fetch(`${baseUrl}/api/session`, {
    headers: { Cookie: renamedCookie }
  });
  assert.equal((await disabledSession.json()).user, null);
  const disabledLogin = await postJson("/api/login", {
    username: "managed-user-renamed",
    password: "ResetManagedPass123!"
  });
  assert.equal(disabledLogin.status, 401);
  const reactivation = await postJson(`/api/admin/users/${managedAccount.id}/restore`, {}, adminCookie);
  assert.equal(reactivation.status, 200);
  const reactivatedLogin = await postJson("/api/login", {
    username: "managed-user-renamed",
    password: "ResetManagedPass123!"
  });
  assert.equal(reactivatedLogin.status, 200);

  const historyResponse = await fetch(`${baseUrl}/api/history`, {
    headers: { Cookie: userCookie }
  });
  assert.equal(historyResponse.status, 403);
  const reviewQueueResponse = await fetch(`${baseUrl}/api/review-queue`, {
    headers: { Cookie: userCookie }
  });
  assert.equal(reviewQueueResponse.status, 403);
  const historyPage = await fetch(`${baseUrl}/history.html`, {
    headers: { Cookie: userCookie },
    redirect: "manual"
  });
  assert.equal(historyPage.status, 303);
  assert.equal(historyPage.headers.get("location"), "/index.html?access=denied");
  const adminUsersPage = await fetch(`${baseUrl}/admin-users.html`, {
    headers: { Cookie: userCookie },
    redirect: "manual"
  });
  assert.equal(adminUsersPage.status, 303);
  assert.equal(adminUsersPage.headers.get("location"), "/index.html?access=denied");

  const adminPageForUser = await fetch(`${baseUrl}/admin-login.html`, {
    headers: { Cookie: userCookie },
    redirect: "manual"
  });
  assert.equal(adminPageForUser.status, 303);
  assert.equal(adminPageForUser.headers.get("location"), "/");

  const userProgram = await fetch(`${baseUrl}/`, { headers: { Cookie: userCookie } });
  assert.equal(userProgram.status, 200);

  const userAdminAccounts = await fetch(`${baseUrl}/api/admin/users`, {
    headers: { Cookie: userCookie }
  });
  assert.equal(userAdminAccounts.status, 403);
  const userLeaderboard = await fetch(`${baseUrl}/api/admin/leaderboard`, {
    headers: { Cookie: userCookie }
  });
  assert.equal(userLeaderboard.status, 200);
  assert.equal((await userLeaderboard.json()).records.length, 4);
  const userLeaderboardPage = await fetch(`${baseUrl}/leaderboard.html`, {
    headers: { Cookie: userCookie },
    redirect: "manual"
  });
  assert.equal(userLeaderboardPage.status, 200);

  const wrongTeamSubmission = await postJson("/api/submissions", {
    taskId: "A1",
    fileName: "proof.png",
    dataUrl: "invalid"
  }, userCookies.kwami);
  assert.equal(wrongTeamSubmission.status, 403);
  const unassignedBackendTask = await postJson("/api/submissions", {
    taskId: "V1",
    fileName: "proof.png",
    dataUrl: "invalid"
  }, userCookies.darryl);
  assert.equal(unassignedBackendTask.status, 403);

  const wrongOwnerSubmission = await postJson("/api/submissions", {
    taskId: "V2",
    fileName: "proof.png",
    dataUrl: "invalid"
  }, userCookies.kwami);
  assert.equal(wrongOwnerSubmission.status, 403);

  const blockedTask = await postJson("/api/submissions", {
    taskId: "V2",
    fileName: "proof.png",
    dataUrl: "invalid"
  }, userCookies.abdou);
  assert.equal(blockedTask.status, 409);
  assert.match((await blockedTask.json()).error, /V1/);

  const tooManyProofs = await postJson("/api/submissions", {
    taskId: "V1",
    files: Array.from({ length: 6 }, (_, index) => ({
      fileName: `proof-${index}.txt`,
      dataUrl: "data:text/plain;base64,cHJldXZl"
    }))
  }, userCookies.kwami);
  assert.equal(tooManyProofs.status, 400);

  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC";
  const pdf = `data:application/pdf;base64,${Buffer.from("%PDF-1.4\npreuve\n%%EOF").toString("base64")}`;
  const docx = "data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,UEsDBA==";
  const text = "data:text/plain;base64,cHJldXZl";
  const firstSubmission = await postJson("/api/submissions", {
    taskId: "V1",
    files: [
      { fileName: "proof.png", dataUrl: png },
      { fileName: "rapport.pdf", dataUrl: pdf },
      { fileName: "rapport.docx", dataUrl: docx },
      { fileName: "notes.txt", dataUrl: text }
    ]
  }, userCookies.kwami);
  assert.equal(firstSubmission.status, 201);
  const submission = await firstSubmission.json();
  assert.equal(submission.proofCount, 4);

  const pendingQueue = await fetch(`${baseUrl}/api/review-queue`, {
    headers: { Cookie: adminCookie }
  });
  const records = (await pendingQueue.json()).records;
  assert.equal(records.length, 1);
  assert.equal(records[0].display_name, "Kwami");
  assert.equal(records[0].task_assignee, "Kwami");
  assert.equal(records[0].task_title, "Socle technique");
  assert.equal(records[0].task_points, 20);
  assert.equal(records[0].task_due_at, "2026-12-28");
  assert.equal(records[0].proof_name, "proof.png");
  assert.equal(records[0].proofs.length, 4);
  assert.deepEqual(records[0].proofs.map(proof => proof.name), [
    "proof.png", "rapport.pdf", "rapport.docx", "notes.txt"
  ]);
  assert.equal(records[0].status, "submitted");
  assert.equal(records[0].events[0].action, "submitted");
  const souhadQueue = await fetch(`${baseUrl}/api/review-queue`, {
    headers: { Cookie: souhadCookie }
  });
  assert.equal(souhadQueue.status, 200);
  assert.equal((await souhadQueue.json()).records.length, 1);
  const pendingHistory = await fetch(`${baseUrl}/api/history`, {
    headers: { Cookie: adminCookie }
  });
  assert.deepEqual((await pendingHistory.json()).records, []);

  const textProof = records[0].proofs.find(proof => proof.name === "notes.txt");
  const textProofResponse = await fetch(`${baseUrl}${textProof.url}`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(textProofResponse.status, 200);
  assert.equal(textProofResponse.headers.get("content-type"), "text/plain");
  assert.equal(textProofResponse.headers.get("content-disposition").split(";")[0], "attachment");
  assert.equal(await textProofResponse.text(), "preuve");

  const rejection = await postJson(`/api/submissions/${submission.id}/review`, {
    status: "rejected",
    note: "Image trop floue"
  }, adminCookie);
  assert.equal(rejection.status, 200);

  const privateProof = await fetch(`${baseUrl}${records[0].proofs[1].url}`, {
    headers: { Cookie: userCookies.wassi }
  });
  assert.equal(privateProof.status, 403);

  const replacementSubmission = await postJson("/api/submissions", {
    taskId: "V1",
    fileName: "proof-replacement.png",
    dataUrl: png
  }, userCookies.kwami);
  assert.equal(replacementSubmission.status, 201);
  const replacement = await replacementSubmission.json();
  const approval = await postJson(`/api/submissions/${replacement.id}/review`, {
    status: "approved",
    note: "Preuve vérifiée"
  }, adminCookie);
  assert.equal(approval.status, 200);

  const nextTask = await postJson("/api/submissions", {
    taskId: "V2",
    fileName: "second-proof.png",
    dataUrl: png
  }, userCookies.abdou);
  assert.equal(nextTask.status, 201);

  const finalHistory = await fetch(`${baseUrl}/api/history`, {
    headers: { Cookie: adminCookie }
  });
  const finalRecords = (await finalHistory.json()).records;
  assert.equal(finalRecords.length, 2);
  assert.equal(finalRecords[0].events.length, 2);
  assert.equal(finalRecords[0].status, "approved");
  assert.equal(finalRecords[0].review_note, "Preuve vérifiée");
  assert.equal(finalRecords[1].status, "rejected");
  assert.equal(finalRecords[1].events.length, 2);
  assert.equal(finalRecords[1].review_note, "Image trop floue");
  const remainingQueue = await fetch(`${baseUrl}/api/review-queue`, {
    headers: { Cookie: adminCookie }
  });
  const remainingRecords = (await remainingQueue.json()).records;
  assert.equal(remainingRecords.length, 1);
  assert.equal(remainingRecords[0].task_id, "V2");
  assert.equal(remainingRecords[0].status, "submitted");
  const leaderboardResponse = await fetch(`${baseUrl}/api/admin/leaderboard`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(leaderboardResponse.status, 200);
  const standings = (await leaderboardResponse.json()).records;
  assert.equal(standings.some(record => record.username.toLowerCase() === "bienvenu"), false);
  assert.equal(standings.some(record => record.username.toLowerCase() === "souhad"), false);
  assert.equal(standings.length, 4);
  const kwamiStanding = standings.find(record => record.username.toLowerCase() === "kwami");
  assert.equal(kwamiStanding.onTimePoints, 20);
  assert.equal(kwamiStanding.latePoints, 0);
  assert.equal(
    kwamiStanding.scorePoints,
    kwamiStanding.onTimePoints + kwamiStanding.latePoints - kwamiStanding.overduePenaltyPoints
  );
  const abdouStanding = standings.find(record => record.username.toLowerCase() === "abdou");
  assert.equal(abdouStanding.pendingPoints, 30);
  assert.equal(abdouStanding.undeliveredPoints, 30);

  const permanentDelete = await fetch(`${baseUrl}/api/admin/users/${assignedKwami.id}/permanent`, {
    method: "DELETE",
    headers: { Cookie: adminCookie }
  });
  assert.equal(permanentDelete.status, 200);
  const accountsAfterDelete = await fetch(`${baseUrl}/api/admin/users`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(
    (await accountsAfterDelete.json()).users.some(account => account.username.toLowerCase() === "kwami"),
    false
  );
  const deletedSession = await fetch(`${baseUrl}/api/session`, {
    headers: { Cookie: userCookie }
  });
  assert.equal((await deletedSession.json()).user, null);
  const deletedLogin = await postJson("/api/login", {
    username: "kwami",
    password: "KwamiUserPass123!"
  });
  assert.equal(deletedLogin.status, 401);
  const signupAfterDelete = await postJson("/api/register", {
    username: "kwami",
    displayName: "Kwami",
    password: "KwamiUserPass123!",
    team: "vendeur"
  });
  assert.equal(signupAfterDelete.status, 409);
  const historyAfterDelete = await fetch(`${baseUrl}/api/history`, {
    headers: { Cookie: adminCookie }
  });
  const preservedRecords = (await historyAfterDelete.json()).records;
  const preservedKwamiRecord = preservedRecords.find(record => record.task_id === "V1");
  assert.equal(preservedKwamiRecord.display_name, "Kwami");
  assert.equal(preservedKwamiRecord.username, "kwami");
  assert.equal(preservedKwamiRecord.events[0].actor_name, "Compte supprimé");
  const preservedProof = await fetch(`${baseUrl}${preservedKwamiRecord.proofs[0].url}`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(preservedProof.status, 200);

  await new Promise(resolve => server.close(resolve));
  server = await createServer({ dataDir });
  assert.equal(server.adminAccessInfo.generated, false);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const sharedCodeAfterRestart = await postJson("/api/admin-login", {
    username: "souhad",
    code: adminCode
  });
  assert.equal(sharedCodeAfterRestart.status, 200);
});
