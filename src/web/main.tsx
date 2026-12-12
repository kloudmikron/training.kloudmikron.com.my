import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { initInstall } from "./pwa.ts";
import { savedTheme, syncThemeColor } from "./theme.ts";
import "./styles.css";

initInstall();
syncThemeColor(savedTheme());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
