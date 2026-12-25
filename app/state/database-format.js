// A homebrew database: one JSON file, hosted anywhere, that lists apps and their downloads, the way
// the community catalog behind the Homebrew section does (homebrew.js). Pasting its link puts its
// apps in the Homebrew section, each with its own page and download (databases.js). It is the
// my-apps.json format (README, "Your own homebrew database"), so one file serves both:
//
//   { "name": "My homebrew",
//     "apps": [ { "title": "My Tool", "version": "1.2", "kind": "tool", "cover": "https://…/icon.png",
//                 "about": ["What it does."],
//                 "downloads": [ { "url": "https://archive.org/download/my-homebrew/tool.zip" } ] } ] }
//
// An Archive.org item works as one too: each file uploaded to it is an app of its own, unless the item
// holds a nightcrate.json, which is then its database. Nothing here reads the network or the disk.

import { fileName, fileNameOf, formatOf, linkId } from './link-download.js';
import { AFTER } from './link-folder.js';

  var MAX_APPS = 2000;
  var MAX_DOWNLOADS = 16;
  var KINDS = ["app", "game", "tool"];
  var NIGHTCRATE_JSON = "nightcrate.json";
  var TITLE_ID = /^[A-Z]{4}\d{5}$/;
  var SHA256 = /^[0-9a-f]{64}$/i;
  var DATE = /^\d{4}-\d{2}-\d{2}$/;
  var ITEM = /^https?:\/\/(?:www\.)?archive\.org\/(?:details|download)\/([^/?#]+)\/?(?:[?#].*)?$/i;
  // Archive.org's own files beside an item's uploads: its metadata, thumbnails and torrents.
  var OWN_FILE = /(?:_meta\.xml|_meta\.sqlite|_files\.xml|_reviews\.xml|_archive\.torrent|__ia_thumb\.jpg|\.torrent)$/i;

  var isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
  var first = (value) => Array.isArray(value) ? value[0] : value;
  var text = (value, max) => typeof value === "string" ? value.replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, max) : "";
  var texts = (value, count, max) => (Array.isArray(value) ? value : typeof value === "string" ? [value] : []).map((item) => text(item, max)).filter(Boolean).slice(0, count);
  var slug = (value) => text(typeof value === "number" ? String(value) : value, 120).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

  // An address the console can fetch: http or https, a host, a path, and no space or backslash.
  function web(value) {
    if (typeof value !== "string" || value.length > 4096 || /[\s\\]/.test(value)) return null;
    return /^https?:\/\/[a-z0-9.-]+(?::\d{1,5})?\//i.test(value) ? value : null;
  }

  // The Archive.org item a link names, by its identifier: an item's page or its download listing,
  // never one of its files.
  function archiveItem(value) {
    const found = ITEM.exec(String(value ?? "").trim());
    if (!found) return null;
    try {
      return decodeURIComponent(found[1]);
    } catch {
      return null;
    }
  }

  // A link pasted to add a database rather than to download a file: an Archive.org item, or a .json file.
  function isDatabaseLink(value) {
    const link = String(value ?? "").trim();
    if (archiveItem(link)) return true;
    return Boolean(web(link)) && /\.json$/i.test(link.split(/[?#]/)[0]);
  }

  function providerOf(url) {
    const host = /^https?:\/\/([^/:?#]+)/i.exec(url)?.[1]?.toLowerCase().replace(/^www\./, "") ?? "";
    if (host === "archive.org" || host.endsWith(".archive.org")) return "archive.org";
    if (["github.com", "objects.githubusercontent.com", "raw.githubusercontent.com"].includes(host)) return "GitHub";
    return host || "link";
  }

  // A folder on the drive the user picks, written relative to it: "payloads" or "homebrew/tools".
  // One that climbs out ("..") or names a drive is left out, and the file waits in Nightcrate's own.
  function folder(value) {
    const path = text(value, 300);
    if (!path || path.startsWith("/")) return "";
    const parts = path.replace(/\/+$/, "").split("/");
    if (parts.some((part) => !part || part === "." || part === ".." || /[\\:*?"<>|]/.test(part))) return "";
    return parts.join("/");
  }

  // One download of an app, as a catalog release (download-queue.js): a link the user's own database
  // gave, so the queue treats it as theirs (`link`), with the SHA-256 it is checked against when one is given.
  function download(raw, app, index) {
    if (!isRecord(raw)) return null;
    const url = web(raw.url);
    if (!url) return null;
    const name = fileName(text(raw.filename, 200)) || fileNameOf(url) || `${app.key}-${index + 1}`;
    const version = text(raw.version, 60) || app.version;
    const size = Number(raw.sizeBytes ?? raw.size);
    const place = folder(raw.folder);
    const password = typeof raw.archivePassword === "string" && raw.archivePassword.length <= 200 ? raw.archivePassword : null;
    return {
      id: `r${linkId(`${app.key}|${url}`)}`,
      url,
      filename: name,
      format: formatOf(name),
      label: text(raw.label, 120) || (version ? `Version ${version}` : name),
      ...version ? { version } : {},
      sizeBytes: Number.isSafeInteger(size) && size > 0 ? size : 0,
      provider: providerOf(url),
      requiresBrowser: false,
      flow: "direct",
      health: "ok",
      source: "database",
      link: true,
      ...typeof raw.sha256 === "string" && SHA256.test(raw.sha256) ? { sha256: raw.sha256.toLowerCase() } : {},
      ...place ? { folder: place } : {},
      ...AFTER.includes(raw.after) ? { after: raw.after } : {},
      ...password !== null ? { archivePassword: password } : {}
    };
  }

  // An app of the database, checked and trimmed: a title is all it needs. Its key, unique in the
  // database, comes from its id or its title, so its page and favorite outlive an edit of the file.
  function appOf(raw, index, seen) {
    if (!isRecord(raw)) return null;
    const title = text(raw.title ?? raw.name, 200);
    if (!title) return null;
    const base = slug(raw.id) || slug(title) || `app-${index + 1}`;
    let key = base;
    for (let count = 2; seen.has(key); count++) key = `${base}-${count}`;
    seen.add(key);
    const version = text(raw.version, 60);
    const app = { key, version };
    const listed = Array.isArray(raw.downloads) ? raw.downloads : raw.url ? [raw] : [];
    const downloads = listed.slice(0, MAX_DOWNLOADS).map((item, position) => download(item, app, position)).filter(Boolean);
    const titleId = [raw.titleId, raw.id].find((value) => typeof value === "string" && TITLE_ID.test(value)) ?? "";
    return {
      key,
      title,
      version,
      titleId,
      developer: text(raw.developer ?? raw.author, 120),
      kind: KINDS.includes(raw.kind) ? raw.kind : "app",
      category: text(raw.category, 40),
      genres: texts(raw.genres, 8, 60),
      cover: web(raw.cover ?? raw.icon),
      summary: text(raw.summary ?? raw.description, 600),
      about: texts(raw.about, 32, 4e3),
      shots: texts(raw.screenshots, 16, 4096).map(web).filter(Boolean),
      releaseDate: DATE.test(raw.releaseDate ?? "") ? raw.releaseDate : "",
      license: text(raw.license, 60),
      downloads
    };
  }

  function hostOf(url) {
    return /^https?:\/\/([^/:?#]+)/i.exec(String(url ?? ""))?.[1]?.replace(/^www\./i, "") ?? "";
  }

  // A database file as Nightcrate keeps it: its name and its apps. A list alone, with no name, is a
  // database too. One with no app that has a title is refused, with why.
  function parseDatabase(document, url) {
    const list = Array.isArray(document) ? document : isRecord(document) && Array.isArray(document.apps) ? document.apps : null;
    if (!list) throw new Error('This file is not a homebrew database: it has no "apps" list.');
    const seen = new Set();
    const apps = list.slice(0, MAX_APPS).map((raw, index) => appOf(raw, index, seen)).filter(Boolean);
    if (!apps.length) throw new Error("This database lists no app with a title.");
    const name = text(isRecord(document) ? document.name ?? document.title : "", 60) || hostOf(url) || "Database";
    return { name, apps };
  }

  // An Archive.org item read as a database (archive.org/metadata/<identifier>): every file uploaded to
  // it is an app, named after the file, with the item's picture, maker and date.
  function itemDatabase(metadata, identifier) {
    if (!isRecord(metadata) || !Array.isArray(metadata.files) || !metadata.files.length) throw new Error("Archive.org lists no files for this item. Check the link.");
    const info = isRecord(metadata.metadata) ? metadata.metadata : {};
    const item = encodeURIComponent(identifier);
    const cover = `https://archive.org/services/img/${item}`;
    const developer = text(first(info.creator), 120);
    const date = text(first(info.date), 10);
    const files = metadata.files.filter((file) => isRecord(file) && typeof file.name === "string" && file.source === "original" && !OWN_FILE.test(file.name) && !file.name.startsWith("history/"));
    if (!files.length) throw new Error("This Archive.org item holds no files of its own yet.");
    const apps = files.map((file) => {
      const name = file.name.slice(file.name.lastIndexOf("/") + 1);
      return {
        id: file.name,
        title: name.replace(/\.[a-z0-9]{1,8}$/i, "") || name,
        developer,
        cover,
        ...DATE.test(date) ? { releaseDate: date } : {},
        downloads: [{ url: `https://archive.org/download/${item}/${file.name.split("/").map(encodeURIComponent).join("/")}`, filename: name, sizeBytes: Number(file.size) }]
      };
    });
    return parseDatabase({ name: text(first(info.title), 60) || identifier, apps }, "https://archive.org/");
  }

  // Whether an Archive.org item holds its own database file, which then lists its apps.
  var holdsDatabase = (metadata) => isRecord(metadata) && Array.isArray(metadata.files) && metadata.files.some((file) => isRecord(file) && file.name === NIGHTCRATE_JSON);

export { NIGHTCRATE_JSON, archiveItem, holdsDatabase, isDatabaseLink, itemDatabase, parseDatabase, providerOf, slug };
