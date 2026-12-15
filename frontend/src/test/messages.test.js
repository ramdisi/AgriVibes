import { describe, expect, it } from "vitest";
import { buildSourceList, buildTrace, buildTurnView } from "../contracts/messages.js";

const TURN = {
  message: "Is my field stressed?",
  answer: "Yes. [cg-06-fert-3]",
  tools_called: [
    "list_fields",
    "save_requirements",
    "ask_weather_agent",
    "ask_farm_context_agent",
    "ask_knowledge_agent",
  ],
  requirements: {
    field_id: "SL-PADDY-SAT-FAIL",
    crop: "paddy",
    problem: "stress",
    timeframe: "now",
  },
  findings: {
    weather: {
      summary: "**46 mm** forecast.",
      data: { rainfall_last_7_days_mm: 112.0, heavy_rain_expected: true },
      sources: [],
    },
    farm_context: {
      summary: "Satellite data timed out.",
      data: {},
      sources: [],
    },
    knowledge: {
      summary: "Wait. [cg-06-fert-3]",
      data: { found: true, citations: ["cg-06-fert-3"] },
      sources: [
        {
          id: "cg-06-fert-3",
          source: "CG-06.pdf",
          page: 3,
          text: "Avoid spraying before rain.",
          rerank_score: 0.991,
        },
      ],
    },
  },
  seconds: 44.9,
};

describe("messages contract", () => {
  it("builds turn view with question, trace, cited answer, and sources", () => {
    const view = buildTurnView(TURN, 0);
    expect(view.question).toBe("Is my field stressed?");
    expect(view.answerMarkdown).toBe("Yes. [1]");
    expect(view.trace.title).toBe("Worked with 3 agents");
    expect(view.trace.steps.map((s) => s.title)).toEqual([
      "Looked up your registered fields",
      "Saved what you need to memory",
      "Weather agent",
      "Farm context agent",
      "Knowledge agent",
    ]);
    expect(view.sources.title).toBe("Used 1 source");
  });

  it("flags specialists with empty data in trace log", () => {
    const trace = buildTrace(TURN, 4);
    expect(trace.id).toBe("turn-4");
    expect(trace.durationSeconds).toBe(45);
    expect(trace.log).toBe("No data from Farm context");
    expect(trace.steps[1].content).toBe("SL-PADDY-SAT-FAIL · paddy · stress · now");
    expect(trace.steps[2].log).toBe("Done");
    expect(trace.steps[2].content).toContain("Rainfall last 7 days **112 mm**");
    expect(trace.steps[3].log).toBe("No data");
  });

  it("returns null trace when no tools were called", () => {
    expect(
      buildTrace(
        { message: "Thanks", answer: "You're welcome.", tools_called: [] },
        0
      )
    ).toBeNull();
  });

  it("formats sources with page, relevance score, and truncated quote", () => {
    const list = buildSourceList(TURN);
    expect(list.title).toBe("Used 1 source");
    expect(list.items[0]).toEqual({
      number: 1,
      id: "cg-06-fert-3",
      source: "CG-06.pdf",
      page: 3,
      rerankScore: "0.99",
      quote: "Avoid spraying before rain.",
    });
  });
});
