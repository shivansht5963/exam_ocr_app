// Same-origin Expo web build and streaming API proxy.
import http from "node:http";
import https from "node:https";
import { createReadStream, statSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
const root = resolve("dist");
if (process.env.RAILWAY_ENVIRONMENT && !process.env.API_ORIGIN)
  throw Error("Set API_ORIGIN to the Railway backend.");
const origin = new URL(process.env.API_ORIGIN || "http://127.0.0.1:8000");
http
  .createServer((req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (req.url.startsWith("/v1/") || req.url === "/openapi.json") {
      const upstream = (origin.protocol === "https:" ? https : http).request(
        origin,
        {
          path: req.url,
          method: req.method,
          headers: { ...req.headers, host: origin.host },
        },
        (r) => {
          res.writeHead(r.statusCode, r.headers);
          r.pipe(res);
        },
      );
      upstream.on("error", () => res.writeHead(502).end());
      return req.pipe(upstream);
    }
    let pathname;
    try {
      pathname = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      if (pathname.includes("\0")) throw Error();
    } catch {
      return res.writeHead(400).end();
    }
    const file = resolve(root, "." + pathname);
    const target =
      file.startsWith(root + sep) &&
      statSync(file, { throwIfNoEntry: false })?.isFile()
        ? file
        : resolve(root, "index.html");
    res.setHeader(
      "Content-Type",
      {
        ".webmanifest": "application/manifest+json",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".woff2": "font/woff2",
        ".js": "text/javascript",
        ".css": "text/css",
        ".ttf": "font/ttf",
        ".png": "image/png",
        ".html": "text/html",
      }[extname(target)] || "application/octet-stream",
    );
    createReadStream(target)
      .on("error", () => res.writeHead(404).end())
      .pipe(res);
  })
  .listen(
    Number(process.env.PORT || 4173),
    process.env.PORT ? "::" : "127.0.0.1",
  );
