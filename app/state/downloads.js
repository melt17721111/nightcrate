// ../pub-game-store/native/state/downloads.js
// reconstructed from the esbuild bundle in eboot.bin

import { getGame } from './catalog.js';
import { archiveAccount } from './archive-account.js';
import { driveName, driveShortName } from './drive-names.js';
import { createDownloadQueue } from './download-queue.js';
import { createSourceResolver } from './download-sources.js';
import { createMockDownloadQueue } from './mock-download-queue.js';
import { consoleRoots } from './roots.js';
import { createShadowMountProbe } from './shadowmount.js';
import { createPkgHelper } from './pkg-helper.js';
import { Archives, BrowserCapture, DownloadFormats, Downloads, FileSystem, Http, Linking, Notifications, Packages, Platform, Power } from '@ps5-react/core';
import { titleDir } from './state-dir.js';
import { STORE_FOLDER } from './store-folder.js';
import { storeFormats } from './store-formats.js';
import { serviceAvailable,serviceClient,createServiceQueue } from './remote-service.js';

  var instance;
  var mocked = () => Platform.OS !== "ps5" && FileSystem.exists(`${FileSystem.dataDir}/overdrive/mock-downloads`);
  var stateDir = Platform.OS === "ps5" ? `${titleDir()}/queue` : void 0;
  var downloadQueue = () => instance ?? (instance = serviceAvailable() ? createServiceQueue(serviceClient()) : mocked() ? createMockDownloadQueue() : createDownloadQueue({
    fs: FileSystem,
    archives: Archives,
    downloads: Downloads,
    http: Http,
    // In Nightcrate's own folder on each drive, and a link in the folder picked for it (link-folder.js).
    formats: storeFormats,
    storeFolder: STORE_FOLDER,
    // Each file waits, once down, for the user to install it or keep it (download-queue.js decide).
    askAfter: true,
    dataDir: FileSystem.dataDir,
    stateDir,
    platform: Platform.OS,
    background: Platform.isHeadless===true,
    notifications: Notifications,
    power: Power,
    linking: Linking,
    // A download resolves its own host's link; no debrid service stands in between in this store.
    sources: createSourceResolver({ http: Http }),
    packages: Packages,
    // On the PS5 the console's Downloads take a package from the helper payload, which outlives the app.
    helper: Platform.OS === "ps5" && typeof Packages.startHelper === "function" ? createPkgHelper({ packages: Packages, http: Http, fs: FileSystem, dir: "/data/ps5-react/PPSA99427/queue", log: "/data/ps5-react/PPSA99427/pkg-helper.log" }) : null,
    browserCapture: BrowserCapture,
    releasesOf: (id) => getGame(id)?.releases || [],
    archiveAuth: archiveAccount
  }));
  var shadowMountUp = Platform.OS === "ps5" ? createShadowMountProbe({ http: Http, now: Date.now }) : async () => true;
  function freeBytes(root2) {
    try {
      return FileSystem.diskUsage(root2).free;
    } catch {
      return null;
    }
  }
  function storageRoots() {
    if (Platform.OS !== "ps5") return [FileSystem.dataDir];
    return consoleRoots(() => FileSystem.mounts());
  }

export { downloadQueue, driveName, driveShortName, freeBytes, shadowMountUp, storageRoots };
