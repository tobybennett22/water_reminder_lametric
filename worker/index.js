import { corsPreflight, dispatchApi } from "../src/http.js";
import { headerObject, readFetchBody } from "../src/request.js";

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
    const body = request.method === "GET" || request.method === "HEAD" ? {} : await readFetchBody(request);
    const pathname = url.pathname === "/" ? "/api/lametric" : url.pathname;
    const result = await dispatchApi({
      method: request.method,
      pathname,
      query: url.searchParams,
      headers: headerObject(request.headers),
      body,
    });
    return toResponse(result);
  },
};
