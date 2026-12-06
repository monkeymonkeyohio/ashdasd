export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Ignore browser favicon requests
    if (url.pathname === "/favicon.ico") {
      return new Response(null, { status: 204 });
    }

    // 1. Handle CORS Preflight
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "*",
          "Access-Control-Max-Age": "86400",
        },
      });
    }

    // 2. Extract and decode target URL safely
    let target = url.searchParams.get("url") || url.searchParams.get("quest");

    if (!target) {
      let pathOnly = request.url.slice(url.origin.length + 1);
      pathOnly = pathOnly.replace(/^(https?:)\/([^/])/i, "$1//$2");
      try {
        pathOnly = decodeURIComponent(pathOnly);
      } catch {}

      if (pathOnly.startsWith("http://") || pathOnly.startsWith("https://")) {
        target = pathOnly;
      }
    }

    if (!target || !target.startsWith("http")) {
      return new Response("Missing target URL", {
        status: 400,
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    }

    // Force HTTPS + www. for Boomlings
    const gdHost = "www.boomlings" + ".com";
    target = target.replace(
      /^https?:\/\/(www\.)?boomlings\.com/i,
      "https://" + gdHost
    );

    // Route Boomlings requests through your Vercel relay (split to avoid link filters)
    const relayBase = "YOUR_VERCEL_DEPLOYMENT_LINK" + ".app/api/proxy?url=";
    let fetchTarget = target;
    if (target.includes(gdHost)) {
      fetchTarget = relayBase + encodeURIComponent(target);
    }

    // 3. Build clean headers
    const newHeaders = new Headers();
    const contentType = request.headers.get("content-type");
    if (contentType) {
      newHeaders.set("Content-Type", contentType);
    }
    newHeaders.set("Accept", "*/*");

    // 4. Preserve body for POST requests
    const body =
      request.method !== "GET" && request.method !== "HEAD"
        ? await request.arrayBuffer()
        : undefined;

    try {
      const response = await fetch(fetchTarget, {
        method: request.method,
        headers: newHeaders,
        body,
        redirect: "follow",
      });

      const resBody = await response.arrayBuffer();
      const resHeaders = new Headers(response.headers);

      resHeaders.delete("content-encoding");
      resHeaders.delete("content-length");

      resHeaders.set("Access-Control-Allow-Origin", "*");
      resHeaders.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      resHeaders.set("Access-Control-Allow-Headers", "*");

      return new Response(resBody, {
        status: response.status,
        statusText: response.statusText,
        headers: resHeaders,
      });
    } catch (err) {
      return new Response("Proxy error: " + err.message, {
        status: 502,
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    }
  },
};
