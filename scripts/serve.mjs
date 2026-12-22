// Same-origin local web build, including signed local storage URLs.
import http from "node:http";
import https from "node:https";
import { createReadStream, statSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
const root = resolve("dist");
const origin = new URL(process.env.API_ORIGIN || "http://127.0.0.1:8000");
http
  .createServer((req, res) => {
    if (req.url.startsWith("/v1/")) {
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
    const file = resolve(
      root,
      "." + decodeURI(new URL(req.url, "http://localhost").pathname),
    );
    const target =
      file.startsWith(root + sep) &&
      statSync(file, { throwIfNoEntry: false })?.isFile()
        ? file
        : resolve(root, "index.html");
    res.setHeader(
      "Content-Type",
      {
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
  .listen(4173, "127.0.0.1");
