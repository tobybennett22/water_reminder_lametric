import { buildReminderFromQuery, queryToObject } from "./reminder.js";

export const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
  "Cache-Control": "no-store",
};

export function corsPreflight() {
  return {
    status: 204,
    headers: JSON_HEADERS,
    body: "",
  };
}

export function healthPayload() {
  return {
    ok: true,
    service: "water-reminder-lametric",
  };
}

export function handleLametricQuery(query, now = new Date()) {
  return {
    status: 200,
    headers: JSON_HEADERS,
    body: JSON.stringify(buildReminderFromQuery(queryToObject(query), now)),
  };
}

export function handleHealth() {
  return {
    status: 200,
    headers: JSON_HEADERS,
    body: JSON.stringify(healthPayload()),
  };
}

export function applyNodeResponse(res, result) {
  res.writeHead(result.status, result.headers);
  res.end(result.body);
}
