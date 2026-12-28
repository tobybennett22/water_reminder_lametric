import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { applyNodeResponse, corsPreflight, dispatchApi } from "./http.js";
import { headerObject, readNodeBody } from "./request.js";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const previewFile = join(root, "preview", "index.html");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".gif": "image/gif",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function send(res, status, headers, body) {
  res.writeHead(status, headers);
  res.end(body);
}

async function serveFile(res, filePath) {
  const data = await readFile(filePath);
  send(res, 200, {
    "Content-Type": MIME[extname(filePath)] || "application/octet-stream",
    "Cache-Control": "no-store",
  }, data);
}

export function createAppServer() {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      if (req.method === "OPTIONS") {
        applyNodeResponse(res, corsPreflight());
        return;
      }

      if (url.pathname === "/" || url.pathname === "/preview" || url.pathname === "/preview/") {
        if (req.method !== "GET" && req.method !== "HEAD") {
          send(res, 405, { "Content-Type": "application/json; charset=utf-8" }, JSON.stringify({ error: "method_not_allowed" }));
          return;
        }
        await serveFile(res, previewFile);
        return;
      }
      if (url.pathname.startsWith("/assets/")) {
        const relative = normalize(url.pathname.slice("/assets/".length));
        if (relative.startsWith("..")) {
          send(res, 400, { "Content-Type": "text/plain; charset=utf-8" }, "Bad path");
          return;
        }
        await serveFile(res, join(root, "assets", relative));
        return;
      }

      const body = req.method === "GET" || req.method === "HEAD" ? {} : await readNodeBody(req);
      const result = await dispatchApi({
        method: req.method,
        pathname: url.pathname,
        query: url.searchParams,
        headers: headerObject(req.headers),
        body,
      });
      applyNodeResponse(res, result);
    } catch (error) {
      send(res, 500, { "Content-Type": "application/json; charset=utf-8" }, JSON.stringify({ error: "server_error", message: error.message }));
    }
  });
}

export function startServer(port = Number(process.env.PORT) || 3000) {
  const server = createAppServer();
  return new Promise((resolve) => {
    server.listen(port, () => resolve(server));
  });
}

const isDirect = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirect) {
  const port = Number(process.env.PORT) || 3000;
  startServer(port).then(() => {
    console.log(`Water reminder listening on http://localhost:${port}`);
    console.log(`Preview: http://localhost:${port}/preview`);
    console.log(`API:     http://localhost:${port}/api/lametric`);
  });
}
