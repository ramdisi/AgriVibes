/**
 * Frontend configuration read from Vite environment variables (`VITE_*`).
 */

const rawApi = import.meta.env?.VITE_AGRIVIBE_API || "http://127.0.0.1:8000";
export const API = rawApi.replace(/\/+$/, "");

const parsedTimeout = Number(import.meta.env?.VITE_AGRIVIBE_TIMEOUT_MS);
// Multi-agent decision turns can take up to two minutes.
export const TIMEOUT_MS =
  Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 180_000;

// Fallback farmer metadata shown before/without GET /me. Never sent to the backend.
export const FARMER_ID = import.meta.env?.VITE_FARMER_ID || "frm_7f3a9c2e";
export const FARMER_NAME = import.meta.env?.VITE_FARMER_NAME || "Nimal Perera";

// Shown on the empty chat; clicking sends the question immediately.
// The last three exercise demo error/latency fields from FieldSat.
export const SUGGESTIONS = [
  "Is my Minneriya paddy field stressed?",
  "Should I spray fungicide on my Minneriya field this week?",
  "What is the urea rate for Bg 352?",
  "Is field SL-PADDY-SAT-FAIL stressed?",
  "Has it rained much on field SL-PADDY-WEATHER-FAIL?",
  "Should I apply urea on field SL-PADDY-SLOW this week?",
];
