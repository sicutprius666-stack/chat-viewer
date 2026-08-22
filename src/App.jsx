import React, { useEffect, useState, useCallback } from "react";
import { invoke } from "@tauri-apps/api/tauri";
import { open } from "@tauri-apps/api/dialog";
import Sidebar from "./components/Sidebar.jsx";
import ChatView from "./components/ChatView.jsx";
import InstructionsModal from "./components/InstructionsModal.jsx";
import { LangProvider, detectLang, useLang } from "./i18n.jsx";

function AppInner() {
  const { t, lang, setLang } = useLang();
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") || "dark");
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [showInstructions, setShowInstructions] = useState(
    () => localStorage.getItem("instructions_seen") !== "1"
  );

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  const refreshChats = useCallback(async () => {
    try {
      const list = await invoke("list_chats");
      setChats(list);
    } catch (e) {
      console.error("list_chats failed", e);
    }
  }, []);

  useEffect(() => {
    refreshChats();
  }, [refreshChats]);

  const importTelegram = async () => {
    const selected = await open({
      multiple: false,
      filters: [{ name: t("import.telegramFilter"), extensions: ["json"] }],
      title: t("import.telegramDialog"),
    });
    if (!selected) return;
    setLoading(true);
    try {
      const res = await invoke("import_archive", { jsonPath: selected });
      await refreshChats();
      if (res && res.chat_id) setActiveChatId(res.chat_id);
    } catch (e) {
      console.error("import_archive failed", e);
      alert(t("error.importTelegram") + e);
    } finally {
      setLoading(false);
    }
  };

  const importWhatsapp = async () => {
    const selected = await open({
      multiple: false,
      filters: [{ name: t("import.whatsappFilter"), extensions: ["txt"] }],
      title: t("import.whatsappDialog"),
    });
    if (!selected) return;
    setLoading(true);
    try {
      const res = await invoke("import_whatsapp", { txtPath: selected });
      await refreshChats();
      if (res && res.chat_id) setActiveChatId(res.chat_id);
    } catch (e) {
      console.error("import_whatsapp failed", e);
      alert(t("error.importWhatsapp") + e);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteChat = async (chatId) => {
    if (!confirm(t("chats.deleteConfirm"))) return;
    try {
      await invoke("delete_chat", { chatId });
      if (activeChatId === chatId) setActiveChatId(null);
      await refreshChats();
    } catch (e) {
      console.error("delete_chat failed", e);
      alert(t("error.deleteChat") + e);
    }
  };

  const filteredChats = query
    ? chats.filter((c) => c.name.toLowerCase().includes(query.toLowerCase()))
    : chats;

  return (
    <div className="app">
      <Sidebar
        chats={filteredChats}
        activeChatId={activeChatId}
        onSelect={setActiveChatId}
        onImportTelegram={importTelegram}
        onImportWhatsapp={importWhatsapp}
        onDeleteChat={handleDeleteChat}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        lang={lang}
        onToggleLang={() => setLang(lang === "ru" ? "en" : "ru")}
        onOpenInstructions={() => setShowInstructions(true)}
        query={query}
        onQueryChange={setQuery}
        loading={loading}
      />
      <ChatView
        chatId={activeChatId}
        chat={chats.find((c) => c.id === activeChatId)}
        onChatUpdated={refreshChats}
      />
      {showInstructions && (
        <InstructionsModal
          onClose={() => {
            localStorage.setItem("instructions_seen", "1");
            setShowInstructions(false);
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  const [lang, setLangState] = useState(detectLang);

  const setLang = useCallback((next) => {
    setLangState(next);
    localStorage.setItem("lang", next);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("lang", lang);
  }, [lang]);

  return (
    <LangProvider lang={lang} setLang={setLang}>
      <AppInner />
    </LangProvider>
  );
}
