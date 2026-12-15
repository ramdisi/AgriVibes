/**
 * HTTP client for the AgriVibe FastAPI backend.
 *
 * Maps every network, timeout, HTTP, and schema failure into user-readable
 * errors (BackendUnavailable or ConversationNotFound). Never sends user_id/farmer_id.
 */

import { API, TIMEOUT_MS } from "../settings.js";
import {
  SchemaValidationError,
  parseChatReply,
  parseFarmer,
  parseThread,
  parseThreadSummary,
} from "./models.js";

export const UNREADABLE = "AgriVibe sent a reply the app could not read.";

export class BackendUnavailable extends Error {
  constructor(message, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = "BackendUnavailable";
  }
}

export class ConversationNotFound extends BackendUnavailable {
  constructor(message, cause) {
    super(message, cause);
    this.name = "ConversationNotFound";
  }
}

function validate(parser, data) {
  try {
    return parser(data);
  } catch (error) {
    if (error instanceof SchemaValidationError) {
      throw new BackendUnavailable(UNREADABLE, error);
    }
    throw error;
  }
}

export class AgriVibeClient {
  /**
   * @param {object} [options]
   * @param {string} [options.baseUrl]
   * @param {number} [options.timeoutMs]
   * @param {typeof fetch} [options.fetchImpl]
   */
  constructor({ baseUrl = API, timeoutMs = TIMEOUT_MS, fetchImpl } = {}) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.timeoutMs = timeoutMs;
    this.fetchImpl = fetchImpl ?? ((...args) => globalThis.fetch(...args));
  }

  /** Returns true when GET /health answers {"status": "ok"}. */
  async isUp() {
    try {
      const data = await this.#request("GET", "/health", { timeoutMs: 5000 });
      return data?.status === "ok";
    } catch {
      return false;
    }
  }

  /** Reads who the backend is acting for via GET /me. */
  async getMe() {
    const data = await this.#request("GET", "/me");
    return validate(parseFarmer, data);
  }

  /** Sends one message to POST /chat. Pass null for threadId to start a new thread. */
  async chat(message, threadId = null) {
    const data = await this.#request("POST", "/chat", {
      body: { message, thread_id: threadId ?? null },
    });
    return validate(parseChatReply, data);
  }

  /** Lists the farmer's conversations, most recently updated first. */
  async listThreads() {
    const data = await this.#request("GET", "/threads");
    if (!Array.isArray(data)) {
      throw new BackendUnavailable(UNREADABLE);
    }
    return data.map((item) => validate(parseThreadSummary, item));
  }

  /** Loads one conversation with every turn and its evidence. */
  async getThread(threadId) {
    const data = await this.#request("GET", `/threads/${encodeURIComponent(threadId)}`);
    return validate(parseThread, data);
  }

  /** Deletes one conversation. */
  async deleteThread(threadId) {
    await this.#request("DELETE", `/threads/${encodeURIComponent(threadId)}`);
  }

  async #request(method, path, { body, timeoutMs = this.timeoutMs } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers = {};
      const init = {
        method,
        signal: controller.signal,
        headers,
      };
      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(body);
      }

      const response = await this.fetchImpl(`${this.baseUrl}${path}`, init);

      if (!response.ok) {
        if (response.status === 404) {
          throw new ConversationNotFound(
            "That conversation no longer exists. Start a new one."
          );
        }
        if (response.status === 422) {
          throw new BackendUnavailable(
            "That message could not be sent. Keep it under 2000 characters."
          );
        }
        throw new BackendUnavailable(
          `AgriVibe's advisory service had a problem (HTTP ${response.status}). Try again in a moment.`
        );
      }

      if (response.status === 204) {
        return null;
      }

      const text = await response.text();
      if (!text) {
        return null;
      }

      try {
        return JSON.parse(text);
      } catch (error) {
        throw new BackendUnavailable(UNREADABLE, error);
      }
    } catch (error) {
      if (error instanceof BackendUnavailable) {
        throw error;
      }
      if (error?.name === "AbortError") {
        throw new BackendUnavailable(
          "AgriVibe took too long to answer. Try again in a moment.",
          error
        );
      }
      if (error instanceof TypeError) {
        throw new BackendUnavailable(
          "AgriVibe's advisory service is not reachable right now.",
          error
        );
      }
      throw new BackendUnavailable(
        "AgriVibe's advisory service did not respond properly. Try again.",
        error
      );
    } finally {
      clearTimeout(timer);
    }
  }
}

export const agrivibe = new AgriVibeClient();
