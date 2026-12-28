import { dispatchApi } from "../src/http.js";
import { headerObject, readNodeBody } from "../src/request.js";

export default async function handler(req, res) {
  const host = req.headers?.host || "localhost";
  const url = new URL(req.url || "/", `http://${host}`);
  const body = req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS"
    ? {}
    : await readNodeBody(req);
  const result = await dispatchApi({
    method: req.method,
    pathname: url.pathname,
    query: req.query || Object.fromEntries(url.searchParams),
    headers: headerObject(req.headers),
    body,
  });
  res.writeHead(result.status, result.headers);
  res.end(result.body);
}
