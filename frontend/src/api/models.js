/**
 * Backend contract validators and domain helpers.
 *
 * Mirrors src/agrivibe/models/ in agrivibe-be: ignores unknown fields added by
 * future backend updates and validates required fields for UI rendering.
 */

export class SchemaValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "SchemaValidationError";
  }
}

function assertObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new SchemaValidationError(`Expected object for ${label}`);
  }
  return value;
}

function assertString(value, label) {
  if (typeof value !== "string") {
    throw new SchemaValidationError(`Expected string for ${label}`);
  }
  return value;
}

function assertNumber(value, label) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new SchemaValidationError(`Expected finite number for ${label}`);
  }
  return value;
}

export function parseSource(raw) {
  const obj = assertObject(raw, "Source");
  return {
    id: assertString(obj.id, "Source.id"),
    source: assertString(obj.source, "Source.source"),
    page: assertNumber(obj.page, "Source.page"),
    text: assertString(obj.text, "Source.text"),
    rerank_score:
      obj.rerank_score === undefined || obj.rerank_score === null
        ? null
        : assertNumber(obj.rerank_score, "Source.rerank_score"),
  };
}

export function parseFinding(raw) {
  const obj = assertObject(raw, "Finding");
  const data = assertObject(obj.data, "Finding.data");
  const sources = obj.sources === undefined ? [] : obj.sources;
  if (!Array.isArray(sources)) {
    throw new SchemaValidationError("Expected array for Finding.sources");
  }
  return {
    summary: assertString(obj.summary, "Finding.summary"),
    data,
    sources: sources.map(parseSource),
  };
}

export function parseTurn(raw) {
  const obj = assertObject(raw, "Turn");
  if (!Array.isArray(obj.tools_called) || !obj.tools_called.every((t) => typeof t === "string")) {
    throw new SchemaValidationError("Expected string[] for Turn.tools_called");
  }

  let requirements = null;
  if (obj.requirements !== undefined && obj.requirements !== null) {
    requirements = assertObject(obj.requirements, "Turn.requirements");
  }

  const rawFindings = obj.findings === undefined ? {} : assertObject(obj.findings, "Turn.findings");
  const findings = {};
  for (const [key, val] of Object.entries(rawFindings)) {
    findings[key] = parseFinding(val);
  }

  return {
    message: assertString(obj.message, "Turn.message"),
    answer: assertString(obj.answer, "Turn.answer"),
    tools_called: obj.tools_called,
    requirements,
    findings,
    seconds: obj.seconds === undefined ? 0 : assertNumber(obj.seconds, "Turn.seconds"),
  };
}

export function parseChatReply(raw) {
  const obj = assertObject(raw, "ChatReply");
  return {
    ...parseTurn(obj),
    thread_id: assertString(obj.thread_id, "ChatReply.thread_id"),
  };
}

export function parseThreadSummary(raw) {
  const obj = assertObject(raw, "ThreadSummary");
  return {
    thread_id: assertString(obj.thread_id, "ThreadSummary.thread_id"),
    title: assertString(obj.title, "ThreadSummary.title"),
    updated_at: assertString(obj.updated_at, "ThreadSummary.updated_at"),
    turns: assertNumber(obj.turns, "ThreadSummary.turns"),
  };
}

export function parseThread(raw) {
  const obj = assertObject(raw, "Thread");
  if (!Array.isArray(obj.history)) {
    throw new SchemaValidationError("Expected array for Thread.history");
  }
  return {
    ...parseThreadSummary(obj),
    history: obj.history.map(parseTurn),
  };
}

export function parseFarmer(raw) {
  const obj = assertObject(raw, "Farmer");
  return {
    id: assertString(obj.id, "Farmer.id"),
    name: assertString(obj.name, "Farmer.name"),
  };
}

/** False when the specialist or its tool failed (backend sends empty data). */
export function isFindingOk(finding) {
  return Boolean(finding?.data && Object.keys(finding.data).length > 0);
}

/** False when the knowledge agent searched the guides and found nothing. */
export function isFindingCovered(finding) {
  return finding?.data?.found !== false;
}

/** Field saved in memory during this turn, if any. */
export function getTurnFieldId(turn) {
  return turn?.requirements?.field_id ?? null;
}

/** Every passage the turn's specialists cited, in order. */
export function getTurnSources(turn) {
  return Object.values(turn?.findings ?? {}).flatMap((finding) => finding.sources ?? []);
}
