// Vercel serverless function: GET /api/scores, POST /api/scores
// Storage: Upstash Redis over its REST API (no npm dependency).
// Env vars (the Vercel Marketplace "Upstash Redis" integration sets one of these pairs):
//   UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN   or   KV_REST_API_URL / KV_REST_API_TOKEN

const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

const BOARD = "svs:best";      // sorted set: member = normalised name, score = best streak
const NAMES = "svs:names";     // hash: normalised name -> display name
const TOP_N = 10;
const MAX_STREAK = 500;        // sanity cap
const POSTS_PER_MINUTE = 10;   // per IP

const BLOCKED = ["fuck", "shit", "cunt", "bitch", "nigg", "fagg", "rape", "nazi", "dick", "cock", "pussy", "whore", "slut"];

async function redis(commands) {
  const r = await fetch(URL_ + "/pipeline", {
    method: "POST",
    headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
  });
  if (!r.ok) throw new Error("redis " + r.status);
  const out = await r.json();
  return out.map((o) => { if (o.error) throw new Error(o.error); return o.result; });
}

function cleanName(raw) {
  if (typeof raw !== "string") return null;
  const name = raw.normalize("NFKC").replace(/[^\p{L}\p{N} _.\-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 16);
  if (name.length < 1) return null;
  const squashed = name.toLowerCase().replace(/[^a-z]/g, "").replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/\$/g, "s");
  const leet = name.toLowerCase().replace(/0/g, "o").replace(/[1!]/g, "i").replace(/3/g, "e").replace(/\$/g, "s").replace(/[^a-z]/g, "");
  if (BLOCKED.some((w) => squashed.includes(w) || leet.includes(w))) return null;
  return name;
}

async function top() {
  const [rows] = await redis([["ZREVRANGE", BOARD, 0, TOP_N - 1, "WITHSCORES"]]);
  const keys = [], scores = [];
  for (let i = 0; i < rows.length; i += 2) { keys.push(rows[i]); scores.push(Number(rows[i + 1])); }
  if (!keys.length) return [];
  const [names] = await redis([["HMGET", NAMES, ...keys]]);
  return keys.map((k, i) => ({ rank: i + 1, name: names[i] || k, streak: scores[i] }));
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!URL_ || !TOKEN) return res.status(503).json({ error: "Leaderboard storage is not configured." });
  try {
    if (req.method === "GET") return res.status(200).json({ scores: await top() });

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
      const name = cleanName(body.name);
      const streak = Number(body.streak);
      if (!name) return res.status(400).json({ error: "Please choose a different name." });
      if (!Number.isInteger(streak) || streak < 1 || streak > MAX_STREAK) return res.status(400).json({ error: "Invalid score." });

      const ip = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
      const rlKey = "svs:rl:" + ip;
      const [count] = await redis([["INCR", rlKey], ["EXPIRE", rlKey, 60, "NX"]]);
      if (count > POSTS_PER_MINUTE) return res.status(429).json({ error: "Too many submissions. Try again in a minute." });

      const key = name.toLowerCase();
      // GT: only ever raise a player's best streak.
      await redis([["ZADD", BOARD, "GT", streak, key], ["HSETNX", NAMES, key, name]]);
      const [rank, best] = (await redis([["ZREVRANK", BOARD, key], ["ZSCORE", BOARD, key]])).map(Number);
      return res.status(200).json({ ok: true, rank: rank + 1, best, scores: await top() });
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (e) {
    return res.status(500).json({ error: "Leaderboard unavailable." });
  }
};
module.exports.cleanName = cleanName;
