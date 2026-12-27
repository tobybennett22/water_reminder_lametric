import { corsPreflight, handleHealth, handleLametricQuery } from "../src/http.js";

function toResponse(result) {
  return new Response(result.body, {
    status: result.status,
    headers: result.headers,
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return toResponse(corsPreflight());
    if (url.pathname === "/health" || url.pathname === "/api/health") {
      return toResponse(handleHealth());
    }
    if (url.pathname === "/" || url.pathname === "/api/lametric" || url.pathname === "/api/lametric/") {
      return toResponse(handleLametricQuery(url.searchParams));
    }
    return new Response(JSON.stringify({ error: "not_found" }), {
      status: 404,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  },
};
