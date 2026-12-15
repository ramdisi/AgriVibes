import { useCallback, useEffect, useRef, useState } from "react";
import {
  BackendUnavailable,
  ConversationNotFound,
  agrivibe as defaultClient,
} from "../api/client.js";
import { getTurnFieldId } from "../api/models.js";
import { FARMER_ID, FARMER_NAME } from "../settings.js";

function readThreadIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get("thread") || null;
}

function writeThreadIdToUrl(threadId, mode = "pushState") {
  const url = new URL(window.location.href);
  const current = url.searchParams.get("thread") || null;
  if (current === (threadId || null)) {
    return;
  }
  if (threadId) {
    url.searchParams.set("thread", threadId);
  } else {
    url.searchParams.delete("thread");
  }
  window.history[mode](null, "", url);
}

function logTurn(farmerId, fields) {
  console.info(
    JSON.stringify({
      event: "chat_turn",
      farmer_id: farmerId,
      ...fields,
    })
  );
}

/**
 * Coordinates AgriVibe conversation state, backend HTTP calls, and URL sync.
 */
export function useAgriVibe(client = defaultClient) {
  const [threadId, setThreadId] = useState(() => readThreadIdFromUrl());
  const [turns, setTurns] = useState([]);
  const [threads, setThreads] = useState([]);
  const [online, setOnline] = useState(null);
  const [farmer, setFarmer] = useState({ id: FARMER_ID, name: FARMER_NAME });
  const [pendingQuestion, setPendingQuestion] = useState(null);
  const [failedTurn, setFailedTurn] = useState(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [toast, setToast] = useState(null);

  const pageOpenedRef = useRef(false);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, tone = "info") => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ message, tone });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3500);
  }, []);

  const refreshThreads = useCallback(async () => {
    try {
      const list = await client.listThreads();
      setThreads(list);
    } catch {
      // Keep existing sidebar list if refresh fails transiently.
    }
  }, [client]);

  const loadInitialState = useCallback(
    async (requestedThreadId = readThreadIdFromUrl()) => {
      const isHealthy = await client.isUp();
      setOnline(isHealthy);

      if (!isHealthy) {
        // Keep the URL's thread id so a reload once the backend is back reopens it.
        setThreadId(requestedThreadId);
        setTurns([]);
        pageOpenedRef.current = true;
        return;
      }

      const [meResult, threadsResult] = await Promise.allSettled([
        client.getMe(),
        client.listThreads(),
      ]);

      if (meResult.status === "fulfilled") {
        setFarmer(meResult.value);
      }
      if (threadsResult.status === "fulfilled") {
        setThreads(threadsResult.value);
      }

      if (requestedThreadId) {
        setLoadingThread(true);
        try {
          const loaded = await client.getThread(requestedThreadId);
          setThreadId(loaded.thread_id);
          setTurns(loaded.history);
          setFailedTurn(null);
          writeThreadIdToUrl(loaded.thread_id, "replaceState");
          pageOpenedRef.current = true;
          return;
        } catch (error) {
          if (!(error instanceof BackendUnavailable)) {
            throw error;
          }
          // Deleted or missing thread: drop from URL and start fresh.
        } finally {
          setLoadingThread(false);
        }
      }

      setThreadId(null);
      setTurns([]);
      setFailedTurn(null);
      writeThreadIdToUrl(null, "replaceState");
      pageOpenedRef.current = true;
    },
    [client]
  );

  // Sync URL on subsequent thread changes (after initial load settles).
  useEffect(() => {
    if (!pageOpenedRef.current || online === false) {
      return;
    }
    writeThreadIdToUrl(threadId, "pushState");
  }, [threadId, online]);

  // Initial mount + browser Back/Forward navigation.
  useEffect(() => {
    loadInitialState();

    const handlePopState = async () => {
      const urlThreadId = readThreadIdFromUrl();
      setFailedTurn(null);
      setPendingQuestion(null);

      if (!urlThreadId) {
        setThreadId(null);
        setTurns([]);
        return;
      }

      setLoadingThread(true);
      try {
        const loaded = await client.getThread(urlThreadId);
        setThreadId(loaded.thread_id);
        setTurns(loaded.history);
        setOnline(true);
      } catch (error) {
        if (error instanceof BackendUnavailable) {
          showToast(error.message, "warning");
          setThreadId(null);
          setTurns([]);
        }
      } finally {
        setLoadingThread(false);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, [client, loadInitialState, showToast]);

  const startNewChat = useCallback(() => {
    if (pendingQuestion) return;
    setThreadId(null);
    setTurns([]);
    setFailedTurn(null);
    refreshThreads();
  }, [pendingQuestion, refreshThreads]);

  const openThread = useCallback(
    async (selectedId) => {
      if (!selectedId || pendingQuestion || selectedId === threadId) {
        return;
      }
      setLoadingThread(true);
      setFailedTurn(null);
      try {
        const loaded = await client.getThread(selectedId);
        setThreadId(loaded.thread_id);
        setTurns(loaded.history);
        setOnline(true);
      } catch (error) {
        if (error instanceof BackendUnavailable) {
          showToast(error.message, "warning");
          setThreadId(null);
          setTurns([]);
          refreshThreads();
        }
      } finally {
        setLoadingThread(false);
      }
    },
    [client, pendingQuestion, refreshThreads, showToast, threadId]
  );

  const deleteCurrentThread = useCallback(async () => {
    if (!threadId || pendingQuestion) return;
    const confirmed = window.confirm(
      "Delete this conversation and its evidence?"
    );
    if (!confirmed) return;

    try {
      await client.deleteThread(threadId);
    } catch (error) {
      if (!(error instanceof ConversationNotFound)) {
        if (error instanceof BackendUnavailable) {
          showToast(error.message, "warning");
          return;
        }
        throw error;
      }
    }

    showToast("Conversation deleted.", "info");
    setThreadId(null);
    setTurns([]);
    setFailedTurn(null);
    await refreshThreads();
  }, [client, pendingQuestion, refreshThreads, showToast, threadId]);

  const sendQuestion = useCallback(
    async (rawText) => {
      if (pendingQuestion) return false;

      const question = rawText.trim();
      if (!question) {
        showToast("Type a question first.", "warning");
        return false;
      }

      setFailedTurn(null);
      setPendingQuestion(question);

      try {
        const reply = await client.chat(question, threadId);
        const specialists = {};
        for (const [name, finding] of Object.entries(reply.findings ?? {})) {
          specialists[name] =
            finding?.data && Object.keys(finding.data).length > 0
              ? "ok"
              : "no_data";
        }
        logTurn(farmer.id, {
          thread_id: reply.thread_id,
          status: "ok",
          seconds: reply.seconds,
          field_id: getTurnFieldId(reply),
          tools_called: reply.tools_called,
          specialists,
        });

        setTurns((prev) => [...prev, reply]);
        setThreadId(reply.thread_id);
        setOnline(true);
        await refreshThreads();
        return true;
      } catch (error) {
        if (error instanceof ConversationNotFound) {
          logTurn(farmer.id, { thread_id: threadId, status: "not_found" });
          setThreadId(null);
          setTurns([]);
          setFailedTurn({ question, error: error.message });
          await refreshThreads();
          return false;
        }
        if (error instanceof BackendUnavailable) {
          logTurn(farmer.id, {
            thread_id: threadId,
            status: "error",
            error: error.cause?.message ?? error.message,
          });
          setFailedTurn({ question, error: error.message });
          return false;
        }
        throw error;
      } finally {
        setPendingQuestion(null);
      }
    },
    [client, farmer.id, pendingQuestion, refreshThreads, showToast, threadId]
  );

  return {
    threadId,
    turns,
    threads,
    online,
    farmer,
    pendingQuestion,
    failedTurn,
    loadingThread,
    toast,
    dismissToast: () => setToast(null),
    reload: () => loadInitialState(readThreadIdFromUrl()),
    startNewChat,
    openThread,
    deleteCurrentThread,
    sendQuestion,
  };
}
