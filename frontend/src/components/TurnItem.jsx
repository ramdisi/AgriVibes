import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Check, Copy } from "lucide-react";
import { buildTurnView } from "../contracts/messages.js";

function CopyButton({ text, label = "Copy message" }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API may be blocked in insecure contexts.
    }
  };

  return (
    <button
      type="button"
      className="copy-btn"
      onClick={handleCopy}
      aria-label={copied ? "Copied" : label}
      title={copied ? "Copied" : label}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}

function AgentTrace({ trace }) {
  if (!trace) return null;

  return (
    <details className="thought-card">
      <summary className="thought-summary">
        <span className="thought-title">{trace.title}</span>
        <span className="thought-badges">
          <span className="thought-duration">{trace.durationSeconds}s</span>
          {trace.log && (
            <span className={`thought-log ${trace.hasMissing ? "is-warn" : ""}`}>
              {trace.log}
            </span>
          )}
        </span>
      </summary>

      <div className="thought-steps">
        {trace.steps.map((step) =>
          step.content ? (
            <details key={step.id} className="thought-step">
              <summary className="thought-step-summary">
                <span className="thought-step-title">{step.title}</span>
                {step.log && (
                  <span className={`step-status ${step.ok ? "is-ok" : "is-warn"}`}>
                    {step.log}
                  </span>
                )}
              </summary>
              <div className="thought-step-body markdown-body">
                <ReactMarkdown>{step.content}</ReactMarkdown>
              </div>
            </details>
          ) : (
            <div key={step.id} className="thought-step-plain">
              <span>{step.title}</span>
            </div>
          )
        )}
      </div>
    </details>
  );
}

function SourceList({ sources }) {
  if (!sources) return null;

  return (
    <details className="thought-card sources-card">
      <summary className="thought-summary">
        <span className="thought-title">{sources.title}</span>
      </summary>

      <ol className="sources-list">
        {sources.items.map((item) => (
          <li key={`${item.number}-${item.id}`} className="source-item">
            <div className="source-meta">
              <strong>{item.source}</strong>, page {item.page}
              {item.rerankScore !== null && ` · relevance ${item.rerankScore}`}
            </div>
            <blockquote className="source-quote">{item.quote}</blockquote>
          </li>
        ))}
      </ol>
    </details>
  );
}

/**
 * Renders one completed conversation turn: question, trace, answer, and sources.
 */
export function TurnItem({ turn, index }) {
  const view = buildTurnView(turn, index);

  return (
    <div className="turn-group">
      <div className="message-row is-user">
        <div className="message-user-bubble">{view.question}</div>
        <CopyButton text={view.question} label="Copy question" />
      </div>

      <div className="message-row is-assistant">
        <img
          src="/agrivibe.svg"
          alt="AgriVibe"
          className="assistant-avatar"
          width={28}
          height={28}
        />
        <div className="assistant-stack">
          <AgentTrace trace={view.trace} />

          <div className="assistant-answer markdown-body">
            <ReactMarkdown>{view.answerMarkdown}</ReactMarkdown>
            <div className="message-actions">
              <CopyButton text={view.answerMarkdown} label="Copy answer" />
            </div>
          </div>

          <SourceList sources={view.sources} />
        </div>
      </div>
    </div>
  );
}

/**
 * Renders the in-flight question with a spinning pending thought card.
 */
export function PendingTurn({ question }) {
  return (
    <div className="turn-group">
      <div className="message-row is-user">
        <div className="message-user-bubble">{question}</div>
      </div>

      <div className="message-row is-assistant">
        <img
          src="/agrivibe.svg"
          alt="AgriVibe"
          className="assistant-avatar"
          width={28}
          height={28}
        />
        <div className="assistant-stack">
          <div className="thought-card is-pending" role="status" aria-live="polite">
            <div className="pending-header">
              <span className="spinner" aria-hidden="true" />
              <span className="thought-title">Asking the agents</span>
            </div>
            <p className="pending-subtitle">
              The orchestrator is choosing which specialists to ask.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Renders a failed turn cleanly inside the chat timeline.
 */
export function FailedTurn({ question, error }) {
  return (
    <div className="turn-group">
      <div className="message-row is-user">
        <div className="message-user-bubble">{question}</div>
      </div>

      <div className="message-row is-assistant">
        <img
          src="/agrivibe.svg"
          alt="AgriVibe"
          className="assistant-avatar"
          width={28}
          height={28}
        />
        <div className="assistant-stack">
          <div className="failed-answer" role="alert">
            <strong>No answer this time.</strong> {error}
          </div>
        </div>
      </div>
    </div>
  );
}
