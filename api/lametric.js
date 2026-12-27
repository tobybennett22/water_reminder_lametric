import { corsPreflight, handleLametricQuery } from "../src/http.js";

export default function handler(req, res) {
  if (req.method === "OPTIONS") {
    const result = corsPreflight();
    res.writeHead(result.status, result.headers);
    res.end(result.body);
    return;
  }

  const result = handleLametricQuery(req.query || {});
  res.writeHead(result.status, result.headers);
  res.end(result.body);
}
