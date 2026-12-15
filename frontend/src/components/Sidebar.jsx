import { Plus, Trash2, X } from "lucide-react";

/**
 * Sidebar content: New chat button, conversation list, Delete button, and farmer badge.
 */
export function SidebarContent({
  threads,
  activeThreadId,
  farmer,
  disabled,
  onNewChat,
  onSelectThread,
  onDeleteThread,
  onCloseMobile,
}) {
  return (
    <div className="sidebar-inner">
      <div className="sidebar-top">
        <div className="sidebar-brand-row">
          <h2 className="sidebar-title">AgriVibe</h2>
          {onCloseMobile && (
            <button
              type="button"
              className="icon-btn mobile-only"
              onClick={onCloseMobile}
              aria-label="Close sidebar"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm sidebar-new-btn"
          onClick={() => {
            onNewChat();
            onCloseMobile?.();
          }}
          disabled={disabled}
        >
          <Plus size={15} />
          <span>New chat</span>
        </button>
      </div>

      <div className="sidebar-threads-section">
        <div className="sidebar-section-label" id="conversations-heading">
          Conversations
        </div>
        {threads.length === 0 ? (
          <p className="sidebar-empty">No saved conversations yet.</p>
        ) : (
          <ul
            className="thread-list"
            role="listbox"
            aria-labelledby="conversations-heading"
          >
            {threads.map((thread) => {
              const isSelected = thread.thread_id === activeThreadId;
              return (
                <li key={thread.thread_id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`thread-item ${isSelected ? "is-selected" : ""}`}
                    onClick={() => {
                      onSelectThread(thread.thread_id);
                      onCloseMobile?.();
                    }}
                    disabled={disabled}
                    title={thread.title}
                  >
                    <span className="thread-item-title">{thread.title}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="sidebar-actions">
        <button
          type="button"
          className="btn btn-danger btn-sm sidebar-delete-btn"
          onClick={onDeleteThread}
          disabled={!activeThreadId || disabled}
        >
          <Trash2 size={14} />
          <span>Delete conversation</span>
        </button>
      </div>

      <div className="sidebar-farmer">
        <div className="farmer-name">{farmer.name}</div>
        <code className="farmer-id">{farmer.id}</code>
      </div>
    </div>
  );
}
