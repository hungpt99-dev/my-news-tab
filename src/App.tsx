import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AIContext } from "./ai/AIContext";
import { getProvider } from "./ai/providers";
import { DEFAULT_AI_SETTINGS, loadAISettings, type AISettings } from "./ai/settings";
import { requestOriginPermission } from "./ai/http";
import type { KeyedProviderId } from "./ai/types";
import { AppHeader } from "./components/AppHeader";
import { CommandPalette, type Command } from "./components/CommandPalette";
import { FeedView } from "./components/FeedView";
import { Onboarding, type OnboardingChoice } from "./components/Onboarding";
import { SavedView } from "./components/SavedView";
import { SettingsView } from "./components/SettingsView";
import { Sidebar } from "./components/Sidebar";
import { TopicEditor, type TopicInput } from "./components/TopicEditor";
import { TopicsView } from "./components/TopicsView";
import { I18nContext, createTranslator, type Language } from "./i18n";
import { DEFAULT_BACKGROUND } from "./services/backgrounds";
import {
  deleteUploadedBackground,
  loadUploadedBackground,
  resizeImageFile,
  saveUploadedBackground,
} from "./services/backgroundStore";
import { isSafeMode, sanitizeCustomCss } from "./settings/customCss";
import type { Prefs, SettingsCategory } from "./settings/schema";
import { matchesShortcut } from "./settings/shortcuts";
import { contrastTextFor } from "./settings/themes";
import { packOriginsForRegion } from "./sources/packs";
import { defaultNewsLanguages, loadPrefs, savePrefs } from "./storage/prefsStorage";
import { addTopic, deleteTopic, updateTopic } from "./storage/readerStore";
import type { TopicFeed } from "./types/news";

/** Root font size scaling; all layout sizes use rem so the whole UI scales. */
const ROOT_FONT_PX: Record<Prefs["fontScale"], string> = {
  small: "14px",
  medium: "16px",
  large: "18px",
};

export default function App() {
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs());
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const [storageError, setStorageError] = useState(false);
  const [aiSettings, setAiSettings] = useState<AISettings>(DEFAULT_AI_SETTINGS);
  const [aiReady, setAiReady] = useState(false);
  const [uploadedBackgroundUrl, setUploadedBackgroundUrl] = useState<string | null>(null);
  const [backgroundVersion, setBackgroundVersion] = useState(0);
  const [view, setView] = useState("feed");
  const [settingsCategory, setSettingsCategory] = useState<SettingsCategory>("all");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [topicEditorOpen, setTopicEditorOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<TopicFeed | null>(null);
  const safeMode = useMemo(() => isSafeMode(), []);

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
    document.documentElement.lang = prefs.language;
  }, [prefs.language]);

  useEffect(() => {
    document.documentElement.style.fontSize = ROOT_FONT_PX[prefs.fontScale];
  }, [prefs.fontScale]);

  // Apply appearance settings (theme, colors, density, view, background vars, custom CSS).
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = prefs.theme;
    root.dataset.view = prefs.view;
    root.dataset.density = prefs.density;
    root.dataset.gridColumns = String(prefs.gridColumns);
    root.style.setProperty("--font-base", `var(--font-${prefs.fontFamily})`);
    root.style.setProperty("--content-width", `${prefs.contentWidth}px`);
    root.style.setProperty("--card-radius", `${prefs.radius}px`);

    const setOrRemove = (prop: string, value: string) => {
      if (value) root.style.setProperty(prop, value);
      else root.style.removeProperty(prop);
    };
    setOrRemove("--color-bg", prefs.customColors.background);
    setOrRemove("--color-surface", prefs.customColors.surface);
    setOrRemove("--color-text", prefs.customColors.text);
    setOrRemove("--color-text-strong", prefs.customColors.text);
    setOrRemove("--color-accent", prefs.customColors.accent);
    if (prefs.customColors.accent) {
      root.style.setProperty("--color-accent-contrast", contrastTextFor(prefs.customColors.accent));
    } else {
      root.style.removeProperty("--color-accent-contrast");
    }

    const bg = prefs.background;
    root.style.setProperty("--bg-blur", bg.type === "color" ? "0px" : `${bg.blur}px`);
    root.style.setProperty("--bg-dim", bg.type === "color" ? "0" : String(bg.dim / 100));

    let styleEl = document.getElementById("mynews-custom-css") as HTMLStyleElement | null;
    if (safeMode || !prefs.customCss.trim()) {
      if (styleEl) styleEl.textContent = "";
    } else {
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = "mynews-custom-css";
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = sanitizeCustomCss(prefs.customCss);
    }
  }, [
    prefs.theme,
    prefs.customColors,
    prefs.density,
    prefs.gridColumns,
    prefs.fontFamily,
    prefs.contentWidth,
    prefs.radius,
    prefs.background,
    prefs.customCss,
    prefs.view,
    safeMode,
  ]);

  // Load the uploaded background blob from IndexedDB when selected.
  useEffect(() => {
    if (prefs.background.type !== "image") {
      setUploadedBackgroundUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    void loadUploadedBackground()
      .then((url) => {
        if (cancelled) {
          if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
          return;
        }
        if (url?.startsWith("blob:")) objectUrl = url;
        setUploadedBackgroundUrl(url);
      })
      .catch(() => {
        if (!cancelled) setUploadedBackgroundUrl(null);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [prefs.background.type, backgroundVersion]);

  const updatePrefs = useCallback((patch: Partial<Prefs>) => {
    const next = { ...prefsRef.current, ...patch };
    prefsRef.current = next;
    setPrefs(next);
    setStorageError(!savePrefs(next));
  }, []);

  const handleOnboardingComplete = useCallback(
    (choice: OnboardingChoice) => {
      const now = Date.now();
      choice.topics.forEach((topic, i) => {
        addTopic({
          id: crypto.randomUUID(),
          title: topic.title,
          query: topic.query,
          ...(topic.topicId ? { topicId: topic.topicId } : {}),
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
          language: prefsRef.current.newsLanguages[0] ?? prefsRef.current.language,
          region: prefsRef.current.region,
          createdAt: Date.now(),
        });
      }
      closeTopicEditor();
    },
    [editingTopic, closeTopicEditor],
  );

  const handleRemoveTopic = useCallback((id: string) => {
    deleteTopic(id);
  }, []);

  const refreshAll = useCallback(() => {
    // Keeps cached articles visible; each feed refreshes in place.
    setRefreshToken((n) => n + 1);
  }, []);

  const handleRegion = useCallback(
    (region: string) => {
      void requestOriginPermission(packOriginsForRegion(region));
      updatePrefs({ region });
    },
    [updatePrefs],
  );

  const handleUploadBackground = useCallback(
    async (file: File): Promise<boolean> => {
      try {
        const blob = await resizeImageFile(file);
        const saved = await saveUploadedBackground(blob);
        if (!saved) return false;
        updatePrefs({
          background: { ...prefsRef.current.background, type: "image", value: "uploaded" },
        });
        setBackgroundVersion((n) => n + 1);
        return true;
      } catch {
        return false;
      }
    },
    [updatePrefs],
  );

  const handleRemoveUploadedBackground = useCallback(async (): Promise<boolean> => {
    await deleteUploadedBackground();
    updatePrefs({
      background: { ...prefsRef.current.background, type: "builtin", value: DEFAULT_BACKGROUND },
    });
    setBackgroundVersion((n) => n + 1);
    return true;
  }, [updatePrefs]);

  const focusSearch = useCallback(() => {
    if (!prefsRef.current.showSearch) return;
    setView("feed");
    window.setTimeout(() => {
      (document.getElementById("news-search-input") as HTMLInputElement | null)?.focus();
    }, 0);
  }, []);

  const toggleTheme = useCallback(() => {
    updatePrefs({ theme: prefsRef.current.theme === "light" ? "dark" : "light" });
  }, [updatePrefs]);

  const t = useMemo(() => createTranslator(prefs.language), [prefs.language]);

  const commands = useMemo<Command[]>(
    () => [
      { id: "feed", label: t("palette.goFeed"), run: () => setView("feed") },
      { id: "topics", label: t("palette.goTopics"), run: () => setView("topics") },
      { id: "saved", label: t("palette.goSaved"), run: () => setView("saved") },
      { id: "settings", label: t("palette.goSettings"), run: () => setView("settings") },
      { id: "new-topic", label: t("palette.newTopic"), run: openNewTopic },
      { id: "refresh", label: t("palette.refreshAll"), run: refreshAll },
      { id: "search", label: t("palette.focusSearch"), run: focusSearch },
      { id: "theme", label: t("palette.toggleTheme"), run: toggleTheme },
      {
        id: "appearance",
        label: t("palette.openAppearance"),
        run: () => {
          setSettingsCategory("appearance");
          setView("settings");
        },
      },
      {
        id: "shortcuts",
        label: t("palette.openShortcuts"),
        run: () => {
          setSettingsCategory("shortcuts");
          setView("settings");
        },
      },
    ],
    [t, openNewTopic, refreshAll, focusSearch, toggleTheme],
  );

  // Global keyboard shortcuts (editable in Settings; command palette always available).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!prefs.onboarded) return;
      if (matchesShortcut(event, prefs.shortcuts.commandPalette)) {
        event.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (paletteOpen || topicEditorOpen) return;
      const target = event.target as HTMLElement | null;
      const editable = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable),
      );
      if (editable) return;
      if (matchesShortcut(event, prefs.shortcuts.focusSearch)) {
        event.preventDefault();
        focusSearch();
        return;
      }
      if (matchesShortcut(event, prefs.shortcuts.newTopic)) {
        event.preventDefault();
        openNewTopic();
        return;
      }
      if (matchesShortcut(event, prefs.shortcuts.refreshAll)) {
        event.preventDefault();
        refreshAll();
        return;
      }
      const nav: [string, string][] = [
        [prefs.shortcuts.goFeed, "feed"],
        [prefs.shortcuts.goTopics, "topics"],
        [prefs.shortcuts.goSaved, "saved"],
        [prefs.shortcuts.goSettings, "settings"],
      ];
      for (const [shortcut, destination] of nav) {
        if (matchesShortcut(event, shortcut)) {
          event.preventDefault();
          setView(destination);
          return;
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    prefs.onboarded,
    prefs.shortcuts,
    paletteOpen,
    topicEditorOpen,
    focusSearch,
    openNewTopic,
    refreshAll,
  ]);

  const i18nValue = useMemo(
    () => ({
      language: prefs.language,
      region: prefs.region,
      newsLanguages: prefs.newsLanguages,
      loadImages: prefs.loadImages,
      richPreviews: prefs.richPreviews,
      setLanguage: (language: Language) => updatePrefs({ language }),
      t,
    }),
    [prefs.language, prefs.region, prefs.newsLanguages, prefs.loadImages, prefs.richPreviews, t, updatePrefs],
  );
  const aiValue = useMemo(
    () => ({ settings: aiSettings, ready: aiReady, setSettings: setAiSettings }),
    [aiSettings, aiReady],
  );

  const backgroundImage =
    prefs.background.type === "builtin"
      ? prefs.background.value
      : prefs.background.type === "image"
        ? uploadedBackgroundUrl
        : null;
  const backgroundStyle: CSSProperties = {};
  if (backgroundImage) backgroundStyle.backgroundImage = `url("${backgroundImage.replace(/"/g, "%22")}")`;
  if (prefs.background.type === "color") backgroundStyle.backgroundColor = prefs.background.value;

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
          <div
            className={`app-shell ${prefs.sidebarPosition === "right" ? "sidebar-right" : ""} ${
              prefs.sidebarCollapsed ? "sidebar-collapsed" : ""
            }`}
          >
            <div className="app-background" aria-hidden style={backgroundStyle} />
            <Sidebar
              active={view}
              onSelect={setView}
              collapsed={prefs.sidebarCollapsed}
              position={prefs.sidebarPosition}
            />
            <div className="app-main">
              <div className="app-container">
                {prefs.showHeader && (
                  <AppHeader
                    hour12={prefs.hour12}
                    timeZone={prefs.timeZone}
                    onNewTopic={openNewTopic}
                    onRefreshAll={refreshAll}
                  />
                )}
                {storageError && (
                  <p className="app-storage-error" role="alert">
                    {t("settings.storageFull")}
                  </p>
                )}
                {view === "feed" && (
                  <FeedView
                    refreshToken={refreshToken}
                    showSearch={prefs.showSearch}
                    onEditTopic={openEditTopic}
                    onDeleteTopic={handleRemoveTopic}
                    onOpenSettings={() => setView("settings")}
                  />
                )}
                {view === "topics" && (
                  <TopicsView
                    onEdit={openEditTopic}
                    onDelete={handleRemoveTopic}
                    refreshToken={refreshToken}
                  />
                )}
                {view === "saved" && <SavedView onGoFeed={() => setView("feed")} />}
                {view === "settings" && (
                  <SettingsView
                    prefs={prefs}
                    onUpdatePrefs={updatePrefs}
                    onRegionChange={handleRegion}
                    backgroundUrl={uploadedBackgroundUrl}
                    onUploadBackground={handleUploadBackground}
                    onRemoveUploadedBackground={handleRemoveUploadedBackground}
                    safeMode={safeMode}
                    category={settingsCategory}
                    onCategoryChange={setSettingsCategory}
                  />
                )}
              </div>
            </div>
            <CommandPalette open={paletteOpen} commands={commands} onClose={() => setPaletteOpen(false)} />
          </div>
        )}

        {topicEditorOpen && (
          <TopicEditor initial={editingTopic} onSave={handleSaveTopic} onClose={closeTopicEditor} />
        )}
      </AIContext.Provider>
    </I18nContext.Provider>
  );
}
