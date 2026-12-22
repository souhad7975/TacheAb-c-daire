"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const TEAMS = { 0: "vendeur", 1: "acheteur", 2: "mobile" };
const ADMIN_ACCOUNTS = { bienvenu: "Bienvenu", souhad: "Souhad" };
const TASKS = [
  ["V1", 0, 0, "Kwami", "kwami", "Socle technique", 20, "2026-12-28", "Environnement de test en ligne, README pour lancer le projet en moins d'une heure, aucune clé dans les dépôts."],
  ["V2", 0, 1, "Abdou", "abdou", "Création de boutique", 30, "2027-01-04", "Inscription par numéro et code SMS, puis boutique créée en moins de 3 minutes sur un téléphone d'entrée de gamme."],
  ["V3", 0, 2, "Abdou", "abdou", "Ajout de produits", 30, "2027-01-11", "Photo, nom et prix, un lien par produit, une boutique par compte."],
  ["V4", 0, 3, "Kwami", "kwami", "Lien et page de paiement Passerelle", 40, "2027-01-18", "Paiement Mobile Money ou carte via Passerelle, montants en FCFA entiers calculés côté serveur."],
  ["V5", 0, 4, "Kwami", "kwami", "Versement des fonds", 40, "2027-01-25", "Fonds versés au vendeur une fois la livraison confirmée, avec demande de remboursement et litige."],
  ["A1", 1, 0, "Wassi", "wassi", "Page d'accueil acheteur", 20, "2026-12-28", "Affichée sur mobile et ordinateur, avec accès à la création de boutique."],
  ["A2", 1, 1, "Irène", "irene", "Page boutique publique", 25, "2027-01-04", "Le lien de boutique affiche la boutique du vendeur, sur mobile comme sur ordinateur."],
  ["A3", 1, 2, "Wassi", "wassi", "Panier", 30, "2027-01-11", "L'acheteur ajoute des produits à son panier et voit le total en FCFA."],
  ["A4", 1, 3, "Wassi", "wassi", "Paiement acheteur", 40, "2027-01-18", "Paiement en Mobile Money ou carte, sans numéro de carte stocké."],
  ["A5", 1, 4, "Irène", "irene", "Suivi de commande", 30, "2027-01-25", "L'acheteur suit la préparation puis la livraison, et confirme la réception."],
  ["A6", 1, 5, "Wassi", "wassi", "Protection de l'acheteur", 40, "2027-02-01", "Garantie affichée avant paiement, demande de remboursement si l'article n'est pas reçu ou non satisfaisant, fonds retenus jusqu'à confirmation."],
  ["A7", 1, 5, "Irène", "irene", "Frais de livraison payés avec la commande", 30, "2027-02-01", "Les frais de livraison sont affichés et payés avec la commande, sans négociation à la porte. Livraison par transporteurs partenaires."],
  ["M1", 2, 0, "Bienvenu", "bienvenu", "Maquette de l'app vendeur", 20, "2026-12-28", "Écrans validés par Souhad avant tout développement."],
  ["M2", 2, 1, "Bienvenu", "bienvenu", "Connexion de l'app vendeur", 25, "2027-01-04", "Connexion et accès à la boutique fonctionnels sur l'environnement de test."],
  ["M3", 2, 2, "Bienvenu", "bienvenu", "Mini-boutique mobile", 30, "2027-01-11", "La boutique du vendeur s'ouvre et se partage depuis le téléphone."],
  ["M4", 2, 3, "Souhad", "souhad", "Bot de commande WhatsApp", 40, "2027-01-18", "Une commande passée par message est enregistrée avec sa source."],
  ["M5", 2, 4, "Bienvenu", "bienvenu", "Notifications de commande", 30, "2027-01-25", "Le vendeur reçoit une alerte à chaque commande et à chaque confirmation de livraison."],
  ["M6", 2, 5, "Bienvenu", "bienvenu", "Produits numériques", 30, "2027-02-01", "Un produit numérique n'est livré qu'après confirmation du paiement."],
  ["M7", 2, 5, "Souhad", "souhad", "Liens TikTok et source des commandes", 25, "2027-02-01", "Chaque commande garde sa source : WhatsApp, TikTok ou lien direct."],
  ["M8", 2, 5, "Souhad", "souhad", "Nom du produit tranché", 10, "2027-02-01", "Nom choisi par Souhad et la direction, avec sa garantie associée, avant la mise en ligne."],
  ["F1", -1, 6, "Responsable du projet", "responsable-du-projet", "Parcours complet de bout en bout", 100, "2027-02-08", "Création de boutique, ajout de produit, partage du lien, commande, paiement, suivi et versement des fonds; validation sécurité et backend obligatoire."]
].map(([id, team, phase, assignedTo, assignedUsername, title, points, dueAt, description]) => ({
  id, team, phase, assignedTo, assignedUsername, title, points, dueAt, description,
  teamName: team < 0 ? null : TEAMS[team]
}));
const ASSIGNED_PEOPLE = new Map();
for (const person of [
  { username: "darryl", displayName: "Darryl", team: "backend" },
  { username: "germain", displayName: "Germain", team: "securite" }
]) {
  ASSIGNED_PEOPLE.set(person.username, person);
}
for (const task of TASKS) {
  const username = task.assignedUsername.toLowerCase();
  if (task.team >= 0 && !Object.hasOwn(ADMIN_ACCOUNTS, username)) {
    ASSIGNED_PEOPLE.set(username, {
      username,
      displayName: task.assignedTo,
      team: TEAMS[task.team]
    });
  }
}
const ASSIGNED_USERNAMES = new Set(ASSIGNED_PEOPLE.keys());
const DEPENDENCIES = {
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
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PROOF_FILES = 5;
const IS_NETLIFY = process.env.NETLIFY === "true";
const MAX_PROOF_FILE_BYTES = (IS_NETLIFY ? 3 : 5) * 1024 * 1024;
const MAX_PROOF_TOTAL_BYTES = (IS_NETLIFY ? 4 : 15) * 1024 * 1024;
const MAX_JSON_BYTES = (IS_NETLIFY ? 5.5 : 22) * 1024 * 1024;
const PROOF_EXTENSIONS = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "text/plain": ".txt"
};
const COOKIE_NAME = "boutique_session";
const SCRYPT_BYTES = 64;
const STATIC_FILES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/login.html": ["login.html", "text/html; charset=utf-8"],
  "/admin-login.html": ["admin-login.html", "text/html; charset=utf-8"],
  "/history.html": ["history.html", "text/html; charset=utf-8"],
  "/admin-users.html": ["admin-users.html", "text/html; charset=utf-8"],
  "/leaderboard.html": ["leaderboard.html", "text/html; charset=utf-8"],
  "/styles.css": ["styles.css", "text/css; charset=utf-8"],
  "/script.js": ["script.js", "text/javascript; charset=utf-8"],
  "/login.js": ["login.js", "text/javascript; charset=utf-8"],
  "/admin-login.js": ["admin-login.js", "text/javascript; charset=utf-8"],
  "/history.js": ["history.js", "text/javascript; charset=utf-8"],
  "/admin-users.js": ["admin-users.js", "text/javascript; charset=utf-8"],
  "/leaderboard.js": ["leaderboard.js", "text/javascript; charset=utf-8"]
};
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join("; ");

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function passwordHash(password, salt) {
  return crypto.scryptSync(password, salt, SCRYPT_BYTES).toString("hex");
}

function passwordMatches(password, salt, expected) {
  const actual = Buffer.from(passwordHash(password, salt), "hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  return actual.length === expectedBuffer.length && crypto.timingSafeEqual(actual, expectedBuffer);
}

function parseCookies(header) {
  const cookies = {};
  for (const part of (header || "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0) {
      const key = part.slice(0, index).trim();
      const value = part.slice(index + 1).trim();
      try {
        cookies[key] = decodeURIComponent(value);
      } catch {
        cookies[key] = "";
      }
    }
  }
  return cookies;
}

function setSessionCookie(response, token, request) {
  const secure = request.socket.encrypted
    || process.env.COOKIE_SECURE === "true"
    || process.env.NETLIFY === "true"
    ? "; Secure"
    : "";
  response.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_MS / 1000}${secure}`
  );
}

function clearSessionCookie(response) {
  response.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`
  );
}

function publicUser(row) {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    team: row.team
  };
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(value));
}

function sendRedirect(response, location) {
  response.writeHead(303, { Location: location, "Cache-Control": "no-store" });
  response.end();
}

async function readJson(request) {
  const type = (request.headers["content-type"] || "").split(";")[0].trim();
  if (type !== "application/json") throw new HttpError(415, "Le format JSON est requis.");
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > MAX_JSON_BYTES) throw new HttpError(413, "La requête est trop volumineuse.");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Le contenu envoyé n'est pas un JSON valide.");
  }
}

function requireJsonObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "Le contenu doit être un objet JSON.");
  }
  return value;
}

function validateOrigin(request) {
  const origin = request.headers.origin;
  if (origin && new URL(origin).host !== request.headers.host) {
    throw new HttpError(403, "Origine de requête refusée.");
  }
  if (request.headers["sec-fetch-site"] === "cross-site") {
    throw new HttpError(403, "Requête intersite refusée.");
  }
}

function getTask(taskId) {
  return TASKS.find(task => task.id === taskId);
}

function readSchemaFile(filename) {
  const candidates = [
    path.join(__dirname, filename),
    path.resolve(process.cwd(), filename),
    path.resolve(__dirname, "..", "..", filename)
  ];
  const schemaPath = candidates.find(candidate => fs.existsSync(candidate));
  if (!schemaPath) throw new Error(`Required database schema file not found: ${filename}`);
  return fs.readFileSync(schemaPath, "utf8");
}

class PostgresDatabase {
  constructor(connectionString) {
    const { Pool } = require("pg");
    this.pool = new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false },
      max: 1
    });
    this.client = null;
  }

  get isTransaction() {
    return this.client !== null;
  }

  query(sql, parameters = []) {
    return (this.client || this.pool).query(sql, parameters);
  }

  exec(sql) {
    if (/^\s*BEGIN(?:\s+IMMEDIATE)?\s*;?\s*$/i.test(sql)) {
      return this.pool.connect().then(async client => {
        this.client = client;
        try {
          await client.query("BEGIN");
        } catch (error) {
          this.client = null;
          client.release();
          throw error;
        }
      });
    }
    if (/^\s*COMMIT\s*;?\s*$/i.test(sql) || /^\s*ROLLBACK\s*;?\s*$/i.test(sql)) {
      const client = this.client;
      if (!client) return Promise.resolve();
      this.client = null;
      return client.query(sql).finally(() => client.release());
    }
    return this.query(sql);
  }

  prepare(sql) {
    let placeholder = 0;
    const statement = sql
      .replace(/(\b[\w.]+)\s+COLLATE\s+NOCASE/gi, "lower($1)")
      .replace(/\?/g, () => `$${++placeholder}`);
    return {
      all: async (...parameters) => (await this.query(statement, parameters)).rows,
      get: async (...parameters) => (await this.query(statement, parameters)).rows[0],
      run: async (...parameters) => {
        const insertsWithIds = /^\s*INSERT\s+INTO\s+(users|task_submissions)\b/i.test(statement);
        const query = insertsWithIds && !/\bRETURNING\b/i.test(statement)
          ? `${statement} RETURNING id`
          : statement;
        const result = await this.query(query, parameters);
        return {
          changes: result.rowCount,
          lastInsertRowid: result.rows[0] ? Number(result.rows[0].id) : undefined
        };
      }
    };
  }

  close() {
    return this.pool.end();
  }
}

function migrateSQLiteSubmissionAccountReferences(database) {
  const needsMigration = [
    ["task_submissions", "user_id"],
    ["task_submissions", "reviewed_by"],
    ["task_events", "actor_id"]
  ].some(([table, column]) => {
    const columnInfo = database.prepare(`PRAGMA table_info(${table})`).all()
      .find(info => info.name === column);
    const foreignKey = database.prepare(`PRAGMA foreign_key_list(${table})`).all()
      .find(info => info.from === column);
    return columnInfo?.notnull || foreignKey?.on_delete !== "SET NULL";
  });
  if (!needsMigration) return;

  database.exec("PRAGMA foreign_keys = OFF");
  try {
    database.exec("BEGIN IMMEDIATE");
    database.exec(`
      ALTER TABLE task_events RENAME TO task_events_before_account_delete;
      ALTER TABLE submission_files RENAME TO submission_files_before_account_delete;
      ALTER TABLE task_submissions RENAME TO task_submissions_before_account_delete;

      CREATE TABLE task_submissions (
        id INTEGER PRIMARY KEY,
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE RESTRICT,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        submitted_at TEXT NOT NULL,
        proof_file TEXT NOT NULL,
        proof_name TEXT NOT NULL,
        proof_mime TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('submitted', 'approved', 'rejected')),
        reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        reviewed_at TEXT,
        review_note TEXT
      );
      INSERT INTO task_submissions
        (id, task_id, user_id, submitted_at, proof_file, proof_name, proof_mime, status, reviewed_by, reviewed_at, review_note)
      SELECT id, task_id, user_id, submitted_at, proof_file, proof_name, proof_mime, status, reviewed_by, reviewed_at, review_note
      FROM task_submissions_before_account_delete;

      CREATE TABLE submission_files (
        id INTEGER PRIMARY KEY,
        submission_id INTEGER NOT NULL REFERENCES task_submissions(id) ON DELETE CASCADE,
        stored_name TEXT NOT NULL,
        original_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        UNIQUE (submission_id, stored_name)
      );
      INSERT INTO submission_files (id, submission_id, stored_name, original_name, mime_type)
      SELECT id, submission_id, stored_name, original_name, mime_type
      FROM submission_files_before_account_delete;

      CREATE TABLE task_events (
        id INTEGER PRIMARY KEY,
        submission_id INTEGER NOT NULL REFERENCES task_submissions(id) ON DELETE RESTRICT,
        actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        action TEXT NOT NULL CHECK (action IN ('submitted', 'approved', 'rejected')),
        note TEXT,
        created_at TEXT NOT NULL
      );
      INSERT INTO task_events (id, submission_id, actor_id, action, note, created_at)
      SELECT id, submission_id, actor_id, action, note, created_at
      FROM task_events_before_account_delete;

      DROP TABLE task_events_before_account_delete;
      DROP TABLE submission_files_before_account_delete;
      DROP TABLE task_submissions_before_account_delete;

      CREATE INDEX idx_submissions_task_id ON task_submissions(task_id, id DESC);
      CREATE INDEX idx_submissions_user_id ON task_submissions(user_id, id DESC);
      CREATE UNIQUE INDEX task_submissions_one_pending_per_task
        ON task_submissions(task_id) WHERE status = 'submitted';
      CREATE INDEX idx_submission_files_submission_id ON submission_files(submission_id, id);
      CREATE INDEX idx_events_submission_id ON task_events(submission_id, id);
    `);
    database.exec("COMMIT");
  } catch (error) {
    if (database.isTransaction) database.exec("ROLLBACK");
    throw error;
  } finally {
    database.exec("PRAGMA foreign_keys = ON");
  }
  const violations = database.prepare("PRAGMA foreign_key_check").all();
  if (violations.length) throw new Error("SQLite account-reference migration left foreign-key violations.");
}

function migrateSQLiteUserTeams(database) {
  const { sql } = database.prepare(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'"
  ).get();
  if (sql.includes("'backend'") && sql.includes("'securite'")) return;

  database.exec("PRAGMA foreign_keys = OFF");
  try {
    database.exec("BEGIN IMMEDIATE");
    database.exec(`
      CREATE TABLE users_with_extended_teams (
        id INTEGER PRIMARY KEY,
        username TEXT NOT NULL COLLATE NOCASE UNIQUE,
        display_name TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
        team TEXT CHECK (team IN ('vendeur', 'acheteur', 'mobile', 'backend', 'securite') OR team IS NULL),
        created_by INTEGER REFERENCES users_with_extended_teams(id) ON DELETE SET NULL,
        creation_method TEXT NOT NULL DEFAULT 'registration' CHECK (creation_method IN ('registration', 'admin', 'system')),
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL
      );
      INSERT INTO users_with_extended_teams
        (id, username, display_name, password_salt, password_hash, role, team, created_by, creation_method, is_active, created_at)
      SELECT id, username, display_name, password_salt, password_hash, role, team, created_by, creation_method, is_active, created_at
      FROM users;
      DROP TABLE users;
      ALTER TABLE users_with_extended_teams RENAME TO users;
      CREATE UNIQUE INDEX users_username_lower_unique ON users (lower(username));
    `);
    database.exec("COMMIT");
  } catch (error) {
    if (database.isTransaction) database.exec("ROLLBACK");
    throw error;
  } finally {
    database.exec("PRAGMA foreign_keys = ON");
  }
  const violations = database.prepare("PRAGMA foreign_key_check").all();
  if (violations.length) throw new Error("SQLite user-team migration left foreign-key violations.");
}

function createProofStorage() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = "preuves";
  if (!supabaseUrl || !serviceKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY are required with DATABASE_URL.");
  }
  const baseUrl = `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object`;
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };

  return {
    async upload(name, bytes, mime) {
      const response = await fetch(`${baseUrl}/${encodeURIComponent(bucket)}/${encodeURIComponent(name)}`, {
        method: "POST",
        headers: { ...headers, "Content-Type": mime, "x-upsert": "false" },
        body: bytes
      });
      if (!response.ok) throw new Error(`Supabase Storage upload failed (${response.status}).`);
    },
    async download(name) {
      const response = await fetch(`${baseUrl}/${encodeURIComponent(bucket)}/${encodeURIComponent(name)}`, {
        headers
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`Supabase Storage download failed (${response.status}).`);
      return Buffer.from(await response.arrayBuffer());
    },
    async remove(names) {
      if (!names.length) return;
      const response = await fetch(`${baseUrl}/${encodeURIComponent(bucket)}`, {
        method: "DELETE",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: names })
      });
      if (!response.ok) throw new Error(`Supabase Storage cleanup failed (${response.status}).`);
    }
  };
}

async function getApprovedTaskIds(database) {
  const latest = new Map();
  for (const row of await database.prepare(
    "SELECT task_id, status FROM task_submissions ORDER BY id DESC"
  ).all()) {
    if (!latest.has(row.task_id)) latest.set(row.task_id, row.status);
  }
  return new Set([...latest].filter(([, status]) => status === "approved").map(([id]) => id));
}

function missingDependencies(task, approved) {
  const missing = [];
  if (task.team < 0) {
    for (const earlier of TASKS.filter(item => item.phase === task.phase - 1)) {
      if (!approved.has(earlier.id)) missing.push(earlier.id);
    }
  } else {
    const chain = TASKS.filter(item => item.team === task.team).sort((a, b) => a.phase - b.phase);
    const index = chain.findIndex(item => item.id === task.id);
    if (index > 0 && !approved.has(chain[index - 1].id)) missing.push(chain[index - 1].id);
  }
  for (const dependency of DEPENDENCIES[task.id] || []) {
    if (!approved.has(dependency)) missing.push(dependency);
  }
  return [...new Set(missing)];
}

async function getIdentity(request, database) {
  const token = parseCookies(request.headers.cookie)[COOKIE_NAME];
  if (!token || token.length > 200) return null;
  const row = await database.prepare(`
    SELECT users.id, users.username, users.display_name, users.role, users.team
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ? AND users.is_active = TRUE
  `).get(hashToken(token), new Date().toISOString());
  if (!row) return null;
  if (row.role === "admin" && !Object.hasOwn(ADMIN_ACCOUNTS, row.username.toLowerCase())) return null;
  return publicUser(row);
}

function requireIdentity(user) {
  if (!user) throw new HttpError(401, "Connecte-toi pour effectuer cette action.");
  return user;
}

function requireAdmin(user) {
  requireIdentity(user);
  if (user.role !== "admin" || !Object.hasOwn(ADMIN_ACCOUNTS, user.username.toLowerCase())) {
    throw new HttpError(403, "Cette page est réservée aux administrateurs Bienvenu et Souhad.");
  }
  return user;
}

async function createServer(options = {}) {
  const dataDir = options.dataDir || process.env.BOUTIQUE_DATA_DIR || path.join(__dirname, "data");
  const databaseFile = options.databaseFile || path.join(dataDir, "boutique.sqlite");
  const uploadsDir = options.uploadsDir || path.join(dataDir, "preuves");
  const databaseUrl = options.databaseUrl || process.env.DATABASE_URL;
  const isPostgres = Boolean(databaseUrl);
  const proofStorage = isPostgres ? createProofStorage() : null;
  const configuredAdminCode = options.adminAccessCode || process.env.ADMIN_ACCESS_CODE;
  if (configuredAdminCode && (typeof configuredAdminCode !== "string" || configuredAdminCode.length < 12)) {
    throw new Error("ADMIN_ACCESS_CODE must contain at least 12 characters.");
  }
  if (isPostgres) {
    const schema = readSchemaFile("schema.postgres.sql");
    var database = new PostgresDatabase(databaseUrl);
    await database.exec(schema);
  } else {
    fs.mkdirSync(path.dirname(databaseFile), { recursive: true });
    fs.mkdirSync(uploadsDir, { recursive: true });
    const { DatabaseSync } = require("node:sqlite");
    database = new DatabaseSync(databaseFile);
    database.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
    database.exec(readSchemaFile("schema.sql"));
  }
  const saveSetting = database.prepare(`
    INSERT INTO app_settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);
  let adminAccessSalt;
  let adminAccessHash;
  let adminAccessInfo = { generated: false, code: null };
  const savedSalt = await database.prepare("SELECT value FROM app_settings WHERE key = ?").get("admin_access_salt");
  const savedHash = await database.prepare("SELECT value FROM app_settings WHERE key = ?").get("admin_access_hash");
  if (configuredAdminCode) {
    adminAccessSalt = crypto.randomBytes(16).toString("hex");
    adminAccessHash = passwordHash(configuredAdminCode, adminAccessSalt);
    await saveSetting.run("admin_access_salt", adminAccessSalt);
    await saveSetting.run("admin_access_hash", adminAccessHash);
  } else if (savedSalt && savedHash) {
    adminAccessSalt = savedSalt.value;
    adminAccessHash = savedHash.value;
  } else {
    adminAccessInfo = { generated: true, code: crypto.randomBytes(18).toString("base64url") };
    adminAccessSalt = crypto.randomBytes(16).toString("hex");
    adminAccessHash = passwordHash(adminAccessInfo.code, adminAccessSalt);
    await saveSetting.run("admin_access_salt", adminAccessSalt);
    await saveSetting.run("admin_access_hash", adminAccessHash);
  }
  if (!isPostgres) {
    const userColumns = database.prepare("PRAGMA table_info(users)").all().map(column => column.name);
    if (!userColumns.includes("created_by")) {
      database.exec("ALTER TABLE users ADD COLUMN created_by INTEGER REFERENCES users(id) ON DELETE SET NULL");
    }
    if (!userColumns.includes("creation_method")) {
      database.exec("ALTER TABLE users ADD COLUMN creation_method TEXT NOT NULL DEFAULT 'registration'");
    }
    if (!userColumns.includes("is_active")) {
      database.exec("ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1");
    }
    const taskColumns = database.prepare("PRAGMA table_info(tasks)").all().map(column => column.name);
    if (!taskColumns.includes("assigned_to")) {
      database.exec("ALTER TABLE tasks ADD COLUMN assigned_to TEXT NOT NULL DEFAULT ''");
    }
    if (!taskColumns.includes("assigned_username")) {
      database.exec("ALTER TABLE tasks ADD COLUMN assigned_username TEXT NOT NULL DEFAULT ''");
    }
    migrateSQLiteUserTeams(database);
    migrateSQLiteSubmissionAccountReferences(database);
  }
  const claimAssignedAccount = database.prepare(`
    INSERT INTO assigned_account_claims (username, created_at)
    VALUES (?, ?)
    ON CONFLICT(username) DO NOTHING
  `);
  for (const username of ASSIGNED_USERNAMES) {
    const account = await database.prepare(
      "SELECT created_at FROM users WHERE lower(username) = ?"
    ).get(username);
    if (account) await claimAssignedAccount.run(username, account.created_at);
  }
  const storeTask = database.prepare(`
    INSERT INTO tasks (id, title, description, assigned_to, assigned_username, team, phase, points, due_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      description = excluded.description,
      assigned_to = excluded.assigned_to,
      assigned_username = excluded.assigned_username,
      team = excluded.team,
      phase = excluded.phase,
      points = excluded.points,
      due_at = excluded.due_at
  `);
  for (const task of TASKS) {
    await storeTask.run(
      task.id, task.title, task.description, task.assignedTo, task.assignedUsername,
      task.teamName, task.phase, task.points, task.dueAt
    );
  }
  const insertUser = database.prepare(`
    INSERT INTO users
      (username, display_name, password_salt, password_hash, role, team, created_by, creation_method, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  async function createAccount({
    username, displayName, password, role, team, createdBy = null, creationMethod = "registration"
  }) {
    const normalizedUsername = typeof username === "string" ? username.trim() : "";
    const normalizedName = typeof displayName === "string" ? displayName.trim() : "";
    if (!/^[A-Za-z0-9_.-]{3,30}$/.test(normalizedUsername)) {
      throw new HttpError(400, "Le nom d'utilisateur doit contenir 3 à 30 lettres, chiffres, points, tirets ou soulignés.");
    }
    if (normalizedName.length < 2 || normalizedName.length > 50) {
      throw new HttpError(400, "Le nom affiché doit contenir entre 2 et 50 caractères.");
    }
    if (typeof password !== "string" || password.length < 12 || password.length > 128) {
      throw new HttpError(400, "Le mot de passe doit contenir entre 12 et 128 caractères.");
    }
    if (role === "user" && !Object.hasOwn(TEAM_NAMES, team)) {
      throw new HttpError(400, "Choisis une équipe valide.");
    }
    if (role === "user" && Object.hasOwn(ADMIN_ACCOUNTS, normalizedUsername.toLowerCase())) {
      throw new HttpError(409, "Ce nom d'utilisateur est réservé à un compte administrateur.");
    }
    if (role === "admin" && !Object.hasOwn(ADMIN_ACCOUNTS, normalizedUsername.toLowerCase())) {
      throw new HttpError(403, "Seuls Bienvenu et Souhad peuvent avoir un compte administrateur.");
    }
    const salt = crypto.randomBytes(16).toString("hex");
    const ownsTransaction = !database.isTransaction;
    try {
      if (ownsTransaction) await database.exec("BEGIN IMMEDIATE");
      const result = await insertUser.run(
        normalizedUsername, normalizedName, salt, passwordHash(password, salt),
        role, role === "user" ? team : null, createdBy, creationMethod, new Date().toISOString()
      );
      if (role === "user" && ASSIGNED_USERNAMES.has(normalizedUsername.toLowerCase())) {
        await claimAssignedAccount.run(normalizedUsername.toLowerCase(), new Date().toISOString());
      }
      const createdUser = publicUser(await database.prepare(
        "SELECT id, username, display_name, role, team FROM users WHERE id = ?"
      ).get(Number(result.lastInsertRowid)));
      if (ownsTransaction) await database.exec("COMMIT");
      return createdUser;
    } catch (error) {
      if (ownsTransaction && database.isTransaction) await database.exec("ROLLBACK");
      if (/UNIQUE constraint failed|users_username_lower_unique|duplicate key/i.test(error.message)) {
        throw new HttpError(409, "Ce nom d'utilisateur est déjà utilisé.");
      }
      throw error;
    }
  }

  async function establishSession(response, user, request) {
    const token = crypto.randomBytes(32).toString("base64url");
    const now = new Date();
    await database.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now.toISOString());
    await database.prepare(`
      INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)
    `).run(hashToken(token), user.id, new Date(now.getTime() + SESSION_MS).toISOString(), now.toISOString());
    setSessionCookie(response, token, request);
  }

  function adminAccessCodeMatches(candidate) {
    if (typeof candidate !== "string" || candidate.length > 128) return false;
    return passwordMatches(candidate, adminAccessSalt, adminAccessHash);
  }

  async function getSubmissionRecords(statuses) {
    const placeholders = statuses.map(() => "?").join(", ");
    const rows = await database.prepare(`
      SELECT
        submissions.id, submissions.task_id, tasks.title AS task_title,
        tasks.description AS task_description, tasks.points AS task_points,
        tasks.due_at AS task_due_at, tasks.assigned_to AS task_assignee,
        submissions.submitted_at, submissions.proof_name,
        submissions.status, submissions.reviewed_at, submissions.review_note,
        submissions.proof_mime,
        COALESCE(users.username, tasks.assigned_username) AS username,
        COALESCE(users.display_name, tasks.assigned_to) AS display_name,
        COALESCE(users.team, tasks.team) AS team,
        reviewer.display_name AS reviewer_name,
        submissions.id AS proof_id
      FROM task_submissions AS submissions
      JOIN tasks ON tasks.id = submissions.task_id
      LEFT JOIN users ON users.id = submissions.user_id
      LEFT JOIN users AS reviewer ON reviewer.id = submissions.reviewed_by
      WHERE submissions.status IN (${placeholders})
      ORDER BY submissions.id DESC
    `).all(...statuses);
    return Promise.all(rows.map(async row => ({
      ...row,
      teamName: row.team ? TEAM_NAMES[row.team] : "Administration",
      proofUrl: `/api/submissions/${row.proof_id}/proof`,
      proofs: (await database.prepare(`
        SELECT id, original_name AS name, mime_type AS mime
        FROM submission_files
        WHERE submission_id = ?
        ORDER BY id ASC
      `).all(row.id)).map(file => ({
        ...file,
        url: `/api/submissions/${row.id}/proofs/${file.id}`
      })),
      events: await database.prepare(`
        SELECT events.action, events.note, events.created_at,
          COALESCE(actor.display_name, 'Compte supprimé') AS actor_name
        FROM task_events AS events
        LEFT JOIN users AS actor ON actor.id = events.actor_id
        WHERE events.submission_id = ?
        ORDER BY events.id ASC
      `).all(row.id)
    })));
  }

  async function handleApi(request, response, url, user) {
    const method = request.method;
    const pathname = url.pathname;

    if (method === "GET" && pathname === "/api/session") {
      return sendJson(response, 200, { user });
    }

    if (["POST", "PATCH", "DELETE"].includes(method)) validateOrigin(request);

    if (method === "POST" && pathname === "/api/admin-login") {
      const input = requireJsonObject(await readJson(request));
      const username = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
      const displayName = ADMIN_ACCOUNTS[username];
      if (!displayName || !adminAccessCodeMatches(input.code)) {
        throw new HttpError(401, "Nom ou code administrateur incorrect.");
      }
      await database.exec("BEGIN IMMEDIATE");
      try {
        let row = await database.prepare(`
          SELECT id, username, display_name, role, team
          FROM users WHERE lower(username) = lower(?)
        `).get(username);
        if (row && row.role !== "admin") {
          throw new HttpError(401, "Nom ou code administrateur incorrect.");
        }
        if (!row) {
          await createAccount({
            username: displayName,
            displayName,
            password: crypto.randomBytes(32).toString("base64url"),
            role: "admin",
            team: null,
            creationMethod: "system"
          });
          row = await database.prepare(`
            SELECT id, username, display_name, role, team
            FROM users WHERE lower(username) = lower(?)
          `).get(username);
        }
        await database.exec("COMMIT");
        const loggedInUser = publicUser(row);
        await establishSession(response, loggedInUser, request);
        return sendJson(response, 200, { user: loggedInUser });
      } catch (error) {
        if (database.isTransaction) await database.exec("ROLLBACK");
        throw error;
      }
    }

    if (method === "POST" && pathname === "/api/register") {
      const input = requireJsonObject(await readJson(request));
      const username = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
      const person = ASSIGNED_PEOPLE.get(username);
      if (!person) {
        throw new HttpError(403, "L'inscription est réservée aux noms affichés pour les personnes assignées aux équipes.");
      }
      const requestedDisplayName = typeof input.displayName === "string" ? input.displayName.trim() : "";
      if (requestedDisplayName.toLocaleLowerCase("fr") !== person.displayName.toLocaleLowerCase("fr")) {
        throw new HttpError(400, "Le nom affiché doit correspondre à la personne sélectionnée.");
      }
      if (input.team !== person.team) {
        throw new HttpError(400, "Choisis l'équipe assignée à cette personne.");
      }
      const claim = await database.prepare(
        "SELECT username FROM assigned_account_claims WHERE username = ?"
      ).get(username);
      if (claim) throw new HttpError(409, "Un compte a déjà été créé pour cette personne. Demande de l'aide à un administrateur.");
      const newUser = await createAccount({
        ...input,
        username: person.username,
        displayName: person.displayName,
        team: person.team,
        role: "user",
        creationMethod: "registration"
      });
      await establishSession(response, newUser, request);
      return sendJson(response, 201, { user: newUser });
    }

    if (method === "GET" && pathname === "/api/admin/users") {
      requireAdmin(user);
      const users = await database.prepare(`
        SELECT users.id, users.username, users.display_name, users.team, users.role,
          users.created_at, users.creation_method, users.is_active,
          creator.display_name AS created_by_name
        FROM users
        LEFT JOIN users AS creator ON creator.id = users.created_by
        ORDER BY CASE users.role WHEN 'admin' THEN 0 ELSE 1 END, users.display_name COLLATE NOCASE
      `).all();
      const expectedAssignees = await database.prepare(`
        SELECT DISTINCT assigned_to AS name, assigned_username AS username, team
        FROM tasks
        WHERE lower(assigned_to) NOT IN ('bienvenu', 'souhad', 'responsable du projet')
      `).all();
      const expectedUsernames = new Set(expectedAssignees.map(person => person.username.toLowerCase()));
      for (const person of ASSIGNED_PEOPLE.values()) {
        if (!expectedUsernames.has(person.username)) {
          expectedAssignees.push({
            name: person.displayName,
            username: person.username,
            team: person.team
          });
        }
      }
      return sendJson(response, 200, { users, expectedAssignees });
    }

    if (method === "POST" && pathname === "/api/admin/users") {
      const administrator = requireAdmin(user);
      const input = requireJsonObject(await readJson(request));
      const newUser = await createAccount({
        ...input,
        role: "user",
        createdBy: administrator.id,
        creationMethod: "admin"
      });
      return sendJson(response, 201, { user: newUser });
    }

    const permanentDeleteMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/permanent$/);
    if (method === "DELETE" && permanentDeleteMatch) {
      requireAdmin(user);
      const accountId = Number(permanentDeleteMatch[1]);
      const account = await database.prepare(
        "SELECT id, role FROM users WHERE id = ?"
      ).get(accountId);
      if (!account || account.role !== "user") {
        throw new HttpError(404, "Compte utilisateur introuvable.");
      }
      await database.exec("BEGIN IMMEDIATE");
      try {
        await database.prepare("DELETE FROM users WHERE id = ? AND role = 'user'").run(accountId);
        await database.exec("COMMIT");
      } catch (error) {
        if (database.isTransaction) await database.exec("ROLLBACK");
        throw error;
      }
      return sendJson(response, 200, { ok: true, id: accountId, deleted: true });
    }

    const accountMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
    if (method === "PATCH" && accountMatch) {
      requireAdmin(user);
      const input = requireJsonObject(await readJson(request));
      const accountId = Number(accountMatch[1]);
      const account = await database.prepare(`
        SELECT id, username, display_name, team, role, is_active, password_salt, password_hash
        FROM users WHERE id = ?
      `).get(accountId);
      if (!account || account.role !== "user") {
        throw new HttpError(404, "Compte utilisateur introuvable.");
      }
      if (!account.is_active) throw new HttpError(409, "Réactive ce compte avant de le modifier.");

      const username = typeof input.username === "string" ? input.username.trim() : account.username;
      const displayName = typeof input.displayName === "string" ? input.displayName.trim() : account.display_name;
      const team = typeof input.team === "string" ? input.team : account.team;
      const password = typeof input.password === "string" ? input.password : "";
      const normalizedUsername = username.toLowerCase();
      if (!/^[A-Za-z0-9_.-]{3,30}$/.test(username)) {
        throw new HttpError(400, "Le nom d'utilisateur doit contenir 3 à 30 lettres, chiffres, points, tirets ou soulignés.");
      }
      if (displayName.length < 2 || displayName.length > 50) {
        throw new HttpError(400, "Le nom affiché doit contenir entre 2 et 50 caractères.");
      }
      if (!Object.hasOwn(TEAM_NAMES, team)) throw new HttpError(400, "Choisis une équipe valide.");
      if (password && (password.length < 12 || password.length > 128)) {
        throw new HttpError(400, "Le nouveau mot de passe doit contenir entre 12 et 128 caractères.");
      }
      const currentUsername = account.username.toLowerCase();
      if (ASSIGNED_USERNAMES.has(currentUsername)
        && (normalizedUsername !== currentUsername || team !== account.team)) {
        throw new HttpError(409, "Le nom et l'équipe de ce compte sont liés à ses tâches assignées; seul son nom affiché ou son mot de passe peut changer.");
      }
      if (normalizedUsername !== currentUsername && ASSIGNED_USERNAMES.has(normalizedUsername)) {
        throw new HttpError(409, "Ce nom est réservé à une personne assignée à des tâches.");
      }
      const salt = password ? crypto.randomBytes(16).toString("hex") : account.password_salt;
      const hash = password ? passwordHash(password, salt) : account.password_hash;
      try {
        const updated = await database.prepare(`
          UPDATE users
          SET username = ?, display_name = ?, team = ?, password_salt = ?, password_hash = ?
          WHERE id = ? AND role = 'user' AND is_active = TRUE
        `).run(username, displayName, team, salt, hash, accountId);
        if (!updated.changes) throw new HttpError(409, "Ce compte a été modifié entre-temps. Actualise la page.");
      } catch (error) {
        if (error instanceof HttpError) throw error;
        if (error.code === "23505" || /UNIQUE constraint failed|duplicate key/i.test(error.message)) {
          throw new HttpError(409, "Ce nom d'utilisateur est déjà utilisé.");
        }
        throw error;
      }
      return sendJson(response, 200, { ok: true, id: accountId });
    }

    if (method === "DELETE" && accountMatch) {
      requireAdmin(user);
      const accountId = Number(accountMatch[1]);
      const account = await database.prepare(
        "SELECT id, role, is_active FROM users WHERE id = ?"
      ).get(accountId);
      if (!account || account.role !== "user") {
        throw new HttpError(404, "Compte utilisateur introuvable.");
      }
      if (!account.is_active) throw new HttpError(409, "Ce compte est déjà supprimé.");
      await database.prepare("UPDATE users SET is_active = FALSE WHERE id = ? AND role = 'user'").run(accountId);
      await database.prepare("DELETE FROM sessions WHERE user_id = ?").run(accountId);
      return sendJson(response, 200, { ok: true, id: accountId, active: false });
    }

    const restoreMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/restore$/);
    if (method === "POST" && restoreMatch) {
      requireAdmin(user);
      const accountId = Number(restoreMatch[1]);
      const account = await database.prepare(
        "SELECT id, role, is_active FROM users WHERE id = ?"
      ).get(accountId);
      if (!account || account.role !== "user") {
        throw new HttpError(404, "Compte utilisateur introuvable.");
      }
      if (account.is_active) throw new HttpError(409, "Ce compte est déjà actif.");
      await database.prepare("UPDATE users SET is_active = TRUE WHERE id = ? AND role = 'user'").run(accountId);
      return sendJson(response, 200, { ok: true, id: accountId, active: true });
    }

    if (method === "GET" && pathname === "/api/admin/leaderboard") {
      requireIdentity(user);
      const accounts = await database.prepare(`
        SELECT id, username, display_name, role, team
        FROM users
      `).all();
      const submissions = await database.prepare(`
        SELECT task_id, status, submitted_at
        FROM task_submissions
        ORDER BY id DESC
      `).all();
      const latestSubmissions = new Map();
      for (const submission of submissions) {
        if (!latestSubmissions.has(submission.task_id)) {
          latestSubmissions.set(submission.task_id, submission);
        }
      }
      const usersByName = new Map(accounts.map(account => [account.username.toLowerCase(), account]));
      const standings = new Map();
      const createStanding = (username, displayName, account = null, team = null) => ({
        username: account ? account.username : username,
        displayName: account ? account.display_name : displayName,
        role: account ? account.role : null,
        team: account && account.team ? account.team : team,
        accountExists: Boolean(account),
        possiblePoints: 0,
        onTimePoints: 0,
        latePoints: 0,
        pendingPoints: 0,
        undeliveredPoints: 0,
        overduePenaltyPoints: 0,
        approvedTasks: 0,
        onTimeTasks: 0,
        lateTasks: 0,
        pendingTasks: 0,
        undeliveredTasks: 0
      });
      for (const task of TASKS) {
        if (task.assignedUsername === "responsable-du-projet"
          || Object.hasOwn(ADMIN_ACCOUNTS, task.assignedUsername.toLowerCase())) continue;
        const key = task.assignedUsername.toLowerCase();
        let standing = standings.get(key);
        if (!standing) {
          const account = usersByName.get(key);
          standing = createStanding(task.assignedUsername, task.assignedTo, account, task.teamName);
          standings.set(key, standing);
        }
        standing.possiblePoints += task.points;
        const latest = latestSubmissions.get(task.id);
        if (latest && latest.status === "approved") {
          standing.approvedTasks += 1;
          if (latest.submitted_at.slice(0, 10) <= task.dueAt) {
            standing.onTimePoints += task.points;
            standing.onTimeTasks += 1;
          } else {
            const awarded = Math.floor(task.points / 2);
            standing.latePoints += awarded;
            standing.lateTasks += 1;
          }
        } else {
          if (latest && latest.status === "submitted") {
            standing.pendingPoints += task.points;
            standing.pendingTasks += 1;
          } else {
            standing.undeliveredPoints += task.points;
            standing.undeliveredTasks += 1;
          }
          if (new Date().toISOString().slice(0, 10) > task.dueAt) {
            standing.overduePenaltyPoints += Math.floor(task.points / 2);
          }
        }
      }
      const records = [...standings.values()]
        .map(standing => ({
          ...standing,
          scorePoints: standing.onTimePoints + standing.latePoints - standing.overduePenaltyPoints
        }))
        .sort((left, right) =>
          right.scorePoints - left.scorePoints
          || right.onTimePoints - left.onTimePoints
          || left.displayName.localeCompare(right.displayName, "fr")
        )
        .map((standing, index) => ({ rank: index + 1, ...standing }));
      return sendJson(response, 200, { records });
    }

    if (method === "POST" && pathname === "/api/login") {
      const body = requireJsonObject(await readJson(request));
      const username = typeof body.username === "string" ? body.username.trim() : "";
      const password = typeof body.password === "string" ? body.password : "";
      if (password.length > 128) throw new HttpError(400, "Mot de passe invalide.");
      const row = await database.prepare(`
        SELECT id, username, display_name, password_salt, password_hash, role, team
        FROM users WHERE lower(username) = lower(?) AND is_active = TRUE
      `).get(username);
      if (!row || row.role !== "user"
        || !passwordMatches(password, row.password_salt, row.password_hash)) {
        throw new HttpError(401, "Nom d'utilisateur ou mot de passe incorrect.");
      }
      const loggedInUser = publicUser(row);
      await establishSession(response, loggedInUser, request);
      return sendJson(response, 200, { user: loggedInUser });
    }

    if (method === "POST" && pathname === "/api/logout") {
      const token = parseCookies(request.headers.cookie)[COOKIE_NAME];
      if (token) await database.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
      clearSessionCookie(response);
      return sendJson(response, 200, { ok: true });
    }

    if (method === "GET" && pathname === "/api/tasks") {
      const currentUser = requireIdentity(user);
      const ownRows = await database.prepare(`
        SELECT id, task_id, submitted_at, status, reviewed_at, review_note
        FROM task_submissions WHERE user_id = ? ORDER BY id DESC
      `).all(currentUser.id);
      const ownLatest = {};
      for (const row of ownRows) {
        if (!ownLatest[row.task_id]) ownLatest[row.task_id] = row;
      }
      const latestSubmissions = {};
      const pendingTaskIds = [];
      const latestRows = await database.prepare(`
        SELECT task_id, status FROM task_submissions ORDER BY id DESC
      `).all();
      const allLatest = new Map();
      for (const row of latestRows) {
        if (!allLatest.has(row.task_id)) allLatest.set(row.task_id, row.status);
      }
      for (const [taskId, status] of allLatest) {
        if (status === "submitted") pendingTaskIds.push(taskId);
      }
      if (currentUser.role === "admin") {
        const rows = await database.prepare(`
          SELECT task_submissions.task_id, task_submissions.status,
            COALESCE(users.display_name, tasks.assigned_to) AS submitted_by,
            task_submissions.submitted_at
          FROM task_submissions
          JOIN tasks ON tasks.id = task_submissions.task_id
          LEFT JOIN users ON users.id = task_submissions.user_id
          ORDER BY task_submissions.id DESC
        `).all();
        for (const row of rows) {
          if (!latestSubmissions[row.task_id]) latestSubmissions[row.task_id] = row;
        }
      }
      return sendJson(response, 200, {
        approvedTasks: [...await getApprovedTaskIds(database)],
        mySubmissions: ownLatest,
        latestSubmissions,
        pendingTaskIds
      });
    }

    if (method === "GET" && pathname === "/api/review-queue") {
      requireAdmin(user);
      return sendJson(response, 200, { records: await getSubmissionRecords(["submitted"]) });
    }

    if (method === "GET" && pathname === "/api/history") {
      requireAdmin(user);
      return sendJson(response, 200, { records: await getSubmissionRecords(["approved", "rejected"]) });
    }

    if (method === "POST" && pathname === "/api/submissions") {
      const currentUser = requireIdentity(user);
      const input = requireJsonObject(await readJson(request));
      const task = getTask(input.taskId);
      if (!task) throw new HttpError(400, "Tâche inconnue.");
      if (currentUser.role !== "admin" && TEAMS[task.team] !== currentUser.team) {
        throw new HttpError(403, "Cette tâche n'appartient pas à ton équipe.");
      }
      if (currentUser.role !== "admin" && task.assignedUsername !== currentUser.username.toLowerCase()) {
        throw new HttpError(403, `Cette tâche est assignée à ${task.assignedTo}.`);
      }
      const approved = await getApprovedTaskIds(database);
      const missing = missingDependencies(task, approved);
      if (missing.length) {
        throw new HttpError(409, `Cette tâche attend la validation de : ${missing.join(", ")}.`);
      }
      const inputFiles = input.files === undefined
        ? [{ fileName: input.fileName, dataUrl: input.dataUrl }]
        : input.files;
      if (!Array.isArray(inputFiles) || inputFiles.length < 1 || inputFiles.length > MAX_PROOF_FILES) {
        throw new HttpError(400, `Choisis de 1 à ${MAX_PROOF_FILES} fichiers de preuve.`);
      }
      const proofs = inputFiles.map(file => {
        if (!file || typeof file.fileName !== "string" || file.fileName.length > 160) {
          throw new HttpError(400, "Nom de fichier invalide.");
        }
        const proof = decodeProof(file.dataUrl);
        const originalName = path.basename(file.fileName.replace(/\\/g, "/"))
          .replace(/[\u0000-\u001f\u007f]/g, "")
          .slice(0, 120) || `preuve${proof.extension}`;
        return { ...proof, originalName };
      });
      const totalBytes = proofs.reduce((total, proof) => total + proof.bytes.length, 0);
      if (totalBytes > MAX_PROOF_TOTAL_BYTES) {
        const maximum = Math.floor(MAX_PROOF_TOTAL_BYTES / 1024 / 1024);
        throw new HttpError(413, `La taille totale des preuves ne peut pas dépasser ${maximum} Mo sur cet hébergement.`);
      }
      const storedProofs = proofs.map(proof => {
        const storedName = `${crypto.randomUUID()}${proof.extension}`;
        return { ...proof, storedName, filePath: path.join(uploadsDir, storedName) };
      });
      const submittedAt = new Date().toISOString();
      const createdFiles = [];
      try {
        for (const proof of storedProofs) {
          if (isPostgres) {
            await proofStorage.upload(proof.storedName, proof.bytes, proof.mime);
            createdFiles.push(proof.storedName);
          } else {
            fs.writeFileSync(proof.filePath, proof.bytes, { flag: "wx" });
            createdFiles.push(proof.filePath);
          }
        }
        await database.exec("BEGIN IMMEDIATE");
        if (isPostgres) {
          await database.query("SELECT pg_advisory_xact_lock(hashtext($1))", [task.id]);
        }
        const latest = await database.prepare(
          "SELECT status FROM task_submissions WHERE task_id = ? ORDER BY id DESC LIMIT 1"
        ).get(task.id);
        if (latest && latest.status !== "rejected") {
          throw new HttpError(409, "Une preuve est déjà en cours de validation ou la tâche est terminée.");
        }
        const result = await database.prepare(`
          INSERT INTO task_submissions
            (task_id, user_id, submitted_at, proof_file, proof_name, proof_mime, status)
          VALUES (?, ?, ?, ?, ?, ?, 'submitted')
        `).run(
          task.id, currentUser.id, submittedAt,
          storedProofs[0].storedName, storedProofs[0].originalName, storedProofs[0].mime
        );
        const submissionId = Number(result.lastInsertRowid);
        const insertProof = database.prepare(`
          INSERT INTO submission_files (submission_id, stored_name, original_name, mime_type)
          VALUES (?, ?, ?, ?)
        `);
        for (const proof of storedProofs) {
          await insertProof.run(submissionId, proof.storedName, proof.originalName, proof.mime);
        }
        await database.prepare(`
          INSERT INTO task_events (submission_id, actor_id, action, created_at)
          VALUES (?, ?, 'submitted', ?)
        `).run(submissionId, currentUser.id, submittedAt);
        await database.exec("COMMIT");
        return sendJson(response, 201, {
          id: submissionId,
          status: "submitted",
          proofCount: storedProofs.length
        });
      } catch (error) {
        if (database.isTransaction) await database.exec("ROLLBACK");
        if (isPostgres) {
          await proofStorage.remove(createdFiles);
        } else {
          for (const filePath of createdFiles) fs.rmSync(filePath, { force: true });
        }
        if (error.code === "23505" && error.constraint === "task_submissions_one_pending_per_task") {
          throw new HttpError(409, "Une preuve est déjà en cours de validation ou la tâche est terminée.");
        }
        throw error;
      }
    }

    const proofMatch = pathname.match(/^\/api\/submissions\/(\d+)\/proof(?:s\/(\d+))?$/);
    if (method === "GET" && proofMatch) {
      const currentUser = requireIdentity(user);
      const row = await database.prepare(`
        SELECT submissions.user_id, files.stored_name, files.original_name, files.mime_type
        FROM task_submissions AS submissions
        JOIN submission_files AS files ON files.submission_id = submissions.id
        WHERE submissions.id = ? ${proofMatch[2] ? "AND files.id = ?" : ""}
        ORDER BY files.id ASC
        LIMIT 1
      `).get(...(proofMatch[2]
        ? [Number(proofMatch[1]), Number(proofMatch[2])]
        : [Number(proofMatch[1])]));
      if (!row) throw new HttpError(404, "Preuve introuvable.");
      if (currentUser.role !== "admin" && currentUser.id !== row.user_id) {
        throw new HttpError(403, "Cette preuve ne t'appartient pas.");
      }
      const filePath = path.join(uploadsDir, path.basename(row.stored_name));
      const proofBytes = isPostgres
        ? await proofStorage.download(row.stored_name)
        : fs.existsSync(filePath) ? await fs.promises.readFile(filePath) : null;
      if (!proofBytes) throw new HttpError(404, "Le fichier de preuve est introuvable.");
      const encodedName = encodeURIComponent(row.original_name)
        .replace(/['()*]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
      response.writeHead(200, {
        "Content-Type": row.mime_type,
        "Content-Disposition": `${row.mime_type.startsWith("image/") ? "inline" : "attachment"}; filename="${path.basename(row.stored_name)}"; filename*=UTF-8''${encodedName}`,
        "Content-Length": proofBytes.length,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff"
      });
      return response.end(proofBytes);
    }

    const reviewMatch = pathname.match(/^\/api\/submissions\/(\d+)\/review$/);
    if (method === "POST" && reviewMatch) {
      const reviewer = requireAdmin(user);
      const input = requireJsonObject(await readJson(request));
      if (!["approved", "rejected"].includes(input.status)) {
        throw new HttpError(400, "La décision doit être approved ou rejected.");
      }
      const note = typeof input.note === "string" ? input.note.trim() : "";
      if (note.length > 500) throw new HttpError(400, "Le commentaire ne peut pas dépasser 500 caractères.");
      const submissionId = Number(reviewMatch[1]);
      const submission = await database.prepare(
        "SELECT id, task_id, status FROM task_submissions WHERE id = ?"
      ).get(submissionId);
      if (!submission) throw new HttpError(404, "Envoi introuvable.");
      if (submission.status !== "submitted") {
        throw new HttpError(409, "Cet envoi a déjà été traité.");
      }
      if (input.status === "approved") {
        const missing = missingDependencies(getTask(submission.task_id), await getApprovedTaskIds(database));
        if (missing.length) {
          throw new HttpError(409, `Impossible de valider : il manque ${missing.join(", ")}.`);
        }
      }
      const reviewedAt = new Date().toISOString();
      await database.exec("BEGIN IMMEDIATE");
      try {
        const updated = await database.prepare(`
          UPDATE task_submissions
          SET status = ?, reviewed_by = ?, reviewed_at = ?, review_note = ?
          WHERE id = ? AND status = 'submitted'
        `).run(input.status, reviewer.id, reviewedAt, note || null, submissionId);
        if (!updated.changes) throw new HttpError(409, "Cet envoi a déjà été traité.");
        await database.prepare(`
          INSERT INTO task_events (submission_id, actor_id, action, note, created_at)
          VALUES (?, ?, ?, ?, ?)
        `).run(submissionId, reviewer.id, input.status, note || null, reviewedAt);
        await database.exec("COMMIT");
      } catch (error) {
        if (database.isTransaction) await database.exec("ROLLBACK");
        throw error;
      }
      return sendJson(response, 200, { id: submissionId, status: input.status });
    }

    return sendJson(response, 404, { error: "Route introuvable." });
  }

  const server = http.createServer(async (request, response) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    response.setHeader("Content-Security-Policy", CONTENT_SECURITY_POLICY);
    try {
      const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
      const user = await getIdentity(request, database);
      if (url.pathname === "/" || url.pathname === "/index.html") {
        if (!user) return sendRedirect(response, "/login.html");
      }
      if (url.pathname === "/login.html" && user) return sendRedirect(response, "/");
      if (url.pathname === "/admin-login.html" && user) {
        return sendRedirect(response, user.role === "admin" ? "/history.html" : "/");
      }
      if (url.pathname === "/history.html") {
        if (!user) return sendRedirect(response, "/login.html");
        if (user.role !== "admin") return sendRedirect(response, "/index.html?access=denied");
      }
      if (url.pathname === "/admin-users.html") {
        if (!user) return sendRedirect(response, "/admin-login.html");
        if (user.role !== "admin") return sendRedirect(response, "/index.html?access=denied");
      }
      if (url.pathname === "/leaderboard.html") {
        if (!user) return sendRedirect(response, "/login.html");
      }
      if (url.pathname.startsWith("/api/")) {
        await handleApi(request, response, url, user);
        return;
      }
      const entry = STATIC_FILES[url.pathname];
      if (!entry || !["GET", "HEAD"].includes(request.method)) {
        response.writeHead(404);
        response.end("Introuvable");
        return;
      }
      const content = await fs.promises.readFile(path.join(__dirname, entry[0]));
      response.writeHead(200, {
        "Content-Type": entry[1],
        "Cache-Control": "no-cache"
      });
      response.end(request.method === "HEAD" ? undefined : content);
    } catch (error) {
      if (response.headersSent) {
        response.destroy(error);
        return;
      }
      if (error instanceof URIError) {
        sendJson(response, 400, { error: "Requête invalide." });
        return;
      }
      if (!(error instanceof HttpError)) console.error(error);
      sendJson(response, error instanceof HttpError ? error.status : 500, {
        error: error instanceof HttpError ? error.message : "Erreur interne du serveur."
      });
    }
  });
  let closePromise;
  server.closeDatabase = () => {
    if (!closePromise) closePromise = Promise.resolve(database.close());
    return closePromise;
  };
  server.on("close", () => {
    server.closeDatabase().catch(error => console.error("Impossible de fermer la base de données.", error));
  });
  server.adminAccessInfo = adminAccessInfo;
  return server;
}

function decodeProof(dataUrl) {
  if (typeof dataUrl !== "string" || dataUrl.length > Math.ceil(MAX_PROOF_FILE_BYTES * 4 / 3) + 100) {
    throw new HttpError(413, `Chaque fichier ne peut pas dépasser ${Math.floor(MAX_PROOF_FILE_BYTES / 1024 / 1024)} Mo sur cet hébergement.`);
  }
  const match = dataUrl.match(/^data:([^;,]+);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match || !Object.hasOwn(PROOF_EXTENSIONS, match[1])) {
    throw new HttpError(400, "Formats acceptés : PNG, JPEG, WebP, PDF, DOCX et TXT.");
  }
  const mime = match[1];
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > MAX_PROOF_FILE_BYTES) {
    throw new HttpError(413, `Chaque fichier ne peut pas dépasser ${Math.floor(MAX_PROOF_FILE_BYTES / 1024 / 1024)} Mo sur cet hébergement.`);
  }
  const valid = mime === "image/png"
    ? bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : mime === "image/jpeg"
      ? bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      : mime === "image/webp"
        ? bytes.length >= 12 && bytes.subarray(0, 4).toString("ascii") === "RIFF"
          && bytes.subarray(8, 12).toString("ascii") === "WEBP"
        : mime === "application/pdf"
          ? bytes.subarray(0, 5).toString("ascii") === "%PDF-"
          : mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            ? bytes.length >= 4 && bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))
            : mime === "text/plain";
  if (!valid) throw new HttpError(400, "Le contenu du fichier ne correspond pas à son format déclaré.");
  if (mime === "text/plain") {
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new HttpError(400, "Le fichier texte doit être encodé en UTF-8.");
    }
  }
  return { bytes, mime, extension: PROOF_EXTENSIONS[mime] };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || "127.0.0.1";
  createServer().then(server => {
    server.listen(port, host, () => {
      const address = server.address();
      console.log(`Projet Boutique disponible sur http://${host}:${address.port}`);
      console.log(`Données et preuves enregistrées dans : ${process.env.BOUTIQUE_DATA_DIR || path.join(__dirname, "data")}`);
      if (server.adminAccessInfo.generated) {
        console.log(`Code commun de connexion administrateur (à conserver en privé) : ${server.adminAccessInfo.code}`);
      }
    });
  }).catch(error => {
    console.error("Impossible de démarrer le serveur Boutique.", error);
    process.exitCode = 1;
  });
}

module.exports = { createServer };
