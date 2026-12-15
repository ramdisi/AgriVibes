import { useRef, useState } from "react";
import { ArrowUp } from "lucide-react";

const MAX_LENGTH = 2000;

/**
 * Auto-growing chat message composer matching the backend's 2000-character limit.
 */
export function Composer({ disabled, onSubmit }) {
  const [text, setText] = useState("");
  const textareaRef = useRef(null);

  const resize = (el) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  };

  const handleSubmit = async (event) => {
    event?.preventDefault();
    if (disabled) return;
    const ok = await onSubmit(text);
    if (ok) {
      setText("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
    }
  };

  const nearLimit = text.length > 1800;

  return (
    <form className="app-composer" onSubmit={handleSubmit}>
      <textarea
        ref={textareaRef}
        rows={1}
        value={text}
        maxLength={MAX_LENGTH}
        disabled={disabled}
        placeholder="Ask about your paddy field…"
        aria-label="Ask about your paddy field"
        onChange={(event) => {
          setText(event.target.value);
          resize(event.target);
        }}
        onKeyDown={handleKeyDown}
      />
      <div className="composer-controls">
        {nearLimit && (
          <span className="char-counter">
            {text.length}/{MAX_LENGTH}
          </span>
        )}
        <button
          type="submit"
          className="send-btn"
          disabled={disabled}
          aria-label="Send message"
        >
          <ArrowUp size={16} />
        </button>
      </div>
    </form>
  );
}
