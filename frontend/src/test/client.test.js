import { describe, expect, it } from "vitest";
import {
  AgriVibeClient,
  BackendUnavailable,
  ConversationNotFound,
} from "../api/client.js";

const TURN = {
  message: "Is my Minneriya field stressed?",
  answer: "Your field is less green than two weeks ago.",
  tools_called: [
    "list_fields",
    "save_requirements",
    "ask_farm_context_agent",
    "ask_weather_agent",
  ],
  requirements: {
    field_id: "SL-PADDY-MINNERIYA",
    crop: "paddy",
    problem: "stress",
    timeframe: "now",
  },
  findings: {
    farm_context: {
      summary: "NDVI fell 15.2%.",
      data: { ndvi_change_percentage: -15.2 },
      sources: [],
    },
    weather: {
      summary: "Weather data is unavailable.",
      data: {},
      sources: [],
    },
  },
  started_at: "2026-11-01T10:00:00Z",
  seconds: 23.6,
  a_field_added_later: "ignored",
};

const SUMMARY = {
  thread_id: "thread-1",
  title: "Is my Minneriya field stressed?",
  turns: 1,
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:24Z",
};

function makeResponse(status, body, { rawText } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () =>
      rawText !== undefined ? rawText : body === null ? "" : JSON.stringify(body),
  };
}

function clientWith(handler) {
  return new AgriVibeClient({
    baseUrl: "http://agrivibe.test",
    timeoutMs: 5000,
    fetchImpl: handler,
  });
}

describe("AgriVibeClient", () => {
  it("never sends farmer_id or user_id on POST /chat", async () => {
    let captured;
    const client = clientWith(async (url, init) => {
      captured = { url, method: init.method, body: JSON.parse(init.body) };
      return makeResponse(200, { ...TURN, thread_id: "thread-1" });
    });

    const reply = await client.chat("Is my Minneriya field stressed?");
    expect(captured).toEqual({
      url: "http://agrivibe.test/chat",
      method: "POST",
      body: { message: "Is my Minneriya field stressed?", thread_id: null },
    });
    expect(reply.thread_id).toBe("thread-1");
    expect(reply.seconds).toBe(23.6);
  });

  it("lists, gets, and deletes threads", async () => {
    const calls = [];
    const client = clientWith(async (url, init) => {
      calls.push([init.method, url]);
      if (init.method === "DELETE") return makeResponse(204, null);
      if (url.endsWith("/threads")) return makeResponse(200, [SUMMARY]);
      return makeResponse(200, { ...SUMMARY, history: [TURN] });
    });

    const [summary] = await client.listThreads();
    const thread = await client.getThread("thread-1");
    await client.deleteThread("thread-1");

    expect(summary.title).toBe("Is my Minneriya field stressed?");
    expect(thread.history[0].message).toBe("Is my Minneriya field stressed?");
    expect(calls).toEqual([
      ["GET", "http://agrivibe.test/threads"],
      ["GET", "http://agrivibe.test/threads/thread-1"],
      ["DELETE", "http://agrivibe.test/threads/thread-1"],
    ]);
  });

  it("throws ConversationNotFound on 404", async () => {
    const client = clientWith(async () =>
      makeResponse(404, { detail: "Conversation not found." })
    );
    await expect(client.chat("Hi", "deleted-thread")).rejects.toBeInstanceOf(
      ConversationNotFound
    );
    await expect(client.getThread("deleted-thread")).rejects.toBeInstanceOf(
      ConversationNotFound
    );
  });

  it("maps network, timeout, HTTP, and schema failures to readable errors", async () => {
    await expect(
      clientWith(async () => {
        const err = new Error("Aborted");
        err.name = "AbortError";
        throw err;
      }).chat("Hi")
    ).rejects.toThrow(/took too long/i);

    await expect(
      clientWith(async () => {
        throw new TypeError("Failed to fetch");
      }).chat("Hi")
    ).rejects.toThrow(/not reachable/i);

    await expect(
      clientWith(async () => makeResponse(422, { detail: [] })).chat("Hi")
    ).rejects.toThrow(/2000 characters/i);

    await expect(
      clientWith(async () => makeResponse(500, { detail: "boom" })).chat("Hi")
    ).rejects.toThrow(/HTTP 500/);

    await expect(
      clientWith(async () =>
        makeResponse(200, null, { rawText: "<html>not json</html>" })
      ).chat("Hi")
    ).rejects.toThrow(/could not read/i);

    await expect(
      clientWith(async () => makeResponse(200, { answer: "missing fields" })).chat(
        "Hi"
      )
    ).rejects.toThrow(/could not read/i);
  });

  it("reads /health status correctly", async () => {
    expect(
      await clientWith(async () => makeResponse(200, { status: "ok" })).isUp()
    ).toBe(true);
    expect(
      await clientWith(async () => makeResponse(503, { status: "down" })).isUp()
    ).toBe(false);
  });
});
