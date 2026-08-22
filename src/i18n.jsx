import React, { createContext, useContext } from "react";

// Plain-object i18n. No library: the app has two languages and a few dozen
// strings, so a dictionary plus a lookup function is the whole requirement.

export const LANGS = { en: "English", ru: "Русский" };
export const DEFAULT_LANG = "en";

const en = {
  "app.help": "Instructions / FAQ",
  "app.helpAria": "Instructions",
  "app.themeLight": "Light theme",
  "app.themeDark": "Dark theme",
  "app.themeAria": "Switch theme",
  "app.langAria": "Switch language",
  "app.langTitle": "Language: English — click for Russian",

  "import.telegram": "Import Telegram",
  "import.whatsapp": "Import WhatsApp",
  "import.progress": "Importing…",
  "import.telegramDialog": "Select result.json from your Telegram export",
  "import.whatsappDialog": "Select the .txt from your WhatsApp export (Export chat)",
  "import.telegramFilter": "Telegram export",
  "import.whatsappFilter": "WhatsApp export",

  "search.chats": "Search chats…",
  "search.messages": "Search this conversation…",
  "search.found": "Found: {n}",
  "search.none": "Nothing found",

  "chats.empty": "Nothing here yet. Import an archive — Telegram (result.json) or WhatsApp (.txt).",
  "chats.deleteConfirm": "Delete the whole chat? Its messages and history will be erased from the app's database.",

  "ctx.deleteChat": "Delete chat",
  "ctx.deleteMessage": "Delete message",

  "empty.title": "Pick a conversation on the left",
  "empty.sub": "or import a new archive",

  "chat.group": "Group",
  "chat.messages": "{n} messages",
  "chat.setMyId": "Set my ID",
  "chat.myId": "My ID: {id}",
  "chat.setMyIdHint": "Set my sender_id so my messages appear on the right",

  "idForm.line1": "In a Telegram group chat the app cannot tell which participant is you.",
  "idForm.line2a": "Open any",
  "idForm.line2b": "of your own",
  "idForm.line2c": "messages in this chat in Telegram, look up its sender_id (the",
  "idForm.line2d": "field in the export file, e.g.",
  "idForm.line2e": ") and enter it here. Every message with that ID becomes outgoing, shown on the right.",
  "idForm.save": "Save",
  "idForm.cancel": "Cancel",

  "date.today": "Today",
  "date.yesterday": "Yesterday",

  "bubble.forwardedFrom": "Forwarded from",
  "bubble.forwarded": "Forwarded",
  "bubble.stickerFailed": "sticker failed to load",

  "error.importTelegram": "Could not import the archive: ",
  "error.importWhatsapp": "Could not import the WhatsApp archive: ",
  "error.deleteChat": "Could not delete the chat: ",
  "error.saveId": "Could not save the ID: ",

  "modal.title": "How to use ChatViewer",
  "modal.close": "Close",
  "modal.ok": "Got it",
};

const ru = {
  "app.help": "Инструкция / FAQ",
  "app.helpAria": "Инструкция",
  "app.themeLight": "Светлая тема",
  "app.themeDark": "Тёмная тема",
  "app.themeAria": "Сменить тему",
  "app.langAria": "Сменить язык",
  "app.langTitle": "Язык: русский — нажми для английского",

  "import.telegram": "Импортировать Telegram",
  "import.whatsapp": "Импортировать WhatsApp",
  "import.progress": "Импортирую…",
  "import.telegramDialog": "Выбери result.json из экспорта Telegram",
  "import.whatsappDialog": "Выбери .txt из экспорта WhatsApp (Export Chat)",
  "import.telegramFilter": "Экспорт Telegram",
  "import.whatsappFilter": "Экспорт WhatsApp",

  "search.chats": "Поиск по чатам…",
  "search.messages": "Поиск по переписке…",
  "search.found": "Найдено: {n}",
  "search.none": "Ничего не найдено",

  "chats.empty": "Пока пусто. Импортируй архив — Telegram (result.json) или WhatsApp (.txt).",
  "chats.deleteConfirm": "Удалить чат целиком? Сообщения и история будут стёрты из базы приложения.",

  "ctx.deleteChat": "Удалить чат",
  "ctx.deleteMessage": "Удалить сообщение",

  "empty.title": "Выбери переписку слева",
  "empty.sub": "или импортируй новый архив",

  "chat.group": "Группа",
  "chat.messages": "{n} сообщений",
  "chat.setMyId": "Указать мой ID",
  "chat.myId": "Мой ID: {id}",
  "chat.setMyIdHint": "Указать мой sender_id, чтобы мои сообщения отображались справа",

  "idForm.line1": "В групповом чате Telegram приложение не знает, кто «я».",
  "idForm.line2a": "Открой в Telegram любое",
  "idForm.line2b": "своё",
  "idForm.line2c": "сообщение в этом чате, посмотри его sender_id (поле",
  "idForm.line2d": "в файле экспорта, например",
  "idForm.line2e": ") и впиши сюда. Все сообщения с этим ID станут исходящими (справа).",
  "idForm.save": "Сохранить",
  "idForm.cancel": "Отмена",

  "date.today": "Сегодня",
  "date.yesterday": "Вчера",

  "bubble.forwardedFrom": "Переслано от",
  "bubble.forwarded": "Переслано",
  "bubble.stickerFailed": "стикер не загрузился",

  "error.importTelegram": "Не получилось импортировать архив: ",
  "error.importWhatsapp": "Не получилось импортировать архив WhatsApp: ",
  "error.deleteChat": "Не удалось удалить чат: ",
  "error.saveId": "Не удалось сохранить ID: ",

  "modal.title": "Как пользоваться ChatViewer",
  "modal.close": "Закрыть",
  "modal.ok": "Понятно",
};

const DICTS = { en, ru };

// BCP 47 tag the app hands to Intl for dates and times.
export const LOCALES = { en: "en-GB", ru: "ru-RU" };

/**
 * Language to start in: an explicit earlier choice wins, otherwise the
 * system language reported by the WebView. Anything that is not Russian
 * falls back to English.
 */
export function detectLang() {
  try {
    const saved = localStorage.getItem("lang");
    if (saved && DICTS[saved]) return saved;
  } catch {
    // localStorage can be unavailable; fall through to the system language.
  }
  const tags = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of tags) {
    if (typeof tag === "string" && tag.toLowerCase().startsWith("ru")) return "ru";
  }
  return DEFAULT_LANG;
}

function translate(lang, key, vars) {
  const dict = DICTS[lang] || DICTS[DEFAULT_LANG];
  let out = dict[key];
  if (out === undefined) {
    // A missing key is a bug, not a crash — show the key so it is obvious.
    console.warn("missing translation", lang, key);
    return key;
  }
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.replaceAll(`{${k}}`, String(v));
    }
  }
  return out;
}

const LangContext = createContext({
  lang: DEFAULT_LANG,
  locale: LOCALES[DEFAULT_LANG],
  t: (key, vars) => translate(DEFAULT_LANG, key, vars),
  setLang: () => {},
});

export function LangProvider({ lang, setLang, children }) {
  const value = React.useMemo(
    () => ({
      lang,
      locale: LOCALES[lang] || LOCALES[DEFAULT_LANG],
      t: (key, vars) => translate(lang, key, vars),
      setLang,
    }),
    [lang, setLang]
  );
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}
