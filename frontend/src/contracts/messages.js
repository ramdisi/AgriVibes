/**
 * Transforms backend Turn objects into structured chat view models.
 */

import { getTurnSources, isFindingOk } from "../api/models.js";
import { FINDING_OF, FINDING_TITLES, STEPS, cite, evidence, status } from "./evidence.js";

/**
 * Builds the collapsible agent trace for a turn, or null if no tools were called.
 */
export function buildTrace(turn, index) {
  const tools = turn.tools_called ?? [];
  if (tools.length === 0) {
    return null;
  }

  const agents = tools.filter((name) => name in FINDING_OF || name === "ask_advisory_agent").length;
  const missing = Object.entries(turn.findings ?? {})
    .filter(([, finding]) => !isFindingOk(finding))
    .map(([name]) => FINDING_TITLES[name] ?? name);

  const title =
    agents > 0
      ? `Worked with ${agents} agent${agents !== 1 ? "s" : ""}`
      : "Checked your fields";

  const log = missing.length > 0 ? `No data from ${missing.join(", ")}` : "";
  const sources = getTurnSources(turn);

  const steps = tools.map((name, stepIndex) => {
    const findingKey = FINDING_OF[name];
    const finding = findingKey ? turn.findings?.[findingKey] : undefined;

    if (finding !== undefined) {
      return {
        id: `turn-${index}-${stepIndex}`,
        title: STEPS[name] ?? name,
        content: evidence(finding, sources),
        log: status(finding),
        ok: isFindingOk(finding),
      };
    }

    if (name === "save_requirements" && turn.requirements) {
      const parts = ["field_id", "crop", "problem", "timeframe"]
        .map((key) => turn.requirements[key])
        .filter(Boolean);
      return {
        id: `turn-${index}-${stepIndex}`,
        title: STEPS[name],
        content: parts.join(" · "),
        log: "",
        ok: true,
      };
    }

    if (name === "ask_advisory_agent") {
      return {
        id: `turn-${index}-${stepIndex}`,
        title: STEPS[name],
        content: "Weighed the evidence into the answer below.",
        log: "",
        ok: true,
      };
    }

    return {
      id: `turn-${index}-${stepIndex}`,
      title: STEPS[name] ?? name,
      content: "",
      log: "",
      ok: true,
    };
  });

  return {
    id: `turn-${index}`,
    title,
    durationSeconds: Math.round(turn.seconds ?? 0),
    log,
    hasMissing: missing.length > 0,
    steps,
  };
}

/**
 * Truncates text at a word boundary to at most 220 characters.
 */
function formatQuote(rawText) {
  const collapsed = rawText.trim().replace(/\s+/g, " ");
  if (collapsed.length <= 220) {
    return collapsed;
  }
  const sliced = collapsed.slice(0, 220);
  const lastSpace = sliced.lastIndexOf(" ");
  return (lastSpace > 0 ? sliced.slice(0, lastSpace) : sliced) + "…";
}

/**
 * Builds the collapsible source citations list for a turn, or null if none exist.
 */
export function buildSourceList(turn) {
  const sources = getTurnSources(turn);
  if (sources.length === 0) {
    return null;
  }

  const items = sources.map((source, index) => ({
    number: index + 1,
    id: source.id,
    source: source.source,
    page: source.page,
    rerankScore: source.rerank_score !== null && source.rerank_score !== undefined
      ? source.rerank_score.toFixed(2)
      : null,
    quote: formatQuote(source.text),
  }));

  return {
    title: `Used ${sources.length} source${sources.length !== 1 ? "s" : ""}`,
    items,
  };
}

/**
 * Converts one Turn into all renderable parts for the UI.
 */
export function buildTurnView(turn, index) {
  const sources = getTurnSources(turn);
  return {
    id: `turn-${index}`,
    question: turn.message,
    trace: buildTrace(turn, index),
    answerMarkdown: cite(turn.answer, sources),
    sources: buildSourceList(turn),
  };
}
