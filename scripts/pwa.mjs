import { readFileSync, writeFileSync } from "node:fs";
const page = "dist/index.html";
const head = `<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icon-192.png">
<meta name="theme-color" content="#12665C">
<script>if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');</script>`;
writeFileSync(
  page,
  readFileSync(page, "utf8").replace("</head>", head + "</head>"),
);
