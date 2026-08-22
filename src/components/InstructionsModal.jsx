import React from "react";
import { useLang } from "../i18n.jsx";

const FAQ = {
  en: [
    {
      q: "Which file do I import from Telegram?",
      a: "JSON, not HTML. In Telegram Desktop go to Settings → Advanced → Export Telegram data, pick the chat you want, set the format to JSON and tick photos, videos and voice messages. You get a folder with result.json and media subfolders next to it — that result.json is the file to select.",
    },
    {
      q: "What if I already exported HTML?",
      a: "You will have to export again as JSON. The HTML format parses poorly and drops part of the metadata, so the app does not accept it.",
    },
    {
      q: "Do I need to keep the export folder after importing?",
      a: "Yes. The app stores only paths to your media, it never copies the files. Delete or move the original export folder and photos, videos and voice messages stop opening.",
    },
    {
      q: "How do I export a chat from WhatsApp?",
      a: "Open the chat in WhatsApp → menu (⋮) → More → Export chat → Without media or Include media. WhatsApp emails you a .zip containing the .txt transcript and, if you chose it, a media folder. Select that .txt in the app — media in the same folder is picked up automatically.",
    },
    {
      q: "How does the WhatsApp import differ from Telegram?",
      a: "A Telegram export is structured (JSON), so we know the type of every message, who forwarded it, which sticker it is and so on. A WhatsApp export is plain text, so media types are guessed from the file extension and forwarded messages are marked simply as “Forwarded” without an author — that is a WhatsApp limitation, not ours.",
    },
    {
      q: "How do I delete a message?",
      a: "Right-click the message → “Delete message”. The delete is soft: nothing in the original archive changes, the message is only marked in the app's local database.",
    },
    {
      q: "How do I delete a whole chat?",
      a: "Right-click the chat in the list on the left → “Delete chat”. This removes the chat and all of its messages from the local database.",
    },
    {
      q: "Where does the app keep its data?",
      a: "A SQLite database at %LOCALAPPDATA%\\chat-viewer\\archive.sqlite3. There are no logs and no telemetry — everything stays local.",
    },
    {
      q: "Photos and videos stopped opening after I moved the export folder",
      a: "The app references files by their path in the original folder, so moving it breaks those paths. Import the chat again from its new location.",
    },
    {
      q: "In a group chat everything is on the left, but my messages should be on the right",
      a: "In a Telegram group chat the app has no way to know which participant is you, so every message defaults to the left. Click “Set my ID” in the chat header and enter your from_id — you can find it in result.json next to any of your own messages, it looks like user123456789. Your messages then move to the right.",
    },
    {
      q: "Animated stickers do not play",
      a: "They should: a .tgs file is gzipped Lottie, and the app unpacks it and plays the animation through lottie-web. If a sticker shows up static, it is probably a plain image rather than a .tgs, which is fine.",
    },
  ],
  ru: [
    {
      q: "Какой файл нужен для импорта из Telegram?",
      a: "JSON, не HTML. В Telegram Desktop открой Settings → Advanced → Export Telegram data, выбери нужный чат, формат — JSON, поставь галочки на фото/видео/голосовые. На выходе будет папка с result.json и подпапками media — именно этот result.json и нужно выбрать.",
    },
    {
      q: "А что если я выгрузил HTML?",
      a: "Придётся переэкспортировать в JSON. HTML-формат парсится хуже и не несёт части метаданных, поэтому приложение его не принимает.",
    },
    {
      q: "Нужно ли держать папку экспорта после импорта?",
      a: "Да. Само приложение хранит только пути к медиафайлам, файлы не копирует. Если удалить или переместить исходную папку экспорта — фото/видео/голосовые перестанут открываться.",
    },
    {
      q: "Как экспортировать чат из WhatsApp?",
      a: "Открой чат в WhatsApp → меню (⋮) → More → Export chat → Without media или Include media. На почту придёт .zip, внутри — .txt с перепиской и (если выбрал) папка с медиа. В приложении выбери этот .txt — медиа подхватятся из соседней папки автоматически.",
    },
    {
      q: "Чем отличается импорт WhatsApp от Telegram?",
      a: "Telegram-экспорт структурированный (JSON), поэтому мы знаем тип каждого сообщения, кто переслал, какой это стикер и т.д. WhatsApp-экспорт — это plain text, поэтому типы медиа определяются по расширению файла, а пересланные сообщения помечаются просто как «Переслано» без указания автора (это ограничение самого WhatsApp).",
    },
    {
      q: "Как удалить сообщение?",
      a: "Кликни по сообщению правой кнопкой мыши → «Удалить сообщение». Удаление мягкое — в исходном архиве ничего не меняется, помечается только в локальной базе приложения.",
    },
    {
      q: "Как удалить весь чат?",
      a: "В списке слева кликни по чату правой кнопкой мыши → «Удалить чат». Это удалит чат и все его сообщения из локальной базы.",
    },
    {
      q: "Где лежат данные приложения?",
      a: "База SQLite: %LOCALAPPDATA%\\chat-viewer\\archive.sqlite3. Журналов и телеметрии нет — всё локально.",
    },
    {
      q: "Не открывается фото/видео после перемещения папки экспорта",
      a: "Так как приложение ссылается на файлы по путям из исходной папки, после перемещения пути ломаются. Импортируй чат заново из нового расположения.",
    },
    {
      q: "В групповом чате все сообщения слева, а мои должны справа",
      a: "В групповом чате Telegram приложение по умолчанию не знает, кто «ты» — поэтому все сообщения отображаются слева. Нажми «Указать мой ID» в шапке чата, впиши свой from_id (его можно найти в файле result.json рядом с любым твоим сообщением, выглядит как user123456789) — после этого все твои сообщения переедут вправо.",
    },
    {
      q: "Анимированные стикеры не воспроизводятся",
      a: "Они должны работать — .tgs это gzip+Lottie, приложение разжимает и проигрывает анимацию через lottie-web. Если стикер показался статичным — возможно это не .tgs а обычная картинка, всё ок.",
    },
  ],
};

export default function InstructionsModal({ onClose }) {
  const { t, lang } = useLang();
  const items = FAQ[lang] || FAQ.en;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{t("modal.title")}</h2>
          <button className="modal-close" onClick={onClose} title={t("modal.close")}>
            ×
          </button>
        </div>
        <div className="modal-body">
          {items.map((item, i) => (
            <div key={i} className="faq-item">
              <div className="faq-q">{item.q}</div>
              <div className="faq-a">{item.a}</div>
            </div>
          ))}
          <div className="faq-footer">
            <button className="faq-ok" onClick={onClose}>
              {t("modal.ok")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
