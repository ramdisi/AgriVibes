import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "../App.jsx";
import { BackendUnavailable } from "../api/client.js";

const REPLY = {
  thread_id: "thread-1",
  message: "Is my Minneriya paddy field stressed?",
  answer: "Wait before spraying. [cg-06-fertiliser-3]",
  tools_called: [
    "list_fields",
    "save_requirements",
    "ask_weather_agent",
    "ask_knowledge_agent",
  ],
  requirements: {
    field_id: "SL-PADDY-MINNERIYA",
    crop: "paddy",
    problem: "stress",
    timeframe: "now",
  },
  findings: {
    weather: {
      summary: "**46 mm** forecast.",
      data: { rainfall_forecast_next_48_hours_mm: 46 },
      sources: [],
    },
    knowledge: {
      summary: "Avoid spraying before rain. [cg-06-fertiliser-3]",
      data: { found: true, citations: ["cg-06-fertiliser-3"] },
      sources: [
        {
          id: "cg-06-fertiliser-3",
          source: "CG-06.pdf",
          page: 3,
          text: "Avoid spraying before heavy rain.",
          rerank_score: 0.99,
        },
      ],
    },
  },
  seconds: 12.4,
};

function createFakeClient(overrides = {}) {
  return {
    isUp: vi.fn().mockResolvedValue(true),
    getMe: vi.fn().mockResolvedValue({ id: "frm_7f3a9c2e", name: "Nimal Perera" }),
    listThreads: vi.fn().mockResolvedValue([]),
    getThread: vi.fn(),
    deleteThread: vi.fn().mockResolvedValue(undefined),
    chat: vi.fn().mockResolvedValue(REPLY),
    ...overrides,
  };
}

describe("AgriVibe App", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("renders greeting, suggestions, and online status on load", async () => {
    const client = createFakeClient();
    render(<App client={client} />);

    expect(await screen.findByText("Hello, Nimal")).toBeInTheDocument();
    expect(screen.getByText("Backend online")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Is my Minneriya paddy field stressed?",
      })
    ).toBeInTheDocument();
  });

  it("shows offline banner and keeps URL thread id when backend is unreachable", async () => {
    window.history.replaceState(null, "", "/?thread=saved-thread");
    const client = createFakeClient({
      isUp: vi.fn().mockResolvedValue(false),
    });

    render(<App client={client} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /not reachable/i
    );
    expect(screen.getByText("Backend offline")).toBeInTheDocument();
    expect(window.location.search).toBe("?thread=saved-thread");
  });

  it("sends a suggestion click, renders trace, cited answer, and sources, and updates URL", async () => {
    const summary = {
      thread_id: "thread-1",
      title: "Is my Minneriya paddy field stressed?",
      updated_at: "2026-11-01T10:00:00Z",
      turns: 1,
    };
    const client = createFakeClient({
      listThreads: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValue([summary]),
    });

    render(<App client={client} />);

    const suggestion = await screen.findByRole("button", {
      name: "Is my Minneriya paddy field stressed?",
    });
    fireEvent.click(suggestion);

    expect(await screen.findByText(/Wait before spraying\. \[1\]/)).toBeInTheDocument();
    expect(screen.getByText("Worked with 2 agents")).toBeInTheDocument();
    expect(screen.getByText("Used 1 source")).toBeInTheDocument();
    expect(screen.getByText("SL-PADDY-MINNERIYA")).toBeInTheDocument();
    expect(window.location.search).toBe("?thread=thread-1");
  });

  it("keeps existing conversation when a follow-up request fails", async () => {
    const client = createFakeClient({
      chat: vi
        .fn()
        .mockResolvedValueOnce(REPLY)
        .mockRejectedValueOnce(
          new BackendUnavailable("AgriVibe took too long to answer.")
        ),
    });

    render(<App client={client} />);

    const box = await screen.findByLabelText("Ask about your paddy field");
    fireEvent.change(box, {
      target: { value: "Is my Minneriya paddy field stressed?" },
    });
    fireEvent.keyDown(box, { key: "Enter", code: "Enter" });
    expect(await screen.findByText(/Wait before spraying\. \[1\]/)).toBeInTheDocument();

    fireEvent.change(box, { target: { value: "And tomorrow?" } });
    fireEvent.keyDown(box, { key: "Enter", code: "Enter" });
    expect(await screen.findByRole("alert")).toHaveTextContent(/took too long/i);
    expect(screen.getByText(/Wait before spraying\. \[1\]/)).toBeInTheDocument();
  });

  it("deletes active conversation after confirmation", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    const summary = {
      thread_id: "thread-1",
      title: "Is my Minneriya paddy field stressed?",
      updated_at: "2026-11-01T10:00:00Z",
      turns: 1,
    };
    window.history.replaceState(null, "", "/?thread=thread-1");

    const client = createFakeClient({
      listThreads: vi
        .fn()
        .mockResolvedValueOnce([summary])
        .mockResolvedValueOnce([]),
      getThread: vi.fn().mockResolvedValue({
        ...summary,
        history: [REPLY],
      }),
    });

    render(<App client={client} />);
    expect(await screen.findByText(/Wait before spraying\. \[1\]/)).toBeInTheDocument();

    const deleteBtn = screen.getByRole("button", { name: /Delete conversation/i });
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      expect(client.deleteThread).toHaveBeenCalledWith("thread-1");
    });
    expect(await screen.findByText("Hello, Nimal")).toBeInTheDocument();
    expect(window.location.search).toBe("");
    confirmSpy.mockRestore();
  });
});
