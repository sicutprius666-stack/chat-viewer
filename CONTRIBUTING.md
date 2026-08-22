# Contributing to ChatViewer

Thanks for taking the time. This is a small, focused app — the bar for changes is "does it make reading an archived conversation better".

## Ground rule: no real chat data

Never attach real exports, screenshots of private conversations, or database files to an issue or PR. If you need to demonstrate a parsing bug, hand-craft a minimal export with fake names and messages.

## Development setup

You need **Node 18+** and the **Rust toolchain**, plus the Tauri v1 prerequisites for Windows (Visual Studio C++ Build Tools and WebView2, which ships with Windows 11).

```bash
git clone https://github.com/GhostCorpTech/chat-viewer.git
cd chat-viewer
npm install
npm run tauri dev
```

If you only want to poke at the UI and would rather not install Rust, run the browser mock instead:

```bash
npm run preview
```

This starts Vite with `MOCK=1`, which aliases the Tauri API to `src/mocks/tauri.js` and serves fixture data. The Rust backend is not involved, so anything touching import, deletion or `.tgs` decoding will not be exercised.

## Project layout

```
src/                       React frontend
  App.jsx                  top-level state, theme, chat selection
  components/
    Sidebar.jsx            chat list, import, search, theme toggle
    ChatView.jsx           message timeline, pagination, lightbox
    MessageBubble.jsx      single message, context menu, forwarded label
    InstructionsModal.jsx  first-run FAQ
  i18n.jsx                 EN/RU strings, language detection and the t() helper
  mocks/tauri.js           browser-only stub used by `npm run preview`
src-tauri/                 Rust backend
  src/main.rs              Tauri commands
  src/parser.rs            Telegram result.json parser
  src/parser_whatsapp.rs   WhatsApp .txt parser
  src/db.rs                SQLite schema and queries
```

## Before opening a PR

- `npm run build` must pass.
- Run `cargo fmt` inside `src-tauri/` and take a look at `cargo clippy` output. CI reports both but does not block on them.
- Keep the diff to one concern. Parser changes in particular are much easier to review on their own.
- Match the surrounding style — the codebase is deliberately plain React with no state library and plain `rusqlite` with no ORM.

## Adding support for another export format

The two parsers are independent and both produce the same shape: a chat name plus a list of messages with `direction`, `sender_name`, `text`, `media_type`, `media_path` and a Unix `date`. A new format means a new `parser_*.rs` module, a new Tauri command in `main.rs`, and an entry in the import menu in `Sidebar.jsx`. Nothing in `db.rs` should need to change.

## Releasing (maintainers)

1. Bump the version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json` — all three must match.
2. Tag and push:
   ```bash
   git tag v0.3.0
   git push origin v0.3.0
   ```
3. The **Release** workflow builds the NSIS installer and publishes it to GitHub Releases.
