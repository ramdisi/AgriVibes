/**
 * Page-level presenters: header metadata, empty-state greeting, and offline alert text.
 */

import { getTurnFieldId } from "../api/models.js";

/**
 * Computes the header title, active field id, and backend status label.
 */
export function getHeaderInfo(turns = [], online = null) {
  let fieldId = null;
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const candidate = getTurnFieldId(turns[i]);
    if (candidate) {
      fieldId = candidate;
      break;
    }
  }

  return {
    title: turns.length > 0 ? turns[0].message : "New conversation",
    fieldId,
    onlineLabel:
      online === null ? null : online ? "Backend online" : "Backend offline",
  };
}

/**
 * Empty-state greeting shown above the suggestion cards.
 */
export function getGreeting(name = "") {
  const first = name.trim().split(/\s+/)[0] || "there";
  return {
    heading: `Hello, ${first}`,
    body: "Ask about your paddy field. The agents check satellite data, the weather and the Department of Agriculture's guides before they answer.",
  };
}

/**
 * Offline banner copy when the backend cannot be reached.
 */
export function getOfflineAlert(apiUrl) {
  return `The AgriVibe backend is not reachable at ${apiUrl}. Start it, then reload this page.`;
}
