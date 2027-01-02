import { useCallback, useEffect, useMemo, useState } from "react";
import { AIContext } from "./ai/AIContext";
import { getProvider } from "./ai/providers";
import { DEFAULT_AI_SETTINGS, loadAISettings, type AISettings } from "./ai/settings";
import { requestOriginPermission } from "./ai/http";
import type { KeyedProviderId } from "./ai/types";
import { FeedView } from "./components/FeedView";
import { Onboarding, type OnboardingChoice } from "./components/Onboarding";
import { SavedView } from "./components/SavedView";
import { SettingsView } from "./components/SettingsView";
import { Sidebar } from "./components/Sidebar";
import { TopicEditor, type TopicInput } from "./components/TopicEditor";
import { TopicsView } from "./components/TopicsView";
import { TopBar } from "./components/TopBar";
import { I18nContext, createTranslator, type Language } from "./i18n";
import { randomBackground } from "./services/backgrounds";
import { packOriginsForRegion } from "./sources/packs";
import {
  defaultNewsLanguages,
  loadBackgroundImage,
  loadPrefs,
  saveBackgroundImage,
  savePrefs,
  type Prefs,
} from "./storage/prefsStorage";
import { addTopic, deleteTopic, updateTopic } from "./storage/readerStore";
import type { TopicFeed } from "./types/news";

const FONT_ZOOM: Record<Prefs["fontScale"], string> = {
  small: "0.9",
  medium: "1",
  large: "1.18",
};

export default function App() {
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs());
  const [aiSettings, setAiSettings] = useState<AISettings>(DEFAULT_AI_SETTINGS);
  const [aiReady, setAiReady] = useState(false);
  const [background, setBackground] = useState<string>(() => {
    const stored = loadBackgroundImage();
    const url = stored ?? randomBackground();
    if (!stored) saveBackgroundImage(url);
    return url;
  });
  const [view, setView] = useState("feed");
  const [refreshToken, setRefreshToken] = useState(0);
  const [topicEditorOpen, setTopicEditorOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<TopicFeed | null>(null);

  // Load stored AI provider/model/key flags (key material is read only at call time).
  useEffect(() => {
    let active = true;
    loadAISettings()
      .then((loaded) => {
        if (active) setAiSettings(loaded);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // A provider is "ready" with a stored key, or on-device Chrome AI for the current language.
  useEffect(() => {
    let active = true;
    const provider = getProvider(aiSettings.provider);
    const run = async () => {
      const ok = provider.requiresKey
        ? Boolean(aiSettings.hasKey[provider.id as KeyedProviderId])
        : provider.isAvailable
          ? await provider.isAvailable(prefs.language)
          : false;
      if (active) setAiReady(ok);
    };
    void run();
    return () => {
      active = false;
    };
  }, [aiSettings, prefs.language]);

  useEffect(() => {
    const style = document.body.style;
    style.backgroundImage = `linear-gradient(rgba(14, 18, 23, 0.88), rgba(14, 18, 23, 0.95)), url("${background}")`;
    style.backgroundSize = "cover";
    style.backgroundPosition = "center";
  }, [background]);

  useEffect(() => {
    document.body.style.zoom = FONT_ZOOM[prefs.fontScale];
  }, [prefs.fontScale]);

  useEffect(() => {
    document.documentElement.lang = prefs.language;
  }, [prefs.language]);

  const updatePrefs = useCallback((patch: Partial<Prefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefs(next);
      return next;
    });
  }, []);

  const handleOnboardingComplete = useCallback(
    (choice: OnboardingChoice) => {
      const now = Date.now();
      choice.topics.forEach((topic, i) => {
        addTopic({
          id: crypto.randomUUID(),
          title: topic.title,
          query: topic.query,
          language: choice.language,
          region: choice.region,
          createdAt: now + i,
        });
      });
      updatePrefs({
        language: choice.language,
        region: choice.region,
        newsLanguages: defaultNewsLanguages(choice.language, choice.region),
        onboarded: true,
      });
    },
    [updatePrefs],
  );

  const openNewTopic = useCallback(() => {
    setEditingTopic(null);
    setTopicEditorOpen(true);
  }, []);

  const openEditTopic = useCallback((feed: TopicFeed) => {
    setEditingTopic(feed);
    setTopicEditorOpen(true);
  }, []);

  const closeTopicEditor = useCallback(() => {
    setTopicEditorOpen(false);
    setEditingTopic(null);
  }, []);

  const handleSaveTopic = useCallback(
    (input: TopicInput) => {
      if (editingTopic) {
        updateTopic(editingTopic.id, { title: input.title, query: input.query });
      } else {
        addTopic({
          id: crypto.randomUUID(),
          title: input.title,
          query: input.query,
          language: prefs.newsLanguages[0] ?? prefs.language,
          region: prefs.region,
          createdAt: Date.now(),
        });
      }
      closeTopicEditor();
    },
    [editingTopic, closeTopicEditor, prefs.language, prefs.region],
  );

  const handleRemoveTopic = useCallback((id: string) => {
    deleteTopic(id);
  }, []);

  const refreshAll = useCallback(() => {
    // Keeps cached articles visible; each feed refreshes in place.
    setRefreshToken((n) => n + 1);
  }, []);

  const changeBackground = useCallback(() => {
    setBackground((prev) => {
      const url = randomBackground(prev);
      saveBackgroundImage(url);
      return url;
    });
  }, []);

  const t = useMemo(() => createTranslator(prefs.language), [prefs.language]);
  const i18nValue = useMemo(
    () => ({
      language: prefs.language,
      region: prefs.region,
      newsLanguages: prefs.newsLanguages,
      setLanguage: (language: Language) => updatePrefs({ language }),
      t,
    }),
    [prefs.language, prefs.region, prefs.newsLanguages, t, updatePrefs],
  );
  const aiValue = useMemo(
    () => ({ settings: aiSettings, ready: aiReady, setSettings: setAiSettings }),
    [aiSettings, aiReady],
  );

  return (
    <I18nContext.Provider value={i18nValue}>
      <AIContext.Provider value={aiValue}>
        {!prefs.onboarded ? (
          <Onboarding
            initialLanguage={prefs.language}
            initialRegion={prefs.region}
            onComplete={handleOnboardingComplete}
          />
        ) : (
          <div className="app-shell">
            <Sidebar active={view} onSelect={setView} />
            <div className="app-main">
              <TopBar
                language={prefs.language}
                region={prefs.region}
                onLanguage={(language) => updatePrefs({ language })}
                onRegion={(region) => {
                  void requestOriginPermission(packOriginsForRegion(region));
                  updatePrefs({ region });
                }}
                onNewTopic={openNewTopic}
                onRefreshAll={refreshAll}
              />
              <div className="app-content">
                {view === "feed" && (
                  <FeedView
                    prefs={prefs}
                    refreshToken={refreshToken}
                    onNewTopic={openNewTopic}
                    onEditTopic={openEditTopic}
                    onDeleteTopic={handleRemoveTopic}
                    onOpenSettings={() => setView("settings")}
                  />
                )}
                {view === "topics" && (
                  <TopicsView
                    onNewTopic={openNewTopic}
                    onEdit={openEditTopic}
                    onDelete={handleRemoveTopic}
                    refreshToken={refreshToken}
                  />
                )}
                {view === "saved" && <SavedView onGoFeed={() => setView("feed")} />}
                {view === "settings" && <SettingsView prefs={prefs} onUpdatePrefs={updatePrefs} />}
              </div>
              <footer className="profile-bar">
                <button className="profile-bar-btn" type="button" onClick={() => setView("settings")}>
                  {t("nav.settings")}
                </button>
                <button className="profile-bar-btn" type="button" onClick={changeBackground}>
                  {t("app.changeBackground")}
                </button>
              </footer>
            </div>
          </div>
        )}

        {topicEditorOpen && (
          <TopicEditor initial={editingTopic} onSave={handleSaveTopic} onClose={closeTopicEditor} />
        )}
      </AIContext.Provider>
    </I18nContext.Provider>
  );
}
