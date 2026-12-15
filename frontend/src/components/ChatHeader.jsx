import { Menu } from "lucide-react";
import { getHeaderInfo } from "../contracts/page.js";

/**
 * Top bar showing the conversation title, active field id, and backend status.
 */
export function ChatHeader({ turns, online, onOpenMobileMenu }) {
  const { title, fieldId, onlineLabel } = getHeaderInfo(turns, online);

  return (
    <header className="app-header">
      <div className="header-title-row">
        <button
          type="button"
          className="icon-btn mobile-menu-btn"
          onClick={onOpenMobileMenu}
          aria-label="Open conversations menu"
        >
          <Menu size={18} />
        </button>
        <h1 className="header-title">{title}</h1>
      </div>

      {(fieldId || onlineLabel) && (
        <div className="header-meta">
          {fieldId && (
            <span>
              Field <code>{fieldId}</code>
            </span>
          )}
          {fieldId && onlineLabel && <span aria-hidden="true">·</span>}
          {onlineLabel && (
            <span className={`status-indicator ${online ? "is-online" : "is-offline"}`}>
              <span className="status-dot" aria-hidden="true" />
              {onlineLabel}
            </span>
          )}
        </div>
      )}
    </header>
  );
}
