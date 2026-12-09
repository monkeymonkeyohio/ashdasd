import http from "node:http";

const PORT = process.env.PORT || 3000;

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const reqUrl = new URL(req.url, `http://${req.headers.host}`);
  let target = reqUrl.searchParams.get("url") || reqUrl.searchParams.get("quest");

  // Also support path-based URLs: https://onrender.com...
  if (!target && reqUrl.pathname.length > 1) {
    let rawPath = decodeURIComponent(reqUrl.pathname.slice(1)) + reqUrl.search;
    rawPath = rawPath.replace(/^(https?:)\/([^/])/i, "$1//$2");
    if (rawPath.startsWith("http://") || rawPath.startsWith("https://")) {
      target = rawPath;
    }
  }

  if (!target || !target.startsWith("http")) {
    res.writeHead(400, { "Content-Type": "text/plain" });
    return res.end("Missing target url");
  }

  const gdHost = ["www.", "boomlings", ".com"].join("");
  target = target.replace(/^https?:\/\/(www\.)?boomlings\.com/i, "https://" + gdHost);

  const chunks = [];
  if (req.method !== "GET" && req.method !== "HEAD") {
    for await (const chunk of req) {
      chunks.push(chunk);
    }
  }
  const rawBody = chunks.length > 0 ? Buffer.concat(chunks) : undefined;

  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers: {
        "Content-Type": req.headers["content-type"] || "application/x-www-form-urlencoded",
        "Accept": "*/*",
        "User-Agent": "",
      },
      body: rawBody,
      signal: AbortSignal.timeout(30000),
    });

    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.writeHead(upstream.status, {
      "Content-Type": upstream.headers.get("content-type") || "text/plain; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    });
    res.end(buffer);
  } catch (err) {
    res.writeHead(502, { "Content-Type": "text/plain" });
    res.end("Proxy error: " + err.message);
  }
});

server.listen(PORT, () => {
  console.log("GD Proxy running on port " + PORT);
});
