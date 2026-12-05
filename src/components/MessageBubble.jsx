import React, { useState, useEffect, useRef } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/tauri";
import lottie from "lottie-web";
import { useLang } from "../i18n.jsx";

function formatTime(unixSeconds) {
  const d = new Date(unixSeconds * 1000);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function Sticker({ media_path }) {
  const { t } = useLang();
  const isAnimated = /\.tgs$/i.test(media_path || "");
  const containerRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isAnimated || !containerRef.current) return;
    let anim;
    let cancelled = false;
    (async () => {
      try {
        const json = await invoke("read_tgs", { path: media_path });
        if (cancelled || !containerRef.current) return;
        anim = lottie.loadAnimation({
          container: containerRef.current,
          renderer: "svg",
          loop: true,
          autoplay: true,
          animationData: JSON.parse(json),
        });
      } catch (e) {
        console.error("tgs load failed", e);
        setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      if (anim) anim.destroy();
    };
  }, [isAnimated, media_path]);

  if (isAnimated) {
    if (failed) {
      return (
        <div className="sticker-placeholder">
          <span className="sticker-placeholder-icon">✦</span>
          <span className="sticker-placeholder-label">{t("bubble.stickerFailed")}</span>
        </div>
      );
    }
    return <div className="bubble-media sticker-animated" ref={containerRef} />;
  }

  return (
    <div className="bubble-media sticker">
      <img src={convertFileSrc(media_path)} alt="sticker" loading="lazy" />
    </div>
  );
}

export default function MessageBubble({
  message,
  onDelete,
  onOpenMedia,
  showSender,
  grouped,
  highlightQuery,
}) {
  const { t } = useLang();
  const { direction, text, media_type, media_path, date, sender_name, forwarded_from } = message;
  const [menu, setMenu] = useState(null);
  const menuRef = useRef(null);

  const onContextMenu = (e) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY });
  };

  useEffect(() => {
    if (!menu) return;
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(null);
    };
    const esc = (e) => e.key === "Escape" && setMenu(null);
    window.addEventListener("mousedown", close);
    window.addEventListener("blur", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("blur", close);
      window.removeEventListener("keydown", esc);
    };
  }, [menu]);

  const renderMedia = () => {
    if (!media_type || !media_path) return null;
    const src = convertFileSrc(media_path);
    switch (media_type) {
      case "photo":
        return (
          <div className="bubble-media">
            <img src={src} alt="" loading="lazy" onClick={() => onOpenMedia("photo", media_path)} />
          </div>
        );
      case "video":
      case "video_note":
        return (
          <div className="bubble-media">
            <video src={src} controls preload="metadata" />
          </div>
        );
      case "voice":
        return (
          <div className="bubble-media voice">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="23" />
              <line x1="8" y1="23" x2="16" y2="23" />
            </svg>
            <audio src={src} controls preload="metadata" />
          </div>
        );
      case "sticker":
        return <Sticker media_path={media_path} />;
      default: {
        const name = media_path.split(/[\\/]/).pop();
        return (
          <a
            className="bubble-media file"
            href={src}
            target="_blank"
            rel="noreferrer noopener"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
            <span>{name}</span>
          </a>
        );
      }
    }
  };

  return (
    <div
      className={"bubble-row " + direction + (grouped ? " grouped" : "")}
      onContextMenu={onContextMenu}
    >
      <div className="bubble">
        {showSender && direction === "in" && sender_name && (
          <div className="bubble-sender">{sender_name}</div>
        )}
        {forwarded_from !== undefined && forwarded_from !== null && (
          <div className="bubble-forwarded">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 14 4 9 9 4" />
              <path d="M20 20v-7a4 4 0 0 0-4-4H4" />
            </svg>
            {forwarded_from ? (
              <span>{t("bubble.forwardedFrom")} <b>{forwarded_from}</b></span>
            ) : (
              <span>{t("bubble.forwarded")}</span>
            )}
          </div>
        )}
        {renderMedia()}
        {text && <div className="bubble-text">{highlightQuery ? text.split(new RegExp("(" + highlightQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "giu")).map((part,i)=>i%2 ? <mark key={i}>{part}</mark> : part) : text}</div>}
        <div className="bubble-meta">{formatTime(date)}</div>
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
              onDelete();
              setMenu(null);
            }}
          >
            {t("ctx.deleteMessage")}
          </button>
        </div>
      )}
    </div>
  );
}
