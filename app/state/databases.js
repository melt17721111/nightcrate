// The homebrew databases the user added by their link (database-format.js), each kept on disk with its
// apps, so the Homebrew section lists them at once and offline; each is read again once a launch.
// Their apps join the community catalog's there (homebrew.js), shaped as its entries are, so their
// pages, downloads and favorites are the same; an app's id is "db-", its database's key and its own.

import { FileSystem, Http } from '@ps5-react/core';
import { isRecord, readJSON } from './read-json.js';
import { stateDir } from './state-dir.js';
import { NIGHTCRATE_JSON, archiveItem, holdsDatabase, itemDatabase, parseDatabase, slug } from './database-format.js';
import { linkId } from './link-download.js';

  var DIR = stateDir();
  var FILE = `${DIR}/databases.json`;
  var PREFIX = "db-";
  var MAX_DATABASES = 16;
  // The most of a response the console's network.request reads (ps5-react native/shared/network_api.cpp):
  // a request asking for more is refused before anything is sent.
  var MAX_BYTES = 4 * 1024 * 1024;

  var usable = (item) => isRecord(item) && typeof item.key === "string" && typeof item.url === "string" && typeof item.name === "string" && Array.isArray(item.apps);
  var saved = readJSON(FileSystem, FILE, null, (value) => isRecord(value) && Array.isArray(value.databases), (message) => console.log(`[databases] ${message}`));
  var list = (saved?.databases ?? []).filter(usable).slice(0, MAX_DATABASES);

  // An app as the Homebrew section and the game page read it (homebrew.js toEntry).
  function entryOf(database, app) {
    const size = app.downloads.reduce((most, item) => Math.max(most, item.sizeBytes || 0), 0);
    return {
      id: `${PREFIX}${database.key}-${app.key}`,
      titleId: app.titleId || void 0,
      title: app.title,
      platform: "ps5",
      platforms: ["ps5"],
      providers: [...new Set(app.downloads.map((item) => item.provider.toLowerCase()))],
      direct: true,
      developer: app.developer,
      publisher: app.developer,
      releaseDate: app.releaseDate,
      year: app.releaseDate ? Number(app.releaseDate.slice(0, 4)) : null,
      genres: app.genres.length ? app.genres : app.category ? [app.category] : [],
      features: [],
      recommendations: 0,
      metacritic: null,
      sizeGb: size ? size / 1e9 : null,
      art: { cover: app.cover, square: true },
      hasDownloads: app.downloads.length > 0,
      releases: app.downloads.map((item) => ({ ...item })),
      about: app.about.length ? app.about : app.summary ? [app.summary] : [],
      shots: app.shots.map((url) => ({ url, thumb: url })),
      shortDescription: app.summary,
      homebrew: {
        kind: app.kind,
        category: slug(app.category),
        version: app.version,
        format: app.downloads[0]?.format ?? "",
        size: size || null,
        license: app.license,
        database: database.key
      }
    };
  }

  var entries = [];
  var byId = /* @__PURE__ */ new Map();
  function rebuild() {
    entries = list.flatMap((database) => database.apps.map((app) => entryOf(database, app)));
    byId = new Map(entries.map((entry2) => [entry2.id, entry2]));
  }
  rebuild();
  var listeners = /* @__PURE__ */ new Set();
  function changed() {
    rebuild();
    try {
      FileSystem.mkdir(DIR, { recursive: true });
      FileSystem.writeFile(`${FILE}.tmp`, JSON.stringify({ format: 1, databases: list }));
      FileSystem.rename(`${FILE}.tmp`, FILE);
    } catch (error2) {
      console.log(`[databases] not saved: ${error2.message}`);
    }
    listeners.forEach((listener) => listener());
  }

  async function getJSON(url) {
    let response;
    try {
      response = await Http.request(url, { headers: { Accept: "application/json", "User-Agent": "Nightcrate" }, maxBytes: MAX_BYTES });
    } catch (error2) {
      if (/exceeds maxBytes/i.test(String(error2?.message))) throw new Error("This list is over 4 MB, the most the console reads at once. Split it into smaller databases or archive.org items.");
      throw error2;
    }
    if (!response.ok) throw new Error(`The link answered HTTP ${response.status}. Check that it opens in a browser.`);
    try {
      return await response.json();
    } catch {
      throw new Error("The link did not return JSON. Paste the link to the database file itself (on GitHub, its Raw link).");
    }
  }

  // A database by its link: an Archive.org item lists its files (or holds a nightcrate.json), any other
  // link is the database file itself.
  async function readDatabase(url) {
    const item = archiveItem(url);
    if (!item) return parseDatabase(await getJSON(url), url);
    const metadata = await getJSON(`https://archive.org/metadata/${encodeURIComponent(item)}`);
    if (holdsDatabase(metadata)) return parseDatabase(await getJSON(`https://archive.org/download/${encodeURIComponent(item)}/${NIGHTCRATE_JSON}`), url);
    return itemDatabase(metadata, item);
  }

  // The same item or file, however its link was written, is one database.
  function keyOf(url) {
    const item = archiveItem(url);
    return linkId(item ? `archive.org/${item.toLowerCase()}` : url.replace(/[?#].*$/, ""));
  }

  function linkOf(value) {
    const url = String(value ?? "").trim().split(/\s+/).filter((part) => /^https?:\/\//i.test(part)).at(-1) ?? "";
    if (!url || url.length > 4096 || /\\/.test(url)) throw new Error("Paste the database's http(s) link.");
    return url;
  }

  /** Adds the database a link names, or reads one already added again; throws with why when it can't be read. */
  async function addDatabase(value) {
    const url = linkOf(value);
    const key = keyOf(url);
    if (!list.some((item) => item.key === key) && list.length >= MAX_DATABASES) throw new Error(`Nightcrate keeps at most ${MAX_DATABASES} databases. Remove one first.`);
    const database = await readDatabase(url);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const existing = list.find((item) => item.key === key);
    const record = { key, url, name: database.name, added: existing?.added ?? now, checked: now, apps: database.apps };
    list = existing ? list.map((item) => item.key === key ? record : item) : [...list, record];
    changed();
    console.log(`[databases] ${record.name}: ${record.apps.length} apps from ${url}`);
    return { key, name: record.name, count: record.apps.length };
  }

  function removeDatabase(key) {
    list = list.filter((item) => item.key !== key);
    changed();
  }

  /** Reads one database again; throws with why, and keeps what was listed, when it can't be read. */
  async function refreshDatabase(key) {
    const database = list.find((item) => item.key === key);
    if (!database) return;
    const fresh = await readDatabase(database.url);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    list = list.map((item) => item.key === key ? { ...item, name: fresh.name, apps: fresh.apps, checked: now } : item);
    changed();
  }

  // Each database once a launch, one after the other; one that can't be read keeps its last list.
  var refreshing = null;
  function refreshDatabases() {
    if (refreshing) return refreshing;
    refreshing = (async () => {
      for (const { key, name } of list) {
        try {
          await refreshDatabase(key);
        } catch (error2) {
          console.log(`[databases] ${name} not read again: ${error2.message}`);
        }
      }
    })();
    return refreshing;
  }

  var databaseApps = () => entries;
  var getDatabaseApp = (id) => byId.get(id);
  var isDatabaseId = (id) => typeof id === "string" && id.startsWith(PREFIX);
  var databaseList = () => list.map(({ key, url, name, apps, checked }) => ({ key, url, name, count: apps.length, checked }));
  function subscribeDatabases(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

export { addDatabase, databaseApps, databaseList, getDatabaseApp, isDatabaseId, refreshDatabase, refreshDatabases, removeDatabase, subscribeDatabases };
