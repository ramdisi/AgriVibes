import { useEffect, useRef } from "react";
import { AlertTriangle, RefreshCw, X } from "lucide-react";
import { ChatHeader } from "./components/ChatHeader.jsx";
import { Composer } from "./components/Composer.jsx";
import { EmptyState } from "./components/EmptyState.jsx";
import { SidebarContent } from "./components/Sidebar.jsx";
import { FailedTurn, PendingTurn, TurnItem } from "./components/TurnItem.jsx";
import { getOfflineAlert } from "./contracts/page.js";
import { useAgriVibe } from "./hooks/useAgriVibe.js";
import { API } from "./settings.js";

/**
 * Root AgriVibe React UI: responsive sidebar, chat timeline, and composer.
 *
 * Accepts an optional `client` prop for testing without real HTTP calls.
 */
export function App({ client }) {
  const {
    threadId,
    turns,
    threads,
    online,
    farmer,
    pendingQuestion,
    failedTurn,
    loadingThread,
    toast,
    dismissToast,
    reload,
    startNewChat,
    openThread,
    deleteCurrentThread,
    sendQuestion,
  } = useAgriVibe(client);

  const chatScrollRef = useRef(null);
  const mobileDrawerRef = useRef(null);

  const isEmpty = turns.length === 0 && !pendingQuestion && !failedTurn;
  const isBusy = Boolean(pendingQuestion) || loadingThread;

  // Keep latest message/pending indicator in view.
  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [turns.length, pendingQuestion, failedTurn]);

  const openMobileDrawer = () => {
    const dialog = mobileDrawerRef.current;
    if (dialog && typeof dialog.showModal === "function" && !dialog.open) {
      dialog.showModal();
    }
  };

  const closeMobileDrawer = () => {
    const dialog = mobileDrawerRef.current;
    if (dialog && dialog.open) {
      dialog.close();
    }
  };

  return (
    <div className="app-shell">
      <aside className="app-sidebar" aria-label="Conversations">
        <SidebarContent
          threads={threads}
          activeThreadId={threadId}
          farmer={farmer}
          disabled={isBusy}
          onNewChat={startNewChat}
          onSelectThread={openThread}
          onDeleteThread={deleteCurrentThread}
        />
      </aside>

      <dialog
        ref={mobileDrawerRef}
        className="mobile-drawer"
        aria-label="Conversations drawer"
        onClick={(event) => {
          if (event.target === mobileDrawerRef.current) {
            closeMobileDrawer();
          }
        }}
      >
        <div className="mobile-drawer-panel">
          <SidebarContent
            threads={threads}
            activeThreadId={threadId}
            farmer={farmer}
            disabled={isBusy}
            onNewChat={startNewChat}
            onSelectThread={openThread}
            onDeleteThread={deleteCurrentThread}
            onCloseMobile={closeMobileDrawer}
          />
        </div>
      </dialog>

      <main className="app-main">
        <ChatHeader
          turns={turns}
          online={online}
          onOpenMobileMenu={openMobileDrawer}
        />

        {online === false && (
          <div className="app-alert" role="alert">
            <AlertTriangle size={16} className="alert-icon" />
            <span className="alert-text">{getOfflineAlert(API)}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm alert-retry"
              onClick={reload}
            >
              <RefreshCw size={13} />
              <span>Retry</span>
            </button>
          </div>
        )}

        <div className="app-chat" ref={chatScrollRef}>
          {loadingThread ? (
            <div className="loading-state" role="status">
              <span className="spinner" aria-hidden="true" />
              <span>Loading conversation…</span>
            </div>
          ) : isEmpty ? (
            <EmptyState
              farmerName={farmer.name}
              disabled={isBusy}
              onSelectSuggestion={sendQuestion}
            />
          ) : (
            <div className="chat-timeline">
              {turns.map((turn, index) => (
                <TurnItem
                  key={`${threadId ?? "new"}-${index}`}
                  turn={turn}
                  index={index}
                />
              ))}
              {failedTurn && (
                <FailedTurn
                  question={failedTurn.question}
                  error={failedTurn.error}
                />
              )}
              {pendingQuestion && <PendingTurn question={pendingQuestion} />}
            </div>
          )}
        </div>

        <div className="composer-region">
          <Composer disabled={isBusy} onSubmit={sendQuestion} />
        </div>
      </main>

      {toast && (
        <div
          className={`app-toast is-${toast.tone}`}
          role="status"
          aria-live="polite"
        >
          <span>{toast.message}</span>
          <button
            type="button"
            className="toast-close"
            onClick={dismissToast}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
