import { handleHealth } from "../src/http.js";

export default function handler(_req, res) {
  const result = handleHealth();
  res.writeHead(result.status, result.headers);
  res.end(result.body);
}
