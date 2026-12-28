import { onRequest } from "firebase-functions/v2/https";
import { corsPreflight, dispatchApi } from "./src/http.js";
import { headerObject, readNodeBody } from "./src/request.js";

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
  async (req, res) => {
    if (req.method === "OPTIONS") {
      send(res, corsPreflight());
      return;
    }
    const path = req.path || "/";
    const body = req.method === "GET" || req.method === "HEAD" ? {} : await readNodeBody(req);
    const result = await dispatchApi({
      method: req.method,
      pathname: path === "/" ? "/api/lametric" : path,
      query: req.query || {},
      headers: headerObject(req.headers),
      body,
    });
    send(res, result);
  },
);
