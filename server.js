// BASE BUILDER — minimal X activity analyzer backend
// Node.js 18+; keep X_BEARER_TOKEN in .env, never in frontend code.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

function loadEnv() {
  try {
    const lines = fs.readFileSync(path.join(__dirname, ".env"), "utf8").split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch (_) {}
}
loadEnv();

const PORT = Number(process.env.PORT || 3000);
const TOKEN = process.env.X_BEARER_TOKEN;
const PUBLIC = path.join(__dirname, "public");

function send(res, status, data, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(type.startsWith("application/json") ? JSON.stringify(data) : data);
}
function jsonError(res, status, message, detail) {
  send(res, status, { error: message, detail });
}
async function xGet(url) {
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${TOKEN}`, "User-Agent": "BaseBuilderCommunityTool/1.0" }
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const message = body?.detail || body?.title || `X API returned ${r.status}`;
    const e = new Error(message);
    e.status = r.status;
    e.data = body;
    throw e;
  }
  return body;
}
function isBasePost(text) {
  return /(^|[^a-z0-9])@base\b|#base\b|base\.org|base chain|on base|built on base|base ecosystem|\$base\b/i.test(text || "");
}
function safeUser(u) {
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    profile_image_url: u.profile_image_url || null,
    description: u.description || "",
    followers_count: u.public_metrics?.followers_count ?? null,
    following_count: u.public_metrics?.following_count ?? null,
    verified: !!u.verified
  };
}
async function analyze(username) {
  const userData = await xGet(
    `https://api.x.com/2/users/by/username/${encodeURIComponent(username)}?user.fields=profile_image_url,public_metrics,description,verified`
  );
  const user = userData.data;
  if (!user) throw Object.assign(new Error("X user was not found."), { status: 404 });

  // X user timeline endpoint returns a limited recent sample, not lifetime history.
  const timelineUrl = `https://api.x.com/2/users/${user.id}/tweets?max_results=100&exclude=retweets&tweet.fields=created_at,public_metrics,referenced_tweets`;
  const timeline = await xGet(timelineUrl);
  const posts = timeline.data || [];
  const matches = posts.filter(p => isBasePost(p.text));
  const likes = matches.reduce((n, p) => n + (p.public_metrics?.like_count || 0), 0);
  const reposts = matches.reduce((n, p) => n + (p.public_metrics?.retweet_count || 0), 0);
  const replies = matches.reduce((n, p) => n + (p.public_metrics?.reply_count || 0), 0);
  const quotes = matches.reduce((n, p) => n + (p.public_metrics?.quote_count || 0), 0);
  // Simple transparent score based only on the recent sample.
  const score = Math.min(1000, matches.length * 10 + likes + reposts * 2 + replies + quotes * 2);
  return {
    user: safeUser(user),
    sample_size: posts.length,
    base_posts_found: matches.length,
    likes, reposts, replies, quotes,
    score,
    recent_base_posts: matches.slice(0, 5).map(p => ({
      text: p.text,
      created_at: p.created_at || null,
      url: `https://x.com/${user.username}/status/${p.id}`
    })),
    note: "Counts are based on the recent posts returned by X, not the user's lifetime activity. Only posts matching the Base keyword rules are counted."
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (req.method === "GET" && url.pathname === "/api/health") {
    return send(res, 200, { ok: true, token_configured: !!TOKEN });
  }
  if (req.method === "GET" && url.pathname === "/api/analyze") {
    if (!TOKEN) return jsonError(res, 503, "X API token is not configured on the server.");
    const username = (url.searchParams.get("username") || "").replace(/^@/, "").trim();
    if (!/^[A-Za-z0-9_]{1,15}$/.test(username)) return jsonError(res, 400, "Enter a valid X username.");
    try {
      const result = await analyze(username);
      return send(res, 200, result);
    } catch (e) {
      const status = e.status || 502;
      let message = e.message || "Could not retrieve X data.";
      if (status === 401 || status === 403) message = "X rejected the API credentials or this endpoint is not included in your access plan.";
      if (status === 429) message = "X API rate limit reached. Please try again later.";
      return jsonError(res, status, message, e.data?.type || undefined);
    }
  }
  if (req.method === "GET") {
    const requested = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
    const file = path.normalize(path.join(PUBLIC, requested));
    if (!file.startsWith(PUBLIC)) return jsonError(res, 403, "Forbidden");
    fs.readFile(file, (err, data) => {
      if (err) return jsonError(res, 404, "Not found");
      const ext = path.extname(file);
      const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml" };
      send(res, 200, data, types[ext] || "application/octet-stream");
    });
    return;
  }
  jsonError(res, 405, "Method not allowed");
});

server.listen(PORT, () => console.log(`BASE BUILDER running at http://localhost:${PORT}`));
