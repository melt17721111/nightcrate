// Picking a file on archive.org (2026-12-27). The header's + opens archive.org in the console's
// browser, and the file the user presses there is caught the way Overdrive catches an AkiraBox file
// (download-queue.js captureBrowserLink): the capture payload reads the browser's network process
// for the address of a file on one of archive.org's servers. No page holds that address. It appears
// only once a file's download link is pressed, in the redirect to the server that holds the file
// (ps5-react native/ps5/payloads/browser/browser_url.c, archive_file).
//
// The capture reads addresses, never the browser's cookies, so a file only a signed-in account may
// download needs Nightcrate's own archive.org sign-in (archive-account.js): check() says so.
//
// Nothing here imports @ps5-react/core: the capture, the browser, HTTP and the account are handed
// in (downloads/ArchiveBrowser.jsx), so the tests run it with stand-ins (archive-browser.test.mjs).

import { fileNameOf } from "./link-download.js";

  var SITE = "https://archive.org/";
  // Anchor mode, with the site's name where a game's title id goes (ps5-react docs/NATIVE-API.md).
  var CAPTURE = { prefix: "https://", suffix: "/archive.org" };
  var CAPTURE_SECONDS = 300;
  // While the user looks around the site, a capture that ran out of time is armed again, from the
  // first pass's fingerprints and without opening the page again, until this long has passed.
  var WATCH_MS = 30 * 60 * 1e3;
  // A capture that fails this fast, three times in a row, is not running out of time: it is reported.
  var QUICK_MS = 10 * 1e3;
  var QUICK_FAILURES = 3;
  var REJECTED_MAX = 9;
  var SERVER_FILE = /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.archive\.org\/\d+\/items\/([^/?#]+)\/([^?#]+[^/?#])(?:\?[^#]*)?$/i;

  // The address a press led to, as the item's lasting one: archive.org/download/<item>/<path> still
  // answers once the item has moved to another server, so the download can resume days later.
  function downloadLink(url) {
    const match = SERVER_FILE.exec(String(url ?? ""));
    return match ? `${SITE}download/${match[1]}/${match[2]}` : null;
  }

  var coded = (code, message) => Object.assign(new Error(message), { code });
  // The native layer's message names its call; the dialog shows the reason alone.
  var reason = (error) => String(error?.message || error || "").replace(/^BrowserCapture\.capture:\s*/, "");
  var settle = (task) => task ? task.done.then(() => {}, () => {}) : Promise.resolve();

  // The first state the capture reaches after "queued". It is "capturing" once the first pass has
  // fingerprinted the links the browser already holds, and only then may the page open.
  function armed(task) {
    return new Promise((resolve) => {
      let off = null, settled = false;
      const finish = (state) => {
        if (settled) return;
        settled = true;
        off?.();
        resolve(state);
      };
      off = task.subscribe((snapshot) => {
        if (snapshot.state !== "queued") finish(snapshot.state);
      });
      if (settled) off();
      task.done.then(() => finish("completed"), () => finish("failed"));
    });
  }

  // One byte of the file, from the server the press led to: its size, or that it needs an account.
  // Anything else that goes wrong here is left to the download, which reports it.
  async function probe(http, url, headers) {
    try {
      const response = await http.request(url, { method: "GET", headers: { ...headers, Range: "bytes=0-0" }, maxBytes: 8192, followRedirects: false });
      if (response.status === 401 || response.status === 403) return { locked: true, sizeBytes: 0 };
      const range = /^bytes 0-0\/(\d+)$/i.exec(response.headers?.["content-range"] || "");
      const size = response.status === 206 ? Number(range?.[1]) : response.status === 200 ? Number(response.headers?.["content-length"]) : 0;
      return { locked: false, sizeBytes: Number.isSafeInteger(size) && size > 0 ? size : 0 };
    } catch {
      return { locked: false, sizeBytes: 0 };
    }
  }

  function createArchivePicker({ browserCapture, linking, http, account, now = Date.now, log = console.log }) {
    // The console runs one capture at a time, and frees it only once its end has been read.
    let previous = Promise.resolve();

    /** Opens archive.org in the browser and watches for a file to be pressed there. `done` resolves
     * with { server, url, filename }, or null once cancelled; onState hears "preparing" (the
     * capture's first pass), "waiting" (the page is open) and "checking" (a file was caught). */
    function pick({ onState = () => {} } = {}) {
      const session = { cancelled: false, opened: false, task: null };
      const watch = async () => {
        await previous;
        const started = now();
        const rejected = [];
        let quick = 0, resume = false;
        try {
          while (!session.cancelled) {
            const began = now();
            onState(session.opened ? "waiting" : "preparing");
            session.task = browserCapture.capture({ ...CAPTURE, timeoutSeconds: CAPTURE_SECONDS, rejected: [...rejected], resume });
            if (!session.opened && await armed(session.task) === "capturing") {
              if (session.cancelled) return null;
              log("[archive-browser] capture armed; opening archive.org");
              if (!linking.openURL(SITE)) throw coded("browser", "The browser could not open.");
              session.opened = true;
              onState("waiting");
            }
            let url;
            try {
              ({ url } = await session.task.done);
            } catch (error) {
              if (session.cancelled || error?.name === "AbortError") return null;
              // Before the page opened, nothing was watched: the capture could not start.
              if (!session.opened) throw coded("capture", reason(error));
              quick = now() - began < QUICK_MS ? quick + 1 : 0;
              if (quick >= QUICK_FAILURES) throw coded("capture", reason(error));
              if (now() - started >= WATCH_MS) throw coded("expired", "Nothing was picked on archive.org for 30 minutes.");
              log(`[archive-browser] capture ended (${reason(error)}); watching again`);
              resume = true;
              continue;
            }
            if (session.cancelled) return null;
            const link = downloadLink(url);
            if (!link) {
              // The payload's rule and this one differ: pass over it and watch on.
              if (rejected.length >= REJECTED_MAX) throw coded("capture", "The pressed link is not an archive.org file. Paste its link instead.");
              rejected.push(url);
              resume = true;
              continue;
            }
            onState("checking");
            log("[archive-browser] file picked:", fileNameOf(link));
            return { server: url, url: link, filename: fileNameOf(link) };
          }
          return null;
        } finally {
          session.task?.cancel();
          await settle(session.task);
        }
      };
      const done = watch();
      previous = done.then(() => {}, () => {});
      return {
        done,
        cancel() {
          session.cancelled = true;
          session.task?.cancel();
        },
        /** Brings the page back once it was opened; the capture already running keeps watching. */
        reopen() {
          return session.opened && !session.cancelled ? Boolean(linking.openURL(SITE)) : false;
        }
      };
    }

    /** The picked file as the download queue takes it ({ url, filename, sizeBytes }). One that
     * needs a signed-in account Nightcrate lacks is refused with the code "locked"; with
     * Nightcrate's account set, the check signs in and carries its cookies. */
    async function check(file) {
      let headers = {};
      const signed = Boolean(account?.enabled?.());
      if (signed) {
        try {
          headers = await account.headersFor(file.server);
        } catch (error) {
          throw coded("locked", error.message);
        }
      }
      const { locked, sizeBytes } = await probe(http, file.server, headers);
      if (locked) throw coded("locked", signed ? "Archive.org refused this file to your account." : "This file needs a signed-in archive.org account.");
      return { url: file.url, filename: file.filename, sizeBytes };
    }

    return { pick, check };
  }

export { SITE, createArchivePicker, downloadLink };
