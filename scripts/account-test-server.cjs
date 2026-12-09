// Synthetic staging only. Uses real embedded PostgreSQL and trusted local TLS;
// never reads .env.local and never disables certificate validation.
const { PGlite } = require("@electric-sql/pglite");
const { createServer } = require("node:http");
const https = require("node:https");
const fs = require("node:fs");
const path = require("node:path");
const { scryptSync } = require("node:crypto");
exports.createAccountTestServer = async () => {
  const db = new PGlite();
  await db.exec(
    "create role anon;create role authenticated;create role service_role;",
  );
  await db.exec(fs.readFileSync("supabase/schema.sql", "utf8"));
  const original = {
    goals: [
      {
        id: "10000000-0000-4000-8000-000000000001",
        name: "Synthetic owner private goal",
        priority: "high",
        status: "active",
        createdAt: new Date().toISOString(),
      },
    ],
    settings: [],
    legacyMarker: "preserve-original-owner-data",
  };
  await db.query(
    "update heisenberg_state set data=$1 where account_id='owner'",
    [original],
  );
  await db.exec(
    fs.readFileSync("supabase/migrations/20261020_accounts.sql", "utf8"),
  );
  await db.exec(fs.readFileSync("supabase/migrations/20261023203523_account_session_expiry.sql","utf8"));
  await db.exec(fs.readFileSync("supabase/migrations/20261020114924_postgres_rate_limit.sql","utf8"));
  await db.exec(fs.readFileSync("supabase/migrations/20261023203523_account_session_expiry.sql","utf8"));
  const sql = async (name, args) => {
    const entries = Object.entries(args);
    if (
      !/^hb_[a-z_]+$/.test(name) ||
      entries.some(([key]) => !/^\w+$/.test(key))
    )
      throw Error("Invalid synthetic RPC");
    return (
      await db.query(
        `select public.${name}(${entries.map(([key], i) => `${key} => $${i + 1}`).join(",")}) as result`,
        entries.map(([, v]) => v),
      )
    ).rows[0].result;
  };
  const database = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.headers.apikey !== "synthetic-service") {
      res.writeHead(401).end("{}");
      return;
    }
    try {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const result = await sql(req.url.split("/").pop(), JSON.parse(raw));
      res.end(JSON.stringify(result));
    } catch (error) {
      res
        .writeHead(400)
        .end(JSON.stringify({ code: error.code || "synthetic_error" }));
    }
  });
  await new Promise((resolve) => database.listen(0, "127.0.0.1", resolve));
  const certificate = await require("selfsigned").generate(
    [{ name: "commonName", value: "localhost" }],
    {
      keySize: 2048,
      days: 1,
      extensions: [
        { name: "basicConstraints", cA: true },
        {
          name: "subjectAltName",
          altNames: [
            { type: 7, ip: "127.0.0.1" },
            { type: 2, value: "localhost" },
          ],
        },
      ],
    },
  );
  fs.mkdirSync("artifacts", { recursive: true });
  const ca = path.resolve("artifacts/account-test-ca.pem");
  fs.writeFileSync(ca, certificate.cert);
  const counters = new Map();
  const redis = https.createServer(
    { key: certificate.private, cert: certificate.cert },
    async (req, res) => {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      if (req.headers.authorization !== "Bearer synthetic-redis") {
        res.writeHead(401).end("{}");
        return;
      }
      const command = JSON.parse(raw),
        n = Number(command[2]),
        ttl = Number(command[3 + n]);
      let retry = 0;
      for (let i = 0; i < n; i++) {
        const key = command[3 + i],
          previous = counters.get(key),
          now = Date.now();
        const value =
          previous && previous.expires > now
            ? previous
            : { count: 0, expires: now + ttl * 1000 };
        value.count++;
        counters.set(key, value);
        if (value.count > Number(command[4 + n + i]))
          retry = Math.max(retry, Math.ceil((value.expires - now) / 1000));
      }
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ result: retry }));
    },
  );
  await new Promise((resolve) => redis.listen(0, "127.0.0.1", resolve));
  const key = "Legacy!Owner-Synthetic-Access#39";
  return {
    db,
    sql,
    original,
    key,
    clearLimits: async () => { counters.clear(); await db.exec("delete from public.hb_rate_limits"); },
    env: {
      HEISENBERG_RATE_LIMIT_BACKEND: "postgres",
      SUPABASE_URL: `http://127.0.0.1:${database.address().port}`,
      SUPABASE_SERVICE_ROLE_KEY: "synthetic-service",
      HEISENBERG_KEY_SALT: "synthetic-legacy-salt",
      HEISENBERG_KEY_HASH: scryptSync(
        key,
        "synthetic-legacy-salt",
        64,
      ).toString("hex"),
      HEISENBERG_LOOKUP_SECRET:
        "synthetic-lookup-pepper-at-least-32-characters",
      UPSTASH_REDIS_REST_URL: `https://127.0.0.1:${redis.address().port}`,
      UPSTASH_REDIS_REST_TOKEN: "synthetic-redis",
      NODE_EXTRA_CA_CERTS: ca,
      GEMINI_API_KEY: "",
      VERCEL: "0",
      TZ: "UTC",
    },
    close: async () => {
      database.closeAllConnections();
      redis.closeAllConnections();
      await Promise.all([
        new Promise((r) => database.close(r)),
        new Promise((r) => redis.close(r)),
      ]);
      await db.close();
    },
  };
};
