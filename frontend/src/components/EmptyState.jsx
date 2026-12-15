import { getGreeting } from "../contracts/page.js";
import { SUGGESTIONS } from "../settings.js";

/**
 * Empty chat greeting and clickable starter prompts.
 */
export function EmptyState({ farmerName, disabled, onSelectSuggestion }) {
  const { heading, body } = getGreeting(farmerName);

  return (
    <div className="empty-state">
      <div className="greeting">
        <h2>{heading}</h2>
        <p>{body}</p>
      </div>

      <div className="suggestions-grid" aria-label="Example questions">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            className="suggestion-card"
            onClick={() => onSelectSuggestion(suggestion)}
            disabled={disabled}
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}
