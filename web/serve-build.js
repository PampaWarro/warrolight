// Serves the built remote (`yarn build`) for phones: about a third of what the
// development server sends, compressed, with the hashed files cached for good.
// `yarn serve` builds and starts it, and falls back to the development server
// if the build fails.
const fs = require("fs");
const http = require("http");
const path = require("path");
const zlib = require("zlib");

const ROOT = path.join(__dirname, "build");
const PORT = Number(process.env.PORT) || 3000;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};
const COMPRESSIBLE = new Set([".html", ".js", ".css", ".json", ".txt", ".svg"]);
// Compressed copies, by file and modification time.
const gzipped = new Map();

const INDEX = path.join(ROOT, "index.html");
if (!fs.existsSync(INDEX)) {
  console.error(`No build in ${ROOT}: run yarn build first.`);
  process.exit(1);
}

// The file a request asks for; the page itself for anything else.
function fileFor(url) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(url, "http://phone").pathname);
  } catch (err) {
    return null;
  }
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT + path.sep)) {
    return INDEX;
  }
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  return stat && stat.isFile() ? file : INDEX;
}

http
  .createServer((req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const file = fileFor(req.url);
    if (!file) {
      res.writeHead(400).end();
      return;
    }
    const ext = path.extname(file);
    const headers = {
      "Content-Type": TYPES[ext] || "application/octet-stream",
      // Hashed names change with every build; the page itself must not stick.
      "Cache-Control": file.includes(`${path.sep}static${path.sep}`)
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    };
    let body = fs.readFileSync(file);
    if (COMPRESSIBLE.has(ext) && /\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
      const key = `${file}:${fs.statSync(file).mtimeMs}`;
      if (!gzipped.has(key)) {
        gzipped.set(key, zlib.gzipSync(body));
      }
      body = gzipped.get(key);
      headers["Content-Encoding"] = "gzip";
      headers.Vary = "Accept-Encoding";
    }
    headers["Content-Length"] = body.length;
    res.writeHead(200, headers);
    res.end(req.method === "HEAD" ? undefined : body);
  })
  .on("error", (err) => {
    console.error(`Built page: can't serve on port ${PORT} (${err.code || err.message})`);
    process.exit(1);
  })
  .listen(PORT, () => console.log(`Built page on http://localhost:${PORT}`));
