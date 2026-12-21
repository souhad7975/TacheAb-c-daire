"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "dist");
const publicFiles = [
  "index.html",
  "login.html",
  "admin-login.html",
  "admin-users.html",
  "history.html",
  "leaderboard.html",
  "styles.css",
  "script.js",
  "login.js",
  "admin-login.js",
  "admin-users.js",
  "history.js",
  "leaderboard.js"
];

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
for (const file of publicFiles) {
  fs.copyFileSync(path.join(root, file), path.join(output, file));
}
