// Mock Tauri API for browser preview (no Rust backend).
// Generates fake chats — a Telegram DM, a WhatsApp DM and a Telegram GROUP
// chat with several senders — so the UI can be screenshot and the "who is
// writing" + "group direction" behaviour can be verified visually.
//
// The fixtures follow the app's language. Media is either an inline data: URI
// or a bundled demo photo, so a preview renders identically offline and the
// screenshots in the README are reproducible.
//
// The two photos are public domain, so they can ship in this repository
// without an attribution requirement:
//   demo-photo.jpg  Kenai Mountains across Skilak Lake, U.S. Fish and Wildlife Service
//   demo-recipe.jpg Good Food Display, National Cancer Institute
// Both via Wikimedia Commons.

import { detectLang } from "../i18n.jsx";
import demoPhoto from "./demo-photo.jpg";
import demoRecipe from "./demo-recipe.jpg";

const NOW = Math.floor(Date.now() / 1000);
const DAY = 86400;

/** Gradient placeholder standing in for a photo or a sticker. */
function image(w, h, from, to) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0%" stop-color="${from}"/><stop offset="100%" stop-color="${to}"/>` +
    `</linearGradient></defs>` +
    `<rect width="${w}" height="${h}" fill="url(#g)"/>` +
    `</svg>`;
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}

/** Silent WAV so the voice-message player renders with a real duration. */
function silentWav(seconds = 3, rate = 8000) {
  const samples = seconds * rate;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const ascii = (offset, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true); // PCM header size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true); // byte rate, 8-bit mono
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // bits per sample
  ascii(36, "data");
  view.setUint32(40, samples, true);
  bytes.fill(128, 44); // 8-bit PCM silence sits at mid-scale, not zero
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return "data:audio/wav;base64," + btoa(bin);
}

const PHOTO = demoPhoto;
const RECIPE = demoRecipe;
const VIDEO = image(600, 400, "#2f3b52", "#1d2433");
const STICKER = image(200, 200, "#5cc9a7", "#3d9d92");
const VOICE = silentWav();

const FIXTURES = {
  en: {
    dm: { name: "Anna Ivanova", peer: "Anna", other: "Michael" },
    wa: { name: "Mum", peer: "Mum" },
    group: { name: "Dev team", people: ["Ivan Petrov", "Maria", "Sergey"] },
    tg: [
      "Hey! Did you see the new GhostCorp project? Sent you the link",
      "ghostcorp.online",
      "Saw it, looks great. The design especially",
      "Michael forwarded me this — passing it on",
      "Yep, forwards keep the original author",
      "Voice message",
      "Right, checked — it plays. Video works too",
      "Sticker",
      "And a couple more messages to test grouping",
      "So the name only shows once at the top",
      "Did you get any photos on the trip?",
      "Loads. Here is the best one",
      "That is gorgeous. Where is it?",
      "Skilak Lake, Alaska — first light off the ice",
      "Works! Thanks for testing",
    ],
    waTexts: [
      "Did you have lunch, love?",
      "Yes mum, all good",
      "Forwarded you a recipe",
      "Classic borscht — beetroot, cabbage, carrot, tomato paste",
      "Photo attached",
      "Thanks! I'll make it at the weekend",
    ],
    groupTexts: [
      "Morning all! Can someone give me access to the repo?",
      "Sending you an invite now",
      "Done, check your email",
      "Got it, thanks",
      "I only just joined — what have I missed?",
      "Nothing much, we're discussing the new release",
      "Right, catching up then",
      "I'll fill you in privately",
    ],
    lastPreview: { dm: "Works! Thanks for testing", wa: "Photo attached", group: "I'll fill you in privately" },
    imported: { tg: "New Telegram chat", wa: "New WhatsApp chat", preview: "Imported" },
  },
  ru: {
    dm: { name: "Анна Иванова", peer: "Анна", other: "Михаил" },
    wa: { name: "Мама", peer: "Мама" },
    group: { name: "Команда разработки", people: ["Иван Петров", "Мария", "Сергей"] },
    tg: [
      "Привет! Видел новый проект GhostCorp? Скинула ссылку на сайт",
      "ghostcorp.online",
      "Видел, выглядит круто. Особенно дизайн",
      "Михаил переслал мне вот это, передаю дальше",
      "Ага, у пересланных виден исходный автор",
      "Голосовое",
      "Окей, проверил — проигрывается. И видео тоже",
      "Стикер",
      "И ещё пара сообщений для теста группировки",
      "Чтобы имя только один раз сверху было",
      "Ты с поездки фотографии привёз?",
      "Куча. Вот лучшая",
      "Красота какая. Где это?",
      "Озеро Скилак, Аляска — рассвет над льдом",
      "Работает! Спасибо за тест",
    ],
    waTexts: [
      "Сынок, ты обедал?",
      "Да, мам, всё ок",
      "Переслала тебе рецепт",
      "Борщ классический — свёкла, капуста, морковь, томатная паста",
      "Фото прилагается",
      "Спасибо! Сделаю на выходных",
    ],
    groupTexts: [
      "Всем привет! Скиньте кто-нибудь доступ к репозиторию",
      "Сейчас пришлю приглашение",
      "Готово, проверь почту",
      "Получил, спасибо",
      "А я только присоединился — что упустил?",
      "Да ничего особенного, обсуждаем новый релиз",
      "Ок, тогда вникаю",
      "Дам контекст в личку",
    ],
    lastPreview: { dm: "Работает! Спасибо за тест", wa: "Фото прилагается", group: "Дам контекст в личку" },
    imported: { tg: "Новый Telegram-чат", wa: "Новый WhatsApp-чат", preview: "Импортировано" },
  },
};

function build(lang) {
  const f = FIXTURES[lang] || FIXTURES.en;
  const anna = { sender_name: f.dm.peer, sender_id: "user123" };
  const me = { sender_name: null, sender_id: null };
  const t3 = NOW - DAY * 3 - 3600 * 5;
  const t2 = NOW - DAY * 2 - 3600 * 3;
  const t1 = NOW - DAY - 3600 * 2;

  const msg = (id, direction, who, text, date, media_type, media_path, forwarded_from) => ({
    id,
    direction,
    ...who,
    text,
    date,
    media_type: media_type || null,
    media_path: media_path || null,
    forwarded_from: forwarded_from === undefined ? null : forwarded_from,
  });

  // The most recent day carries the photo exchange, so the bottom of the
  // timeline — what you actually see on open — shows media, not just text.
  const today = NOW - 3600 * 3;
  const tgMessages = [
    msg(1, "in", anna, f.tg[0], t3),
    msg(2, "in", anna, f.tg[1], t3 + 2),
    msg(3, "out", me, f.tg[2], t3 + 30),
    msg(4, "in", anna, f.tg[3], t2, null, null, f.dm.other),
    msg(5, "out", me, f.tg[4], t2 + 30),
    msg(6, "in", anna, f.tg[5], t2 + 90, "voice", VOICE),
    msg(7, "out", me, f.tg[6], t2 + 120),
    msg(8, "out", me, null, t2 + 125, "video", VIDEO),
    msg(9, "in", anna, f.tg[7], t1, "sticker", STICKER),
    msg(10, "in", anna, f.tg[8], t1 + 5),
    msg(11, "in", anna, f.tg[9], t1 + 10),
    msg(12, "in", anna, f.tg[10], today),
    msg(13, "out", me, f.tg[11], today + 30),
    msg(14, "out", me, null, today + 35, "photo", PHOTO),
    msg(15, "in", anna, f.tg[12], today + 90),
    msg(16, "out", me, f.tg[13], today + 120),
    msg(17, "in", anna, f.tg[14], NOW - 3600),
  ];

  const mum = { sender_name: f.wa.peer, sender_id: "wa_mum" };
  const waMe = { sender_name: "You", sender_id: "wa_me" };
  const w1 = NOW - DAY - 3600 * 4;
  const w2 = NOW - 3600 * 3;
  const waMessages = [
    msg(101, "in", mum, f.waTexts[0], w1),
    msg(102, "out", waMe, f.waTexts[1], w1 + 30),
    msg(103, "in", mum, f.waTexts[2], w2, null, null, ""),
    msg(104, "in", mum, f.waTexts[3], w2 + 2, null, null, ""),
    msg(105, "in", mum, f.waTexts[4], w2 + 5, "photo", RECIPE),
    msg(106, "out", waMe, f.waTexts[5], w2 + 60),
  ];

  const [p1, p2, p3] = f.group.people;
  const ivan = { sender_name: p1, sender_id: "user501" };
  const maria = { sender_name: p2, sender_id: "user502" };
  const sergey = { sender_name: p3, sender_id: "user503" };
  const g1 = NOW - DAY - 3600 * 8;
  const g2 = NOW - DAY - 3600 * 4;
  const groupMessages = [
    msg(201, "in", ivan, f.groupTexts[0], g1),
    msg(202, "in", maria, f.groupTexts[1], g1 + 30),
    msg(203, "in", maria, f.groupTexts[2], g1 + 60),
    msg(204, "in", ivan, f.groupTexts[3], g1 + 120),
    msg(205, "in", sergey, f.groupTexts[4], g2),
    msg(206, "in", maria, f.groupTexts[5], g2 + 30),
    msg(207, "in", sergey, f.groupTexts[6], g2 + 60),
    msg(208, "in", ivan, f.groupTexts[7], NOW - 3600 * 2),
  ];

  const chats = [
    {
      id: 1,
      name: f.dm.name,
      source_type: "tg",
      is_group: false,
      my_user_id: null,
      last_preview: f.lastPreview.dm,
      last_ts: NOW - 3600,
      message_count: tgMessages.length,
    },
    {
      id: 2,
      name: f.wa.name,
      source_type: "wa",
      is_group: false,
      my_user_id: null,
      last_preview: f.lastPreview.wa,
      last_ts: w2 + 5,
      message_count: waMessages.length,
    },
    {
      id: 3,
      name: f.group.name,
      source_type: "tg",
      is_group: true,
      my_user_id: null,
      last_preview: f.lastPreview.group,
      last_ts: NOW - 3600 * 2,
      message_count: groupMessages.length,
    },
  ];

  return {
    labels: f.imported,
    chats,
    allMessages: { 1: tgMessages, 2: waMessages, 3: groupMessages },
    deletedIds: new Set(),
  };
}

// One store per language, built on first use, so switching language in the
// preview swaps the fixtures instead of leaving stale text on screen.
const stores = {};
function db() {
  const lang = detectLang();
  if (!stores[lang]) stores[lang] = build(lang);
  return stores[lang];
}

export async function invoke(cmd, args = {}) {
  await new Promise((r) => setTimeout(r, 80));
  const { chats, allMessages, deletedIds, labels } = db();

  switch (cmd) {
    case "list_chats":
      return chats.map((c) => ({ ...c }));

    case "list_messages": {
      const { chatId, beforeId, limit } = args;
      const all = (allMessages[chatId] || []).filter((m) => !deletedIds.has(m.id));
      let filtered = all;
      if (beforeId != null) {
        const idx = all.findIndex((m) => m.id === beforeId);
        filtered = idx > 0 ? all.slice(0, idx) : [];
      }
      const page = filtered.slice(-limit).reverse();
      return page;
    }

    case "search_messages": {
      const { query, chatId } = args;
      const q = (query || "").toLowerCase();
      const src = chatId != null ? allMessages[chatId] || [] : Object.values(allMessages).flat();
      return src.filter((m) => (m.text || "").toLowerCase().includes(q) && !deletedIds.has(m.id));
    }

    case "delete_message":
      deletedIds.add(args.messageId);
      return null;

    case "delete_chat": {
      const idx = chats.findIndex((c) => c.id === args.chatId);
      if (idx >= 0) chats.splice(idx, 1);
      delete allMessages[args.chatId];
      return null;
    }

    case "set_my_user_id": {
      const c = chats.find((x) => x.id === args.chatId);
      if (c) {
        c.my_user_id = args.myUserId;
        const list = allMessages[c.id] || [];
        for (const m of list) {
          if (m.sender_id === args.myUserId) {
            m.direction = "out";
          } else {
            m.direction = "in";
          }
        }
      }
      return null;
    }

    case "read_tgs": {
      // Mock: return a minimal Lottie animation JSON
      return JSON.stringify({
        v: "5.7.4",
        fr: 30,
        ip: 0,
        op: 60,
        w: 200,
        h: 200,
        nm: "sticker",
        ddd: 0,
        assets: [],
        layers: [
          {
            ddd: 0,
            ind: 1,
            ty: 4,
            nm: "circle",
            sr: 1,
            ks: {
              o: { a: 0, k: 100 },
              r: { a: 1, k: [
                { t: 0, s: [0], h: 0 },
                { t: 60, s: [360] },
              ] },
              p: { a: 0, k: [100, 100, 0] },
              a: { a: 0, k: [0, 0, 0] },
              s: { a: 1, k: [
                { t: 0, s: [80, 80, 100], h: 0 },
                { t: 30, s: [110, 110, 100], h: 0 },
                { t: 60, s: [80, 80, 100], h: 0 },
              ] },
            },
            shapes: [
              {
                ty: "el",
                p: { a: 0, k: [0, 0] },
                s: { a: 0, k: [80, 80] },
              },
              {
                ty: "fl",
                c: { a: 0, k: [0.36, 0.6, 0.54, 1] },
                o: { a: 0, k: 100 },
              },
            ],
            ip: 0,
            op: 60,
            st: 0,
          },
        ],
      });
    }

    case "import_archive":
    case "import_whatsapp": {
      const newId = 100 + chats.length;
      chats.unshift({
        id: newId,
        name: args.jsonPath ? labels.tg : labels.wa,
        source_type: args.jsonPath ? "tg" : "wa",
        is_group: false,
        my_user_id: null,
        last_preview: labels.preview,
        last_ts: NOW,
        message_count: 0,
      });
      allMessages[newId] = [];
      return {
        chat_id: newId,
        imported: 0,
        source_type: args.jsonPath ? "tg" : "wa",
        is_group: false,
      };
    }

    default:
      return null;
  }
}

export function convertFileSrc(path) {
  if (!path) return path;
  if (path.startsWith("http") || path.startsWith("data:") || path.startsWith("blob:")) {
    return path;
  }
  return path;
}

export async function open() {
  return "C:/Users/demo/Downloads/result.json";
}
