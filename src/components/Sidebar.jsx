import React, { useState, useEffect, useRef } from "react";
import { useLang } from "../i18n.jsx";

function initials(name) {
  return (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export default function Sidebar({
  chats,
  activeChatId,
  onSelect,
  onImportTelegram,
  onImportWhatsapp,
  onDeleteChat,
  theme,
  onToggleTheme,
  lang,
  onToggleLang,
  onOpenInstructions,
  query,
  onQueryChange,
  loading,
}) {
  const { t } = useLang();
  const [menu, setMenu] = useState(null); // { x, y, chatId } | null
  const menuRef = useRef(null);

  const onChatContext = (e, chatId) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, chatId });
  };

  useEffect(() => {
    if (!menu) return;
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(null);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("blur", close);
    };
  }, [menu]);

  return (
    <div className="sidebar">
      <div className="sidebar-header">
        <div className="sidebar-title-row">
          <h1 className="sidebar-title">ChatViewer</h1>
          <div className="header-actions">
            <button
              className="icon-btn lang-btn"
              onClick={onToggleLang}
              title={t("app.langTitle")}
              aria-label={t("app.langAria")}
            >
              {lang === "ru" ? "RU" : "EN"}
            </button>
            <button
              className="icon-btn"
              onClick={onOpenInstructions}
              title={t("app.help")}
              aria-label={t("app.helpAria")}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </button>
            <button
              className={"theme-toggle-round " + theme}
              onClick={onToggleTheme}
              title={theme === "dark" ? t("app.themeLight") : t("app.themeDark")}
              aria-label={t("app.themeAria")}
            >
              {theme === "dark" ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="5" />
                  <line x1="12" y1="1" x2="12" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="23" />
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                  <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                  <line x1="1" y1="12" x2="3" y2="12" />
                  <line x1="21" y1="12" x2="23" y2="12" />
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                  <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                </svg>
              )}
            </button>
          </div>
        </div>

        <div className="import-row">
          <button className="import-btn" onClick={onImportTelegram} disabled={loading}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>{t("import.telegram")}</span>
          </button>
          <button className="import-btn" onClick={onImportWhatsapp} disabled={loading}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>{t("import.whatsapp")}</span>
          </button>
        </div>
        {loading && <div className="import-progress">{t("import.progress")}</div>}
      </div>

      <input
        className="search-box"
        placeholder={t("search.chats")}
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
      />

      <div className="chat-list">
        {chats.length === 0 && (
          <div className="chat-list-empty">
            {t("chats.empty")}
          </div>
        )}
        {chats.map((c) => (
          <div
            key={c.id}
            className={"chat-item" + (c.id === activeChatId ? " active" : "")}
            onClick={() => onSelect(c.id)}
            onContextMenu={(e) => onChatContext(e, c.id)}
          >
            <div className="avatar">
              {initials(c.name)}
              <span className={"source-badge " + (c.source_type || "tg")}>
                {c.source_type === "wa" ? "W" : "T"}
              </span>
            </div>
            <div className="chat-item-body">
              <div className="chat-item-name">{c.name}</div>
              <div className="chat-item-preview">{c.last_preview || "—"}</div>
            </div>
            {c.message_count != null && (
              <div className="chat-item-count">{c.message_count}</div>
            )}
          </div>
        ))}
      </div>

      <div className="sidebar-footer">
        <a
          href="https://ghostcorp.online"
          target="_blank"
          rel="noreferrer noopener"
          className="ghostcorp-link"
          title="ghostcorp.online"
        >
          GhostCorp
        </a>
      </div>

      {menu && (
        <div
          ref={menuRef}
          className="ctx-menu"
          style={{ left: menu.x, top: menu.y }}
        >
          <button
            className="ctx-item danger"
            onClick={() => {
              onDeleteChat(menu.chatId);
              setMenu(null);
            }}
          >
            {t("ctx.deleteChat")}
          </button>
        </div>
      )}
    </div>
  );
}
