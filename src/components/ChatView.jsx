import React, { useEffect, useRef, useState, useCallback } from "react";
import { invoke } from "@tauri-apps/api/tauri";
import { convertFileSrc } from "@tauri-apps/api/tauri";
import MessageBubble from "./MessageBubble.jsx";
import { useLang } from "../i18n.jsx";

const PAGE_SIZE = 60;

function formatDateLabel(unixSeconds, t, locale) {
  const now = new Date();
  const d = new Date(unixSeconds * 1000);
  const startOfDay = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const today = startOfDay(now);
  const yesterday = today - 86400000;
  const msgDay = startOfDay(d);
  if (msgDay === today) return t("date.today");
  if (msgDay === yesterday) return t("date.yesterday");

  // Intl gives the right month form per language — including the Russian
  // genitive ("22 августа") that a plain month-name list gets wrong.
  const sameYear = d.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(d);
}

function dayKey(unixSeconds) {
  const d = new Date(unixSeconds * 1000);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export default function ChatView({ chatId, chat, onChatUpdated }) {
  const { t, locale } = useLang();
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(true);
  const [lightbox, setLightbox] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [showIdForm, setShowIdForm] = useState(false);
  const [idInput, setIdInput] = useState("");
  const scrollRef = useRef(null);
  const loadingRef = useRef(false);
  const searchDebounce = useRef(null);

  const loadPage = useCallback(
    async (beforeId) => {
      if (!chatId || loadingRef.current) return;
      loadingRef.current = true;
      try {
        const page = await invoke("list_messages", {
          chatId,
          beforeId: beforeId ?? null,
          limit: PAGE_SIZE,
        });
        setHasMore(page.length === PAGE_SIZE);
        // The backend returns newest-first; flip a copy, never `page` itself.
        // A state updater must stay pure — reversing in place runs twice under
        // StrictMode and lands the timeline back-to-front.
        const ordered = [...page].reverse();
        setMessages((prev) => (beforeId ? [...ordered, ...prev] : ordered));
      } catch (e) {
        console.error("list_messages failed", e);
      } finally {
        loadingRef.current = false;
      }
    },
    [chatId]
  );

  useEffect(() => {
    setSearchQuery("");
    setSearchResults(null);
  }, [chatId]);

  const handleSearchChange = (val) => {
    setSearchQuery(val);
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
    if (!val.trim()) {
      setSearchResults(null);
      return;
    }
    searchDebounce.current = setTimeout(async () => {
      try {
        const res = await invoke("search_messages", { query: val.trim(), chatId });
        setSearchResults(res);
      } catch (e) {
        console.error("search_messages failed", e);
      }
    }, 250);
  };

  useEffect(() => {
    setMessages([]);
    setHasMore(true);
    if (chatId) {
      loadPage(null).then(() => {
        requestAnimationFrame(() => {
          if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el || !hasMore) return;
    if (el.scrollTop < 120) {
      const prevHeight = el.scrollHeight;
      const oldestId = messages[0]?.id;
      loadPage(oldestId).then(() => {
        requestAnimationFrame(() => {
          if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight - prevHeight;
          }
        });
      });
    }
  };

  const handleDelete = async (msgId) => {
    try {
      await invoke("delete_message", { messageId: msgId });
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      setSearchResults((prev) => (prev ? prev.filter((m) => m.id !== msgId) : prev));
    } catch (e) {
      console.error("delete_message failed", e);
    }
  };

  const openMedia = (type, relPath) => {
    setLightbox({ type, src: convertFileSrc(relPath) });
  };

  const submitMyId = async () => {
    if (!idInput.trim()) return;
    try {
      await invoke("set_my_user_id", { chatId, myUserId: idInput.trim() });
      // Reload messages to reflect updated direction
      await loadPage(null).then(() => {
        requestAnimationFrame(() => {
          if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        });
      });
      setShowIdForm(false);
      setIdInput("");
      if (onChatUpdated) onChatUpdated();
    } catch (e) {
      console.error("set_my_user_id failed", e);
      alert(t("error.saveId") + e);
    }
  };

  if (!chatId) {
    return (
      <div className="chat-view">
        <div className="empty-state">
          <div className="empty-state-inner">
            <div className="empty-state-icon">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <div className="empty-state-title">{t("empty.title")}</div>
            <div className="empty-state-sub">{t("empty.sub")}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="chat-view">
      <div className="chat-header">
        <div className="chat-header-name">
          <span>{chat?.name}</span>
          {chat?.source_type && (
            <span className={"src-tag " + chat.source_type}>
              {chat.source_type === "wa" ? "WhatsApp" : "Telegram"}
            </span>
          )}
          {chat?.is_group && <span className="src-tag group">{t("chat.group")}</span>}
          {chat?.is_group && (
            <button
              className="id-btn"
              onClick={() => setShowIdForm((v) => !v)}
              title={t("chat.setMyIdHint")}
            >
              {chat?.my_user_id
                ? t("chat.myId", { id: chat.my_user_id })
                : t("chat.setMyId")}
            </button>
          )}
        </div>
        <div className="chat-header-right">
          <span className="chat-header-sub">
            {chat?.message_count != null ? t("chat.messages", { n: chat.message_count }) : ""}
          </span>
          <input
            className="chat-search"
            placeholder={t("search.messages")}
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
        </div>
      </div>

      {showIdForm && (
        <div className="id-form">
          <div className="id-form-text">
            {t("idForm.line1")}<br/>
            {t("idForm.line2a")} <b>{t("idForm.line2b")}</b> {t("idForm.line2c")}{" "}
            <code>from_id</code> {t("idForm.line2d")} <code>user123456789</code>
            {t("idForm.line2e")}
          </div>
          <div className="id-form-row">
            <input
              className="id-form-input"
              placeholder="user123456789"
              value={idInput}
              onChange={(e) => setIdInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitMyId()}
              autoFocus
            />
            <button className="id-form-ok" onClick={submitMyId}>{t("idForm.save")}</button>
            <button className="id-form-cancel" onClick={() => setShowIdForm(false)}>
              {t("idForm.cancel")}
            </button>
          </div>
        </div>
      )}

      <div className="messages" ref={scrollRef} onScroll={searchResults ? undefined : onScroll}>
        {searchResults ? (
          <>
            <div className="search-results-label">
              {searchResults.length
                ? t("search.found", { n: searchResults.length })
                : t("search.none")}
            </div>
            {searchResults.map((m) => (
              <MessageBubble
                key={m.id}
                message={m}
                onDelete={() => handleDelete(m.id)}
                onOpenMedia={openMedia}
                showSender={true}
                grouped={false}
              />
            ))}
          </>
        ) : (
          messages.map((m, i) => {
            const prev = messages[i - 1];
            const dKey = dayKey(m.date);
            const showDivider = !prev || dayKey(prev.date) !== dKey;
            // Group: same author + same direction + within 5 minutes
            const sameAuthorAsPrev =
              prev &&
              prev.direction === m.direction &&
              (prev.sender_name || "") === (m.sender_name || "") &&
              (m.date - prev.date) < 300 &&
              !m.forwarded_from;
            // Show sender name for incoming messages (especially in groups)
            // at the start of a group run.
            const showSender = !sameAuthorAsPrev && m.direction === "in";
            const grouped = !!sameAuthorAsPrev;
            return (
              <React.Fragment key={m.id}>
                {showDivider && (
                  <div className="date-divider">{formatDateLabel(m.date, t, locale)}</div>
                )}
                <MessageBubble
                  message={m}
                  onDelete={() => handleDelete(m.id)}
                  onOpenMedia={openMedia}
                  showSender={showSender}
                  grouped={grouped}
                />
              </React.Fragment>
            );
          })
        )}
      </div>
      {lightbox && (
        <div className="lightbox" onClick={() => setLightbox(null)}>
          {lightbox.type === "video" ? (
            <video src={lightbox.src} controls autoPlay />
          ) : (
            <img src={lightbox.src} alt="" />
          )}
        </div>
      )}
    </div>
  );
}
