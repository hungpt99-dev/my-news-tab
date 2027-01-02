import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { I18nContext, createTranslator } from "./i18n";
import { loadPrefs } from "./storage/prefsStorage";
import "./styles/global.css";

const prefs = loadPrefs();
const language = prefs.language;

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <I18nContext.Provider value={{ language, region: prefs.region, t: createTranslator(language) }}>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </I18nContext.Provider>
  </React.StrictMode>,
);
