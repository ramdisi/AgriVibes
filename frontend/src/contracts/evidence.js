/**
 * Evidence formatting helpers: tool names, citations, specialist metrics, and status labels.
 */

import { isFindingCovered, isFindingOk } from "../api/models.js";

export const STEPS = {
  list_fields: "Looked up your registered fields",
  save_requirements: "Saved what you need to memory",
  ask_weather_agent: "Weather agent",
  ask_farm_context_agent: "Farm context agent",
  ask_knowledge_agent: "Knowledge agent",
  ask_advisory_agent: "Advisory agent",
};

// Advisory leaves no finding: its output is the final answer.
export const FINDING_OF = {
  ask_weather_agent: "weather",
  ask_farm_context_agent: "farm_context",
  ask_knowledge_agent: "knowledge",
};

export const FINDING_TITLES = {
  weather: "Weather",
  farm_context: "Farm context",
  knowledge: "Knowledge",
};

// Matches [cg-06-fertiliser-...-5] or [cg-06-...-5, cg-07-...-2]
const CITATION_REGEX = /\s*\[([a-z]+-\d+[\w-]*(?:,\s*[a-z]+-\d+[\w-]*)*)\]/g;

const HIDDEN_KEYS = new Set(["field_id", "citations", "found"]);

/** Maps 'cg-06-fertiliser-…-5' or 'CG-06_fertiliser….pdf' -> 'cg-06'. */
export function guide(identifier) {
  return identifier.toLowerCase().split(/[-_]/).slice(0, 2).join("-");
}

/** Replaces citation ids with short markers: [1] for a listed source, or [CG-06]. */
export function cite(text, sources = []) {
  const numbers = new Map();
  sources.forEach((source, index) => {
    const number = index + 1;
    if (!numbers.has(source.id)) {
      numbers.set(source.id, number);
    }
    const g = guide(source.source);
    if (!numbers.has(g)) {
      numbers.set(g, number);
    }
  });

  return text.replace(CITATION_REGEX, (_, group) => {
    const labels = [];
    for (const citation of group.split(/,\s*/)) {
      const g = guide(citation);
      const label = String(numbers.get(citation) ?? numbers.get(g) ?? g.toUpperCase());
      if (!labels.includes(label)) {
        labels.push(label);
      }
    }
    return " " + labels.map((label) => `[${label}]`).join("");
  });
}

function capitalize(str) {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/** Converts a data key and value into a readable label and formatted value. */
export function metric(key, value) {
  let cleanKey = key;
  let unit = "";
  if (cleanKey.endsWith("_mm")) {
    cleanKey = cleanKey.slice(0, -3);
    unit = " mm";
  } else if (cleanKey.endsWith("_percentage")) {
    cleanKey = cleanKey.slice(0, -"_percentage".length);
    unit = "%";
  }

  const label = capitalize(cleanKey.replaceAll("_", " ")).replace(/\bndvi\b/gi, "NDVI");

  let text;
  if (typeof value === "boolean") {
    text = value ? "Yes" : "No";
  } else if (typeof value === "number") {
    text = `${value}${unit}`;
  } else {
    text = `${value}${unit}`.replaceAll("_", " ");
  }

  return [label, text];
}

/** Specialist outcome badge text. */
export function status(finding) {
  if (!isFindingOk(finding)) {
    return "No data";
  }
  if (!isFindingCovered(finding)) {
    return "Not in the guides";
  }
  return "Done";
}

/** Formats a specialist's summary and numeric/boolean evidence metrics. */
export function evidence(finding, sources = []) {
  const numbers = Object.entries(finding.data ?? {})
    .filter(([key, value]) => !HIDDEN_KEYS.has(key) && (typeof value !== "object" || value === null))
    .map(([key, value]) => {
      const [label, formatted] = metric(key, value);
      return `${label} **${formatted}**`;
    });

  const text = cite(finding.summary, sources);
  return numbers.length > 0 ? `${text}\n\n${numbers.join(" · ")}` : text;
}
