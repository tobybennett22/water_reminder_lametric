export async function readNodeBody(req) {
  if (req.body !== undefined && req.body !== null && req.body !== "") {
    if (typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
    const text = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : String(req.body);
    return parseBodyText(text, req.headers?.["content-type"] || req.headers?.get?.("content-type"));
  }
  if (typeof req[Symbol.asyncIterator] !== "function" && typeof req.on !== "function") {
    return {};
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks.map((chunk) => (Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))).toString("utf8");
  return parseBodyText(text, req.headers?.["content-type"]);
}

export function parseBodyText(text, contentType = "") {
  const raw = String(text || "").trim();
  if (!raw) return {};
  const type = String(contentType || "").toLowerCase();
  if (type.includes("application/x-www-form-urlencoded")) {
    return Object.fromEntries(new URLSearchParams(raw));
  }
  try {
    return JSON.parse(raw);
  } catch {
    if (raw.includes("=")) return Object.fromEntries(new URLSearchParams(raw));
    return { raw };
  }
}

export async function readFetchBody(request) {
  const text = await request.text();
  return parseBodyText(text, request.headers.get("content-type"));
}

export function headerObject(headers) {
  if (!headers) return {};
  if (typeof headers.entries === "function") return Object.fromEntries(headers.entries());
  return headers;
}
