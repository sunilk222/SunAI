const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.VISIT_API_PORT) || 3001;
const BUILD_DIR = path.join(__dirname, "build");
const DATA_DIR = path.join(__dirname, "data");
const COUNT_FILE = path.join(DATA_DIR, "visit-count.json");
const START_COUNT = 911;

fs.mkdirSync(DATA_DIR, { recursive: true });

function readCount() {
  try {
    const parsed = JSON.parse(fs.readFileSync(COUNT_FILE, "utf8"));
    return Number.isFinite(parsed.count) ? Math.max(parsed.count, START_COUNT) : START_COUNT;
  } catch {
    return START_COUNT;
  }
}

function writeCount(count) {
  const tempFile = `${COUNT_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify({ count, updatedAt: new Date().toISOString() }));
  fs.renameSync(tempFile, COUNT_FILE);
}

let count = readCount();
let writeQueue = Promise.resolve();

function sendJson(response, status, body) {
  response.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(body));
}

function getContentType(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  const types = {
    ".css": "text/css",
    ".html": "text/html",
    ".js": "text/javascript",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".wasm": "application/wasm",
  };
  return types[extension] || "application/octet-stream";
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);

  if (url.pathname === "/api/visits") {
    if (request.method === "GET") {
      sendJson(response, 200, { count });
      return;
    }

    if (request.method === "POST") {
      writeQueue = writeQueue.then(() => {
        count += 1;
        writeCount(count);
        sendJson(response, 200, { count });
      }).catch((error) => {
        console.error("Unable to persist visit count:", error);
        sendJson(response, 500, { error: "Unable to persist visit count" });
      });
      return;
    }

    response.writeHead(405, { Allow: "GET, POST" });
    response.end();
    return;
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405);
    response.end();
    return;
  }

  const relativePath = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
  let filePath = path.resolve(BUILD_DIR, relativePath);
  if (!filePath.startsWith(BUILD_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(BUILD_DIR, "index.html");
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }
    response.writeHead(200, { "Content-Type": getContentType(filePath) });
    response.end(request.method === "HEAD" ? undefined : content);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`SunAI visit API listening on http://0.0.0.0:${PORT}`);
  console.log(`Current central visit count: ${count}`);
});
