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
  const [mediaOpen, setMediaOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(true);
  const [hasNewer, setHasNewer] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [calendar, setCalendar] = useState(false);
  const [jumpDate, setJumpDate] = useState("");
  const [lightbox, setLightbox] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [activeResult, setActiveResult] = useState(-1);
  const [jumping, setJumping] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [highlightId, setHighlightId] = useState(null);
  const searchVersion = useRef(0);
  const jumpVersion = useRef(0);
  const chatRef = useRef(chatId);
  chatRef.current = chatId;
  const [showIdForm, setShowIdForm] = useState(false);
  const [idInput, setIdInput] = useState("");
  const [participants, setParticipants] = useState([]);
  const [chatName, setChatName] = useState("");
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const ru = locale.startsWith("ru");
  const tr = (r,e) => ru ? r : e;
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
    searchVersion.current++;
    jumpVersion.current++;
    clearTimeout(searchDebounce.current);
    setMediaOpen(false);
    setShowIdForm(false); setSettingsBusy(false); setSettingsError("");
    setFromDate(""); setToDate(""); setJumpDate(""); setCalendar(false); setHasNewer(false);
    setSearchQuery("");
    setSearchResults(null);
    setActiveResult(-1);
    setHighlightId(null);
    setJumping(false);
    setSearchError("");
    return () => { clearTimeout(searchDebounce.current); searchVersion.current++; jumpVersion.current++; };
  }, [chatId]);

  const jumpTo = async (result, index) => {
    if (!result) return;
    const version = ++jumpVersion.current;
    const valid = () => version === jumpVersion.current && chatRef.current === chatId;
    setActiveResult(index);
    setJumping(true);
    setSearchError("");
    try {
      const [older, newer] = await Promise.all([
        invoke("archive_page", {chatId, anchor:result.id, newer:false}),
        invoke("archive_page", {chatId, anchor:result.id, newer:true})
      ]);
      if (!valid()) return;
      setMessages([...older.reverse(), ...newer]);
      setHasMore(older.length === PAGE_SIZE);
      setHasNewer(newer.length === PAGE_SIZE);
      setHighlightId(result.id);
    } catch (e) {
      if (valid()) setSearchError(String(e));
    } finally {
      if (valid()) setJumping(false);
    }
  };

  useEffect(() => {
    if (highlightId == null || jumping) return;
    const frame = requestAnimationFrame(() => {
      const node = document.getElementById(`archive-message-${highlightId}`);
      node?.scrollIntoView({ block: "center", behavior: "auto" });
    });
    return () => cancelAnimationFrame(frame);
  }, [highlightId, jumping]);

  const dayStart = (value, next = false) => {
    if (!value) return null;
    const [y,m,d] = value.split("-").map(Number);
    return new Date(y,m-1,d+(next?1:0)).getTime()/1000;
  };
  const handleSearchChange = (val, from = fromDate, to = toDate) => {
    setSearchQuery(val);
    const version = ++searchVersion.current;
    jumpVersion.current++;
    setJumping(false);
    setHighlightId(null);
    setActiveResult(-1);
    setSearchResults(null);
    setSearchError("");
    clearTimeout(searchDebounce.current);
    if (!val.trim() && !from && !to) return;
    if (from && to && from > to) { setSearchError("Invalid date range"); return; }
    searchDebounce.current = setTimeout(async () => {
      try {
        const ids = await invoke("archive_find", { query: val.trim(), chatId, start:dayStart(from), end:dayStart(to,true) });
        const res = ids.map(id => ({id}));
        if (version !== searchVersion.current || chatRef.current !== chatId) return;
        setSearchResults(res);
        if (res.length) await jumpTo(res[0], 0);
      } catch (e) {
        if (version === searchVersion.current) setSearchError(String(e));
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

  const onScroll = async () => {
    const el = scrollRef.current;
    if (!el || jumping || loadingRef.current || !messages.length) return;
    const older = el.scrollTop < 120 && hasMore;
    const newer = !older && hasNewer && el.scrollHeight-el.scrollTop-el.clientHeight < 120;
    if (!older && !newer) return;
    const version=jumpVersion.current;
    loadingRef.current=true;
    const height=el.scrollHeight, top=el.scrollTop;
    try {
      const page=await invoke("archive_page", {chatId, anchor:older?messages[0].id-1:messages[messages.length-1].id, newer});
      if (chatRef.current!==chatId || version!==jumpVersion.current) return;
      if (older) {setHasMore(page.length===PAGE_SIZE); setMessages(prev=>[...page.reverse(),...prev]);}
      else {setHasNewer(page.length===PAGE_SIZE); setMessages(prev=>[...prev,...page]);}
      if (older) requestAnimationFrame(()=>{if(scrollRef.current===el && version===jumpVersion.current) el.scrollTop=top+el.scrollHeight-height;});
    } catch(e) {setSearchError(String(e));} finally {loadingRef.current=false;}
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

  const openSettings = async () => {
    if (showIdForm) { setShowIdForm(false); return; }
    setChatName(chat?.name || ""); setIdInput(chat?.my_user_id || "");
    setParticipants([]); setSettingsError(""); setShowIdForm(true); setSettingsBusy(true);
    try {
      const rows = await invoke("chat_participants", {chatId});
      if (chatRef.current === chatId) setParticipants(rows);
    } catch (e) { if (chatRef.current === chatId) setSettingsError(String(e)); }
    finally { if (chatRef.current === chatId) setSettingsBusy(false); }
  };
  const submitMyId = async () => {
    if (!chatName.trim() || settingsBusy || jumping || loadingRef.current) return;
    setSettingsBusy(true); setSettingsError("");
    try {
      await invoke("save_chat_settings", {chatId, name:chatName.trim(), myUserId:idInput || null});
      if (chatRef.current !== chatId) return;
      if (idInput) {
        clearTimeout(searchDebounce.current); searchVersion.current++; jumpVersion.current++;
        setSearchQuery(""); setSearchResults(null); setActiveResult(-1); setHighlightId(null);
        setFromDate(""); setToDate(""); setHasNewer(false); setSearchError("");
        await loadPage(null);
        requestAnimationFrame(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; });
      }
      setShowIdForm(false);
      if (onChatUpdated) onChatUpdated();
    } catch (e) { if (chatRef.current === chatId) setSettingsError(String(e)); }
    finally { if (chatRef.current === chatId) setSettingsBusy(false); }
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
          <button className="id-btn" onClick={()=>setMediaOpen(v=>!v)}>{tr("Общие медиа","Shared media")}</button>
          <button className="id-btn" onClick={openSettings}>
            {tr("Участники", "Participants")}
          </button>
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
            onKeyDown={(e) => {
              if (e.key === "Escape") {setFromDate("");setToDate("");handleSearchChange("","","");}
              if (e.key === "Enter" && searchResults?.length && !jumping) {
                const next = (activeResult + (e.shiftKey ? -1 : 1) + searchResults.length) % searchResults.length;
                jumpTo(searchResults[next], next);
              }
            }}
          />
          {searchResults && <div style={{display:"flex",alignItems:"center",gap:6}}>
            <span>{searchResults.length ? `${activeResult + 1} / ${searchResults.length}` : "0 / 0"}</span>
            <button className="id-btn" disabled={jumping || !searchResults.length} onClick={() => { const i = (activeResult + 1) % searchResults.length; jumpTo(searchResults[i], i); }}>↑</button>
            <button className="id-btn" disabled={jumping || !searchResults.length} onClick={() => { const i = (activeResult - 1 + searchResults.length) % searchResults.length; jumpTo(searchResults[i], i); }}>↓</button>
          </div>}
          <button className="id-btn" title="Calendar / Календарь" onClick={()=>setCalendar(v=>!v)}>▦</button>
          {(searchQuery || fromDate || toDate) && <button className="id-btn" onClick={() => {setFromDate("");setToDate("");handleSearchChange("","","");}}>×</button>}
        </div>
      </div>
      {calendar && <div style={{display:"flex",flexWrap:"wrap",gap:8,padding:8,alignItems:"center"}}>
        <label>Дата <input type="date" value={jumpDate} onChange={e=>setJumpDate(e.target.value)}/></label>
        <button className="id-btn" disabled={!jumpDate} onClick={()=>{setFromDate(jumpDate);setToDate(jumpDate);handleSearchChange("",jumpDate,jumpDate);}}>Перейти</button>
        <label>От <input type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)}/></label>
        <label>До <input type="date" value={toDate} onChange={e=>setToDate(e.target.value)}/></label>
        <button className="id-btn" onClick={()=>handleSearchChange(searchQuery)}>Найти</button>
      </div>}
      {searchResults?.length===0 && <div className="search-results-label">{t("search.none")}</div>}
      {jumping && <div className="search-results-label">Loading message…</div>}
      {searchError && <div className="search-results-label">{searchError}</div>}

      {showIdForm && (
        <div className="id-form">
          <div className="id-form-text">{tr("Название диалога", "Chat name")}</div>
          <div className="id-form-row"><input className="id-form-input" value={chatName} onChange={e=>setChatName(e.target.value)} disabled={settingsBusy}/></div>
          {chat?.source_type === "tg" && <>
            <div className="id-form-text">{tr("Кто ты в этой переписке? Твои сообщения будут справа.", "Choose yourself. Your messages will appear on the right.")}</div>
            <div className="id-form-row"><select className="id-form-input" value={idInput} onChange={e=>setIdInput(e.target.value)} disabled={settingsBusy}>
              <option value="">{tr("Не менять стороны", "Keep current sides")}</option>
              {participants.map(p=><option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}
            </select></div>
          </>}
          {settingsError && <div className="id-form-text">{settingsError}</div>}
          <div className="id-form-row">
            <button className="id-form-ok" disabled={settingsBusy || jumping || !chatName.trim()} onClick={submitMyId}>{t("idForm.save")}</button>
            <button className="id-form-cancel" disabled={settingsBusy} onClick={()=>setShowIdForm(false)}>{t("idForm.cancel")}</button>
          </div>
        </div>
      )}

      {mediaOpen && <SharedMedia key={chatId} chatId={chatId} ru={ru} locale={locale} onClose={()=>setMediaOpen(false)} onOpen={openMedia} onJump={m=>{clearTimeout(searchDebounce.current); searchVersion.current++; setSearchQuery("");setSearchResults(null);setFromDate("");setToDate("");setMediaOpen(false);jumpTo(m,-1);}}/>}
      <div className="messages" style={mediaOpen?{display:"none"}:undefined} ref={scrollRef} onScroll={jumping ? undefined : onScroll}>
        {messages.map((m, i) => {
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
                <div id={`archive-message-${m.id}`} style={highlightId === m.id ? {outline:"2px solid #e6b94e",outlineOffset:2,borderRadius:8,background:"rgba(230,185,78,0.12)"} : {display:"block"}}>
                <MessageBubble
                  message={m}
                  highlightQuery={searchQuery.trim()}
                  onDelete={() => handleDelete(m.id)}
                  onOpenMedia={openMedia}
                  showSender={showSender}
                  grouped={grouped}
                />
                </div>
              </React.Fragment>
            );
          })
        }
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

function SharedMedia({chatId,ru,locale,onClose,onOpen,onJump}) {
  const tr=(r,e)=>ru?r:e;
  const [kind,setKind]=useState("media"), [query,setQuery]=useState(""), [sender,setSender]=useState(""), [from,setFrom]=useState(""), [to,setTo]=useState("");
  const [people,setPeople]=useState([]), [rows,setRows]=useState([]), [busy,setBusy]=useState(false), [more,setMore]=useState(false), [error,setError]=useState("");
  const version=useRef(0);
  const mediaScrollRef=useRef(null), sentinelRef=useRef(null);
  useEffect(()=>{let alive=true;invoke("chat_participants",{chatId}).then(p=>{if(alive)setPeople(p)}).catch(()=>{});return()=>{alive=false}},[chatId]);
  const stamp=(v,next=false)=>{if(!v)return null;const [y,m,d]=v.split("-").map(Number);return new Date(y,m-1,d+(next?1:0)).getTime()/1000};
  const load=async(before=null)=>{const v=++version.current;setBusy(true);setError("");try{const page=await invoke("shared_media",{chatId,kind,query:query.trim(),sender,start:stamp(from),end:stamp(to,true),before});if(v!==version.current)return;setRows(old=>before?[...old,...page]:page);setMore(page.length===60)}catch(e){if(v===version.current)setError(String(e))}finally{if(v===version.current)setBusy(false)}};
  useEffect(()=>{setRows([]);setMore(false);setBusy(true);const timer=setTimeout(()=>load(),200);return()=>{clearTimeout(timer);version.current++}},[chatId,kind,query,sender,from,to]);
  useEffect(()=>{
    const root=mediaScrollRef.current, target=sentinelRef.current;
    if(!root||!target||busy||!more||error||!rows.length)return;
    let requested=false;
    const observer=new IntersectionObserver(entries=>{
      if(requested||!entries.some(entry=>entry.isIntersecting))return;
      requested=true;
      observer.disconnect();
      load(rows.at(-1).id);
    },{root,rootMargin:"0px 0px 600px 0px",threshold:0});
    observer.observe(target);
    return()=>{requested=true;observer.disconnect()};
  },[chatId,kind,query,sender,from,to,rows,busy,more,error]);
  const tabs=[["media",tr("Фото и видео","Photos & videos")],["files",tr("Файлы","Files")],["links",tr("Ссылки","Links")],["audio",tr("Музыка","Music")],["voice",tr("Голосовые и кружки","Voice & circles")],["stickers",tr("Стикеры","Stickers")]];
  const month=m=>new Date(m.date*1000).toLocaleDateString(locale,{month:"long",year:"numeric"});
  const groups=[];for(const m of rows){const label=month(m);if(groups.at(-1)?.label!==label)groups.push({label,items:[]});groups.at(-1).items.push(m)}
  const control={background:"var(--bg-secondary, #20242b)",color:"inherit",border:"1px solid #777",borderRadius:5,padding:6};
  return <div ref={mediaScrollRef} style={{flex:1,minHeight:0,overflowY:"auto",padding:16}}>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}><button className="id-btn" onClick={onClose}>← {tr("К чату","Back to chat")}</button><strong>{tr("Общие медиа","Shared media")}</strong></div>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",margin:"12px 0"}}>{tabs.map(([k,label])=><button key={k} className="id-btn" style={kind===k?{border:"1px solid #54a78f",fontWeight:700}:undefined} onClick={()=>setKind(k)}>{label}</button>)}</div>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:12}}><input style={control} placeholder={tr("Поиск по названию или тексту","Search filename or text")} value={query} onChange={e=>setQuery(e.target.value)}/><select style={control} value={sender} onChange={e=>setSender(e.target.value)}><option value="">{tr("Все отправители","All senders")}</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><label>{tr("От","From")} <input style={control} type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>{tr("До","To")} <input style={control} type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div>
    {groups.map((g,i)=><section key={i}><h3 style={{margin:"14px 0 8px"}}>{g.label}</h3><div style={{display:"grid",gridTemplateColumns:kind==="media"||kind==="stickers"?"repeat(auto-fill,minmax(150px,1fr))":"1fr",gap:10}}>{g.items.map(m=>{const src=m.media_path?convertFileSrc(m.media_path):null;const photo=m.media_type==="photo";const video=["video","video_note","animation"].includes(m.media_type);const name=m.media_path?.split(/[\\/]/).pop();return <article key={m.id} style={{border:"1px solid #7775",borderRadius:8,padding:8,minWidth:0,overflowWrap:"anywhere"}}>
      {kind==="links"?<div style={{whiteSpace:"pre-wrap"}}>{m.text}</div>:src&&(photo?<img loading="lazy" src={src} alt={name||""} style={{width:"100%",height:150,objectFit:"cover",cursor:"pointer"}} onClick={()=>onOpen("photo",m.media_path)}/>:video?<video src={src} preload="none" controls style={{width:"100%",maxHeight:180}}/>:["audio","voice"].includes(m.media_type)?<audio src={src} controls preload="none" style={{maxWidth:"100%"}}/>:m.media_type==="sticker"&&!/\.tgs$/i.test(name)?<img src={src} loading="lazy" style={{width:"100%",height:120,objectFit:"contain"}}/>:<a href={src} download={name}>{name}</a>)}
      {kind!=="links"&&<div>{name}</div>}<div style={{fontSize:12,opacity:.75}}>{m.sender_name} · {new Date(m.date*1000).toLocaleString(locale)}</div><button className="id-btn" style={{marginTop:6}} onClick={()=>onJump(m)}>{tr("Перейти к сообщению","Go to message")} ↗</button></article>})}</div></section>)}
    {error&&<p>{error}</p>}{busy&&<p>{tr("Загрузка…","Loading…")}</p>}{!busy&&!rows.length&&!error&&<p>{tr("Ничего не найдено","Nothing found")}</p>}{more&&<div ref={sentinelRef} style={{height:1}} aria-hidden="true"/>}{error&&!busy&&<button className="id-btn" onClick={()=>load(rows.length?rows.at(-1).id:null)}>{tr("Повторить","Retry")}</button>}
  </div>;
}
