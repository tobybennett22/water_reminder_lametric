import { onRequest } from "firebase-functions/v2/https";
import { corsPreflight, handleHealth, handleLametricQuery } from "./src/http.js";

function send(res, result) {
  res.set(result.headers);
  res.status(result.status).send(result.body);
}

export const lametric = onRequest(
  {
    region: "europe-west2",
    cors: true,
    invoker: "public",
  },
  (req, res) => {
    if (req.method === "OPTIONS") {
      send(res, corsPreflight());
      return;
    }
    const path = req.path || "/";
    if (path === "/health" || path.endsWith("/health")) {
      send(res, handleHealth());
      return;
    }
    send(res, handleLametricQuery(req.query || {}));
  },
);
