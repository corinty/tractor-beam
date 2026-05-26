import {
  Action,
  ActionPanel,
  Alert,
  Color,
  Icon,
  List,
  LocalStorage,
  PopToRootType,
  Toast,
  closeMainWindow,
  confirmAlert,
  getPreferenceValues,
  openExtensionPreferences,
  showToast,
} from "@raycast/api";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { useEffect, useMemo, useState } from "react";

const DEFAULT_BEAM_PATH =
  "/Users/corinty/src/github.com/corinty/tractor-beam/bin/beam";
const CACHE_KEY = "tractorBeam.entries.v1";
const HOME = process.env.HOME || "/Users/corinty";
const CLI_PATH = [
  `${HOME}/.local/state/tec/profiles/base/current/global/bin`,
  `${HOME}/.local/state/tec/toolchain/user_profile/bin`,
  `${HOME}/bin`,
  "/opt/homebrew/bin",
  "/opt/homebrew/sbin",
  "/usr/local/bin",
  "/usr/bin",
  "/bin",
  "/usr/sbin",
  "/sbin",
  process.env.PATH,
]
  .filter((value): value is string => Boolean(value))
  .join(":");

interface Preferences {
  beamPath?: string;
}

type EntryType = "aero" | "chrome-window" | "chrome";

interface Entry {
  id: string;
  type: EntryType;
  app: string;
  title?: string;
  url?: string;
  active?: boolean;
  chromeWindowId?: string | number;
}

interface EntrySection {
  id: string;
  title: string;
  subtitle?: string;
  entries: Entry[];
}

function getBeamPath() {
  const preferences = getPreferenceValues<Preferences>();
  return (
    preferences.beamPath?.trim() || process.env.BEAM_BIN || DEFAULT_BEAM_PATH
  );
}

function runBeam(args: string[]) {
  const beamPath = getBeamPath();

  return new Promise<string>((resolve, reject) => {
    execFile(
      beamPath,
      args,
      {
        encoding: "utf8",
        maxBuffer: 1024 * 1024 * 10,
        timeout: 30_000,
        env: {
          ...process.env,
          PATH: CLI_PATH,
        },
      },
      (error, stdout, stderr) => {
        if (error) {
          const detail = stderr.trim() || error.message;
          reject(new Error(`${beamPath} ${args.join(" ")} failed: ${detail}`));
          return;
        }

        resolve(stdout);
      },
    );
  });
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function getTitle(entry: Entry) {
  return entry.title?.trim() || "Untitled";
}

function getKindLabel(entry: Entry) {
  if (entry.type === "chrome") {
    return "Chrome Tab";
  }

  if (entry.type === "chrome-window") {
    return "Chrome Window";
  }

  return "Window";
}

function getSubtitle(entry: Entry) {
  const parts = [entry.app, getKindLabel(entry)];

  if (entry.type === "chrome" && entry.url) {
    try {
      parts.push(new URL(entry.url).hostname);
    } catch {
      parts.push(entry.url);
    }
  }

  return parts.filter(Boolean).join(" · ");
}

function getFaviconUrl(url: string) {
  try {
    const parsed = new URL(url);

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return undefined;
    }

    return `https://www.google.com/s2/favicons?sz=64&domain_url=${encodeURIComponent(parsed.origin)}`;
  } catch {
    return undefined;
  }
}

const appPathCache = new Map<string, string | undefined>();

function getAppPath(appName: string) {
  if (appPathCache.has(appName)) {
    return appPathCache.get(appName);
  }

  const appPaths = [
    `/Applications/${appName}.app`,
    `/Applications/Utilities/${appName}.app`,
    `${HOME}/Applications/${appName}.app`,
    `/System/Applications/${appName}.app`,
    `/System/Applications/Utilities/${appName}.app`,
    `/System/Library/CoreServices/${appName}.app`,
  ];

  const appPath = appPaths.find((candidate) => existsSync(candidate));
  appPathCache.set(appName, appPath);
  return appPath;
}

function getIcon(entry: Entry) {
  if (entry.type === "chrome") {
    const faviconUrl = entry.url ? getFaviconUrl(entry.url) : undefined;

    if (faviconUrl) {
      return { source: faviconUrl, fallback: Icon.Globe };
    }

    return { source: Icon.Globe, tintColor: Color.Blue };
  }

  if (entry.type === "chrome-window") {
    return { source: Icon.Window, tintColor: Color.Green };
  }

  const appPath = getAppPath(entry.app);

  if (appPath) {
    return { fileIcon: appPath };
  }

  return { source: Icon.AppWindow, tintColor: Color.Purple };
}

function getKeywords(entry: Entry) {
  return [
    entry.app,
    entry.id,
    entry.title,
    entry.url,
    getKindLabel(entry),
  ].filter((value): value is string => Boolean(value));
}

function getChromeWindowKey(entry: Entry) {
  if (entry.type === "aero") {
    return undefined;
  }

  if (entry.chromeWindowId) {
    return String(entry.chromeWindowId);
  }

  return entry.id.split(":")[2] || entry.id;
}

function groupEntries(entries: Entry[]) {
  const appEntries: Entry[] = [];
  const chromeSections = new Map<string, EntrySection>();

  for (const entry of entries) {
    const chromeWindowKey = getChromeWindowKey(entry);

    if (!chromeWindowKey) {
      appEntries.push(entry);
      continue;
    }

    const section = chromeSections.get(chromeWindowKey) || {
      id: `chrome-${chromeWindowKey}`,
      title: "Chrome Window",
      subtitle: "Google Chrome",
      entries: [],
    };

    if (entry.type === "chrome-window") {
      section.title = getTitle(entry);
    } else {
      section.entries.push(entry);
    }

    chromeSections.set(chromeWindowKey, section);
  }

  const sections: EntrySection[] = [];

  if (appEntries.length > 0) {
    sections.push({
      id: "windows",
      title: "Windows",
      subtitle: `${appEntries.length} apps`,
      entries: appEntries,
    });
  }

  sections.push(
    ...[...chromeSections.values()].filter(
      (section) => section.entries.length > 0,
    ),
  );

  return sections;
}

function filterClosedEntries(entries: Entry[], closedEntry: Entry) {
  if (closedEntry.type === "chrome-window") {
    const [, , chromeWindowId] = closedEntry.id.split(":");
    return entries.filter((entry) => !entry.id.includes(`:${chromeWindowId}`));
  }

  return entries.filter((entry) => entry.id !== closedEntry.id);
}

function parseEntries(value: string) {
  const parsed = JSON.parse(value) as Entry[];

  if (!Array.isArray(parsed)) {
    throw new Error("beam list --json did not return an array");
  }

  return parsed;
}

async function loadCachedEntries() {
  const cachedEntries = await LocalStorage.getItem<string>(CACHE_KEY);

  if (!cachedEntries) {
    return [];
  }

  return parseEntries(cachedEntries);
}

async function loadEntries() {
  return parseEntries(await runBeam(["list", "--json"]));
}

export default function Command() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();

  const sections = useMemo(() => groupEntries(entries), [entries]);

  async function refresh(
    showSuccess = false,
    showLoading = entries.length === 0,
  ) {
    if (showLoading) {
      setIsLoading(true);
    }

    setError(undefined);

    try {
      const nextEntries = await loadEntries();
      setEntries(nextEntries);
      await LocalStorage.setItem(CACHE_KEY, JSON.stringify(nextEntries));

      if (showSuccess) {
        await showToast({
          style: Toast.Style.Success,
          title: "Tractor Beam refreshed",
        });
      }
    } catch (loadError) {
      const message = getErrorMessage(loadError);
      setError(message);
      await showToast({
        style: Toast.Style.Failure,
        title: "Could not load Tractor Beam",
        message,
      });
    } finally {
      setIsLoading(false);
    }
  }

  async function runEntryAction(
    action: "summon" | "raise" | "close",
    entry: Entry,
  ) {
    if (action === "summon" || action === "raise") {
      await closeMainWindow({
        clearRootSearch: true,
        popToRootType: PopToRootType.Immediate,
      });

      try {
        await runBeam([action, entry.id]);
      } catch (actionError) {
        await showToast({
          style: Toast.Style.Failure,
          title: `${action === "summon" ? "Summon" : "Raise"} failed`,
          message: getErrorMessage(actionError),
        });
      }

      return;
    }

    const toast = await showToast({
      style: Toast.Style.Animated,
      title: `Close ${getTitle(entry)}`,
    });

    try {
      await runBeam([action, entry.id]);
      toast.style = Toast.Style.Success;
      toast.title = `Closed ${getTitle(entry)}`;
      setEntries((currentEntries) => {
        const nextEntries = filterClosedEntries(currentEntries, entry);
        void LocalStorage.setItem(CACHE_KEY, JSON.stringify(nextEntries));
        return nextEntries;
      });
    } catch (actionError) {
      toast.style = Toast.Style.Failure;
      toast.title = "Close failed";
      toast.message = getErrorMessage(actionError);
    }
  }

  async function closeEntry(entry: Entry) {
    const confirmed = await confirmAlert({
      icon: Icon.Trash,
      title: `Close ${getTitle(entry)}?`,
      message: `This will close the selected ${getKindLabel(entry).toLowerCase()} via Tractor Beam.`,
      primaryAction: {
        title: "Close",
        style: Alert.ActionStyle.Destructive,
      },
    });

    if (confirmed) {
      await runEntryAction("close", entry);
    }
  }

  useEffect(() => {
    async function hydrate() {
      let hasCachedEntries = false;

      try {
        const cachedEntries = await loadCachedEntries();
        hasCachedEntries = cachedEntries.length > 0;

        if (hasCachedEntries) {
          setEntries(cachedEntries);
          setIsLoading(false);
        }
      } catch {
        await LocalStorage.removeItem(CACHE_KEY);
      }

      await refresh(false, !hasCachedEntries);
    }

    void hydrate();
  }, []);

  return (
    <List
      isLoading={isLoading}
      searchBarPlaceholder="Search windows and Chrome tabs to summon here"
    >
      {error ? (
        <List.EmptyView
          icon={Icon.ExclamationMark}
          title="Could not load Tractor Beam entries"
          description={error}
          actions={
            <ActionPanel>
              <Action
                title="Refresh"
                icon={Icon.ArrowClockwise}
                onAction={() => void refresh()}
              />
              <Action
                title="Open Extension Preferences"
                icon={Icon.Gear}
                onAction={openExtensionPreferences}
              />
            </ActionPanel>
          }
        />
      ) : null}

      {sections.map((section) => (
        <List.Section
          key={section.id}
          title={section.title}
          subtitle={section.subtitle}
        >
          {section.entries.map((entry) => (
            <List.Item
              key={entry.id}
              icon={getIcon(entry)}
              title={getTitle(entry)}
              subtitle={getSubtitle(entry)}
              keywords={getKeywords(entry)}
              accessories={[
                { text: getKindLabel(entry) },
                ...(entry.active ? [{ text: "Active" }] : []),
              ]}
              actions={
                <ActionPanel>
                  <Action
                    title="Summon Here"
                    icon={Icon.ArrowRight}
                    onAction={() => void runEntryAction("summon", entry)}
                  />
                  <Action
                    title="Raise in Place"
                    icon={Icon.AppWindow}
                    shortcut={{ modifiers: ["cmd"], key: "return" }}
                    onAction={() => void runEntryAction("raise", entry)}
                  />
                  <Action
                    title="Close"
                    icon={Icon.Trash}
                    style={Action.Style.Destructive}
                    shortcut={{ modifiers: ["cmd"], key: "backspace" }}
                    onAction={() => void closeEntry(entry)}
                  />
                  <Action
                    title="Refresh"
                    icon={Icon.ArrowClockwise}
                    shortcut={{ modifiers: ["cmd"], key: "r" }}
                    onAction={() => void refresh(true)}
                  />
                  <Action.CopyToClipboard
                    title="Copy Entry ID"
                    content={entry.id}
                    shortcut={{ modifiers: ["cmd", "shift"], key: "c" }}
                  />
                  {entry.url ? (
                    <Action.OpenInBrowser
                      title="Open URL in Browser"
                      url={entry.url}
                    />
                  ) : null}
                  <Action
                    title="Open Extension Preferences"
                    icon={Icon.Gear}
                    onAction={openExtensionPreferences}
                  />
                </ActionPanel>
              }
            />
          ))}
        </List.Section>
      ))}
    </List>
  );
}
