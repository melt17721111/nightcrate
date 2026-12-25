// Where a pasted link is saved, and what happens to the file once it is down (the folder picker,
// downloads/FolderPicker.jsx). Not every file a link names is something the console installs: a
// payload, a save, a video or a zip of loose files is kept as it is, by default in Nightcrate's
// files folder on the drive (store-folder.js), where it is easy to find.
//
// The folder is any folder on a storage drive. The drive stays the download's root, which the queue
// checks for free space and identity; the folder is only where the file (and what it unzips to) goes.

import { STORE_FOLDER, extractedFolder, filesFolder } from './store-folder.js';

  // The file name is at most 220 bytes (download-formats.js), and the console's paths at most 1024.
  var MAX_FOLDER = 760;
  var MAX_NAME = 80;
  var ARCHIVES = ["zip", "rar", "7z", "tar", "tar.gz", "tgz", "tar.bz2", "tar.xz", "tar.zst"];
  var IMAGES = ["ffpkg", "exfat", "ffpfs", "ffpfsc"];
  var AFTER = ["keep", "unzip", "install"];

  var badPart = (part) => part === "" || part === "." || part === "..";

  // What a file is, by the format its name declares (link-download.js formatOf).
  function kindOf(format) {
    const type = String(format || "").toLowerCase();
    if (type === "pkg" || type === "fpkg") return "package";
    if (ARCHIVES.includes(type)) return "archive";
    if (IMAGES.includes(type)) return "image";
    return "file";
  }

  // What the picker offers for a kind of file, the default first. A package installs. An archive
  // (zip, 7z, rar, tar) unzips and what it holds installs, as Overdrive did: its packages install,
  // its game images and game folders go where ShadowMount looks, and anything else stays where it
  // unzipped. Anything else is kept as it is unless the user asks for more; a file of no known kind
  // can still turn out to be a package or an archive once its first bytes are read, so "install"
  // stays offered.
  function choicesFor(format) {
    const kind = kindOf(format);
    if (kind === "package") return ["install", "keep"];
    if (kind === "archive") return ["install", "unzip", "keep"];
    return ["keep", "install"];
  }

  // The storage drive a folder is on: the longest root it sits in.
  function rootOf(folder, roots) {
    const path = String(folder ?? "");
    return [...roots].filter((root2) => path === root2 || path.startsWith(`${root2}/`)).sort((a, b) => b.length - a.length)[0] ?? null;
  }

  // A folder the user picked, checked before anything is written there: absolute, on a drive, with
  // no empty, "." or ".." part and no control character.
  function checkFolder(folder, roots) {
    const path = String(folder ?? "").replace(/\/+$/, "");
    const refused = new Error("Pick a folder on one of the console's drives.");
    if (!path.startsWith("/") || path.length > MAX_FOLDER || /[\x00-\x1f\\]/.test(path)) throw refused;
    if (path.split("/").slice(1).some(badPart)) throw refused;
    const root2 = rootOf(path, roots);
    if (!root2) throw refused;
    return { folder: path, root: root2 };
  }

  // The name of a folder made in the picker: one path part, trimmed, never hidden or empty.
  function folderNameInput(value) {
    const name = String(value ?? "").trim();
    if (!name || name.length > MAX_NAME || name.startsWith(".") || /[\x00-\x1f/\\:*?"<>|]/.test(name)) throw new Error("That name can't be used for a folder.");
    return name;
  }

  // The folder above, never above the drive itself.
  function parentOf(folder, roots) {
    const root2 = rootOf(folder, roots);
    if (!root2 || folder === root2) return null;
    return folder.slice(0, folder.lastIndexOf("/")) || root2;
  }

  // The folders inside one, hidden ones left out (the extractor stages in ".ps5-react-…" folders),
  // sorted by name.
  function subfolders(fs, folder, limit = 500) {
    const entries = fs.readDir(folder);
    return entries.filter((entry2) => entry2.isDirectory && !entry2.name.startsWith(".")).map((entry2) => entry2.name)
      .sort((a, b) => a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0).slice(0, limit);
  }

  // The download formats' plan for a release (ps5-react download-formats.js), moved into the folder
  // its link was saved to. The plan's next action follows what the user chose:
  //   keep     the file stays as it downloaded: nothing is unzipped or installed
  //   unzip    an archive unzips into the folder, and nothing in it is installed
  //   install  as the catalog's downloads: a package installs, an archive unzips and its packages install
  //   ask      Nightcrate asks once the file is down (download-queue.js decide): until then it waits as a kept one
  // A game image installs only from the drive's homebrew folder, where ShadowMount looks for it, so
  // one to install keeps that plan. A release with no folder, or one outside its drive, keeps it too.
  function inFolder(planned, release, root2) {
    const folder = release?.saveTo;
    if (typeof folder !== "string" || !folder.startsWith(`${root2}/`) && folder !== root2) return planned;
    if (folder.split("/").slice(1).some(badPart)) return planned;
    const after = release.after === "ask" ? "keep" : AFTER.includes(release.after) ? release.after : "install";
    if (planned.nextAction === "shadowmount" && after === "install") return planned;
    const name = planned.destination.slice(planned.directory.length + 1);
    const nextAction = after === "keep" || after === "unzip" && planned.nextAction !== "extraction-required" ? "downloaded" : planned.nextAction;
    return { ...planned, directory: folder, destination: `${folder}/${name}`, nextAction };
  }

  // The framework plans downloads in the drive's "downloads" folder, Overdrive's; this store's go in
  // its own (store-folder.js), so neither app ever writes, finds or deletes the other's files.
  function rerooted(planned, root2) {
    const drive = root2.replace(/\/+$/, "");
    const from = `${drive}/downloads/`, to = `${drive}/${STORE_FOLDER}/`;
    if (!planned.destination.startsWith(from)) return planned;
    return { ...planned, directory: to + planned.directory.slice(from.length), destination: to + planned.destination.slice(from.length) };
  }

  // DownloadFormats as the app uses it: each plan in Nightcrate's folder, then in its link's own.
  function folderFormats(formats) {
    return Object.freeze({
      ...formats,
      artifact: (release, root2) => inFolder(rerooted(formats.artifact(release, root2), root2), release, root2),
      detected: (release, root2, kind) => inFolder(rerooted(formats.detected(release, root2, kind), root2), release, root2)
    });
  }

export { AFTER, STORE_FOLDER, checkFolder, choicesFor, extractedFolder, filesFolder, folderFormats, folderNameInput, inFolder, kindOf, parentOf, rerooted, rootOf, subfolders };
