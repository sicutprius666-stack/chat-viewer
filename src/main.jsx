import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";

// Suppress the built-in WebView2 context menu so only our own right-click
// menus (delete message / delete chat) appear. Tauri v1 has no config option
// for this. React's own onContextMenu handlers run first, on the way up
// through #root, so they still open their menus; this listener only stops the
// native one behind them. Left enabled in dev so "Inspect element" stays
// reachable.
if (import.meta.env.PROD) {
  document.addEventListener("contextmenu", (e) => e.preventDefault());
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
