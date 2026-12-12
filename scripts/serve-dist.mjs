#!/usr/bin/env node
/**
 * ビルド結果（dist/client）をそのまま配信する簡易サーバー。E2E テストと目視確認用。
 * 使い方: node scripts/serve-dist.mjs [--port 4399] [--dir dist/client]
 * 既定ポートが使用中なら、空いているポートを自動で探す。
 */
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const root = resolve(arg("dir", "dist/client"));
const preferredPort = Number(arg("port", process.env.PORT ?? "4399"));
const strictPort = args.includes("--strict-port");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

function resolveFile(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  const candidates = [join(root, clean)];
  if (clean.endsWith("/")) candidates.unshift(join(root, clean, "index.html"));
  else candidates.push(join(root, clean, "index.html"), join(root, `${clean}.html`));
  for (const file of candidates) {
    if (file.startsWith(root) && existsSync(file) && statSync(file).isFile()) return file;
  }
  return null;
}

const server = createServer((req, res) => {
  const url = req.url ?? "/";
  const pathOnly = url.split("?")[0];
  // /guides → /guides/ のように、ディレクトリはスラッシュ付きへ
  if (!pathOnly.endsWith("/") && !extname(pathOnly) && existsSync(join(root, pathOnly, "index.html"))) {
    res.writeHead(308, { Location: `${pathOnly}/${url.slice(pathOnly.length)}` });
    res.end();
    return;
  }
  const file = resolveFile(url);
  if (!file) {
    const notFound = join(root, "404.html");
    res.writeHead(404, { "Content-Type": TYPES[".html"] });
    if (existsSync(notFound)) createReadStream(notFound).pipe(res);
    else res.end("Not found");
    return;
  }
  res.writeHead(200, {
    "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
    "Cache-Control": "no-cache",
  });
  createReadStream(file).pipe(res);
});

function listen(port, attemptsLeft) {
  server.once("error", (err) => {
    if (err.code === "EADDRINUSE" && !strictPort && attemptsLeft > 0) {
      listen(port + 1, attemptsLeft - 1);
    } else {
      console.error(err.message);
      process.exit(1);
    }
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(`Serving ${root} at http://127.0.0.1:${port}/`);
  });
}

if (!existsSync(root)) {
  console.error(`${root} がありません。先に pnpm build を実行してください。`);
  process.exit(1);
}
listen(preferredPort, 20);
