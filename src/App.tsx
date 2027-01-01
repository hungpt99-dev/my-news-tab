import { useCallback, useEffect, useRef, useState } from "react";
import { Dashboard } from "./components/Dashboard";
import { NewsFeed } from "./components/NewsFeed";
import { Sidebar } from "./components/Sidebar";
import { SavedView } from "./components/SavedView";
import { SearchView } from "./components/SearchView";
import { SettingsView } from "./components/SettingsView";
import { TopBar } from "./components/TopBar";
import { TopicEditor, type TopicInput } from "./components/TopicEditor";
import { TopicsView } from "./components/TopicsView";
import { ProfileBar } from "./components/ProfileBar";
import { ProfilePicker } from "./components/ProfilePicker";
import { randomBackground } from "./services/backgrounds";
import { aiClient } from "./services/aiClient";
import {
  buildVietnameseNewsConfig,
  isVietnamesePrompt,
  parsePrompt,
} from "./services/intentParser";
import {
  defaultCity,
  getProfile,
  seedWidgets,
  type ProfileId,
} from "./services/presets";
import { loadApiKeys, saveApiKeys, type ApiKeys } from "./storage/apiKeyStorage";
import {
  loadActiveProfile,
  loadLocalCity,
  loadProfileWidgets,
  saveActiveProfile,
  saveLocalCity,
  saveProfileWidgets,
  type ProfileWidgets,
} from "./storage/profileStorage";
import {
  loadBackgroundImage,
  loadPrefs,
  saveBackgroundImage,
  savePrefs,
  type Prefs,
} from "./storage/prefsStorage";
import {
  addTopic,
  deleteTopic,
  updateTopic,
  useTopicFeeds,
} from "./storage/readerStore";
import { markAllCachesStale } from "./storage/tabStorage";
import type { TopicFeed } from "./types/tab";
import type { GenericMapping, WidgetConfig } from "./types/widget";

const FONT_ZOOM: Record<Prefs["fontScale"], string> = {
  small: "0.85",
  medium: "1",
  large: "1.18",
};

/** Ensure the active profile has a seeded widget list, seeding from preset if not. */
function ensureSeeded(map: ProfileWidgets, id: ProfileId, city: string): ProfileWidgets {
  if (map[id]) return map;
  return { ...map, [id]: seedWidgets(id, { city }) };
}

export default function App() {
  const [apiKeys, setApiKeys] = useState<ApiKeys>(() => loadApiKeys());
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs());
  const [city, setCity] = useState<string>(() => loadLocalCity() || defaultCity());

  const [activeProfile, setActiveProfile] = useState<ProfileId>(() => loadActiveProfile() ?? "custom");
  const [profileWidgets, setProfileWidgets] = useState<ProfileWidgets>(() => {
    const initialActive = loadActiveProfile() ?? "custom";
    const seeded = ensureSeeded(loadProfileWidgets(), initialActive, loadLocalCity() || defaultCity());
    saveProfileWidgets(seeded);
    return seeded;
  });

  const [background, setBackground] = useState<string | null>(() => loadBackgroundImage());
  const [parsing, setParsing] = useState(false);
  const [hasOpenAiKey, setHasOpenAiKey] = useState(false);
  const [promptNotice, setPromptNotice] = useState<string | null>(null);
  const [settingsPrefill, setSettingsPrefill] = useState<string | undefined>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [view, setView] = useState("feed");
  const [searchQuery, setSearchQuery] = useState("");
  const [refreshToken, setRefreshToken] = useState(0);

  const [topicEditorOpen, setTopicEditorOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<TopicFeed | null>(null);
  const topicFeeds = useTopicFeeds();

  const widgets = profileWidgets[activeProfile] ?? [];

  useEffect(() => {
    // The old server-side rate-limit device id is no longer used.
    try {
      localStorage.removeItem("smart-homepage.deviceId.v1");
    } catch {
      /* ignore */
    }
    let alive = true;
    void aiClient.keyStatus().then((result) => {
      if (!alive || !result.ok) return;
      setHasOpenAiKey(result.data.hasKey);
    });
    return () => {
      alive = false;
    };
  }, []);

  // --- background: paint the stored image instantly, then rotate to a fresh one
  useEffect(() => {
    const style = document.body.style;
    if (background) {
      style.backgroundImage = `linear-gradient(rgba(14, 18, 23, 0.88), rgba(14, 18, 23, 0.95)), url("${background}")`;
      style.backgroundSize = "cover";
      style.backgroundPosition = "center";
    } else {
      style.backgroundImage = "";
    }
  }, [background]);

  useEffect(() => {
    document.body.style.zoom = FONT_ZOOM[prefs.fontScale];
  }, [prefs.fontScale]);

  // Keep the current background in a ref so reroll can avoid an immediate repeat.
  const bgRef = useRef(background);
  bgRef.current = background;

  const rerollBackground = useCallback((profile: ProfileId) => {
    const url = randomBackground(profile, bgRef.current ?? undefined);
    setBackground(url);
    saveBackgroundImage(url);
  }, []);

  // Rotate the background once per new-tab load for the active profile's theme.
  const rotatedRef = useRef(false);
  useEffect(() => {
    if (rotatedRef.current) return;
    rotatedRef.current = true;
    rerollBackground(activeProfile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- widget mutations operate on the active profile's list
  const setActiveWidgets = useCallback(
    (updater: (prev: WidgetConfig[]) => WidgetConfig[]) => {
      setProfileWidgets((prev) => {
        const next = { ...prev, [activeProfile]: updater(prev[activeProfile] ?? []) };
        saveProfileWidgets(next);
        return next;
      });
    },
    [activeProfile],
  );

  const addWidget = useCallback(
    async (prompt: string) => {
      // Pure Vietnamese news request: route straight to Vietnamese sources, no key needed.
      const compound = /\b(?:and|also)\b|&|,|;/i.test(prompt);
      if (isVietnamesePrompt(prompt) && !compound) {
        setPromptNotice(null);
        setActiveWidgets((prev) => [...prev, buildVietnameseNewsConfig(prompt)]);
        return;
      }

      let keyAvailable = hasOpenAiKey;
      if (!keyAvailable) {
        const status = await aiClient.keyStatus();
        keyAvailable = status.ok && status.data.hasKey;
        setHasOpenAiKey(keyAvailable);
      }
      if (!keyAvailable) {
        setPromptNotice(null);
        return;
      }

      setParsing(true);
      setPromptNotice(null);
      try {
        const configs = await parsePrompt(prompt, Object.keys(apiKeys));
        const first = configs[0];
        if (first?.type === "unsupported" && first.params.reason) {
          setPromptNotice(first.params.reason);
        }
        setActiveWidgets((prev) => [...prev, ...configs]);
      } finally {
        setParsing(false);
      }
    },
    [apiKeys, hasOpenAiKey, setActiveWidgets],
  );

  const removeWidget = useCallback(
    (id: string) => setActiveWidgets((prev) => prev.filter((w) => w.id !== id)),
    [setActiveWidgets],
  );

  const reorderWidgets = useCallback(
    (fromId: string, toId: string) => {
      setActiveWidgets((prev) => {
        const from = prev.findIndex((w) => w.id === fromId);
        const to = prev.findIndex((w) => w.id === toId);
        if (from < 0 || to < 0 || from === to) return prev;
        const next = [...prev];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        return next;
      });
    },
    [setActiveWidgets],
  );

  const handleMappingResolved = useCallback(
    (id: string, mapping: GenericMapping) =>
      setActiveWidgets((prev) =>
        prev.map((w) =>
          w.id === id && w.type === "generic" ? { ...w, params: { ...w.params, mapping } } : w,
        ),
      ),
    [setActiveWidgets],
  );

  // Merge a params patch into a widget (used by interactive widgets, e.g. the
  // watchlist editing its symbols). Persists via setActiveWidgets.
  const updateWidgetParams = useCallback(
    (id: string, patch: Record<string, unknown>) =>
      setActiveWidgets((prev) =>
        prev.map((w) => (w.id === id ? ({ ...w, params: { ...w.params, ...patch } } as WidgetConfig) : w)),
      ),
    [setActiveWidgets],
  );

  // --- profile switching
  const selectProfile = useCallback(
    (id: ProfileId, pickedCity?: string) => {
      const useCity = pickedCity ?? city;
      if (pickedCity && id === "local") {
        setCity(pickedCity);
        saveLocalCity(pickedCity);
      }
      setProfileWidgets((prev) => {
        // Seed if unseen; for Local, (re)seed whenever a city is explicitly chosen.
        const needsSeed = !prev[id] || (id === "local" && !!pickedCity);
        const next = needsSeed ? { ...prev, [id]: seedWidgets(id, { city: useCity }) } : prev;
        if (needsSeed) saveProfileWidgets(next);
        return next;
      });
      setActiveProfile(id);
      saveActiveProfile(id);
      setPickerOpen(false);
      rerollBackground(id);
    },
    [city, rerollBackground],
  );

  const resetProfile = useCallback(() => {
    const fresh = seedWidgets(activeProfile, { city });
    setProfileWidgets((prev) => {
      const next = { ...prev, [activeProfile]: fresh };
      saveProfileWidgets(next);
      return next;
    });
  }, [activeProfile, city]);

  // --- settings / keys / prefs
  const handleSaveKeys = useCallback((keys: ApiKeys) => {
    setApiKeys(keys);
    saveApiKeys(keys);
  }, []);

  const updatePrefs = useCallback((patch: Partial<Prefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefs(next);
      return next;
    });
  }, []);

  const openSettings = useCallback((prefill?: string) => {
    setSettingsPrefill(prefill);
    setView("settings");
  }, []);

  const openAiSettings = useCallback(() => {
    setSettingsPrefill(undefined);
    setView("settings");
  }, []);

  const handleOpenAiKeyChange = useCallback((saved: boolean) => {
    setHasOpenAiKey(saved);
    setPromptNotice(null);
  }, []);

  // --- topics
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
        updateTopic(editingTopic.id, input);
      } else {
        addTopic({
          id: crypto.randomUUID(),
          createdAt: Date.now(),
          ...input,
        });
      }
      closeTopicEditor();
    },
    [editingTopic, closeTopicEditor],
  );

  const refreshAll = useCallback(() => {
    // Mark existing cache entries stale (instead of deleting them) so every
    // mounted widget bypasses TTL while offline refetches can still fall back
    // to the previous copy.
    markAllCachesStale();
    setRefreshToken((n) => n + 1);
  }, []);

  const handleRemoveTopic = useCallback((id: string) => {
    deleteTopic(id);
  }, []);

  return (
    <div className="app-shell">
      <Sidebar
        active={view}
        onSelect={(next) => {
          if (next !== "settings") setSettingsPrefill(undefined);
          setView(next);
        }}
      />
      <div className="app-main">
        <TopBar
          search={searchQuery}
          onSearch={setSearchQuery}
          onNewTopic={openNewTopic}
          onRefreshAll={refreshAll}
        />
        <div className="app-content">
          {searchQuery.trim() ? (
            <SearchView query={searchQuery} onClear={() => setSearchQuery("")} />
          ) : view === "saved" ? (
            <SavedView onGoFeed={() => setView("feed")} />
          ) : view === "topics" ? (
            <TopicsView
              apiKeys={apiKeys}
              onNewTopic={openNewTopic}
              onEdit={openEditTopic}
              onDelete={handleRemoveTopic}
              refreshToken={refreshToken}
            />
          ) : view === "settings" ? (
            <SettingsView
              apiKeys={apiKeys}
              prefs={prefs}
              prefillName={settingsPrefill}
              openAiKeySaved={hasOpenAiKey}
              onOpenAiKeyChange={handleOpenAiKeyChange}
              onSaveKeys={handleSaveKeys}
              onUpdatePrefs={updatePrefs}
            />
          ) : (
            <>
              <Dashboard
                widgets={widgets}
                apiKeys={apiKeys}
                parsing={parsing}
                clockPrefs={{ hour12: prefs.hour12, timeZone: prefs.timeZone }}
                profileName={getProfile(activeProfile).name}
                onPrompt={addWidget}
                onRemove={removeWidget}
                onMappingResolved={handleMappingResolved}
                onUpdateParams={updateWidgetParams}
                onOpenSettings={openSettings}
                onOpenAiSettings={openAiSettings}
                hasOpenAiKey={hasOpenAiKey}
                promptNotice={promptNotice}
                onNewTopic={openNewTopic}
                onChangeProfile={() => setPickerOpen(true)}
                refreshToken={refreshToken}
                onReorder={reorderWidgets}
              />
              {view === "feed" && topicFeeds.length > 0 && (
                <section className="feed-topics" aria-label="Topic feeds">
                  <h2 className="section-title">Your topics</h2>
                  {topicFeeds.map((feed) => (
                    <NewsFeed
                      key={feed.id}
                      feed={feed}
                      apiKeys={apiKeys}
                      onEdit={openEditTopic}
                      onDelete={handleRemoveTopic}
                      onNewTopic={openNewTopic}
                      refreshToken={refreshToken}
                    />
                  ))}
                </section>
              )}
            </>
          )}
        </div>
      </div>

      <ProfileBar
        onOpenSettings={() => openSettings()}
        onChangeBackground={() => rerollBackground(activeProfile)}
        onChangeProfile={() => setPickerOpen(true)}
        onResetProfile={resetProfile}
      />

      {topicEditorOpen && (
        <TopicEditor
          initial={editingTopic}
          onSave={handleSaveTopic}
          onClose={closeTopicEditor}
        />
      )}

      {pickerOpen && (
        <ProfilePicker
          activeProfile={activeProfile}
          defaultCity={city}
          onSelect={selectProfile}
          onClose={() => setPickerOpen(false)}
        />
      )}

    </div>
  );
}
