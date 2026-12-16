"use strict";

const serverless = require("serverless-http");
const { createServer } = require("../../server");

exports.handler = async (event, context) => {
  const required = ["DATABASE_URL", "SUPABASE_URL", "ADMIN_ACCESS_CODE"];
  const missing = required.filter(name => !process.env[name]);
  if (!process.env.SUPABASE_SECRET_KEY && !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    missing.push("SUPABASE_SECRET_KEY");
  }
  if (missing.length) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ error: `Configuration Netlify manquante : ${missing.join(", ")}.` })
    };
  }

  const server = await createServer();
  const functionPrefix = "/.netlify/functions/api";
  const path = event.path.startsWith(functionPrefix)
    ? event.path.slice(functionPrefix.length) || "/"
    : event.path;
  const app = serverless(server);

  try {
    return await app({ ...event, path }, context);
  } finally {
    await server.closeDatabase();
  }
};
