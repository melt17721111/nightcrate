// The header's +: archive.org opens in the console's browser at once, and the file the user presses
// there is caught by itself (state/archive-browser.js), as Overdrive catches an AkiraBox file. It then
// goes where a pasted link goes (link-adder.jsx): a package installs as soon as it is down, anything
// else asks for its folder. A file that needs a signed-in account asks for Nightcrate's own
// archive.org sign-in first, since the browser's is never read. Drawn as BrowserCaptureDialog.jsx is.

import '../assets/Inter-Regular.ttf';
import { jsx, jsxs } from 'react/jsx-runtime';
import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/index.js';
import { archiveAccount } from '../state/archive-account.js';
import { createArchivePicker } from '../state/archive-browser.js';
import { useNavActions } from '../state/nav.jsx';
import { loadList, saveList } from '../state/saved.js';
import { ArchiveAccountDialog } from './ArchiveAccountDialog.jsx';
import { Button2 } from '../ui/Button.jsx';
import { ShimmerText } from '../ui/ShimmerText.jsx';
import { colors } from '../ui/colors.js';
import { BrowserCapture, FocusScope, Http, Linking, Notifications, Text, View } from '@ps5-react/core';

  var picker = createArchivePicker({ browserCapture: BrowserCapture, linking: Linking, http: Http, account: archiveAccount });
  // The last file picked, so it can be taken again: a capture passes over every address the browser
  // already held when it began, and the browser keeps those it fetched before.
  var LAST = "archive-pick.json";
  function lastPick() {
    const [server, url, filename] = loadList(LAST, "archive.org pick");
    return server && url ? { server, url, filename: filename || "" } : null;
  }
  var shortName = (name) => name.length > 48 ? `${name.slice(0, 47)}\u2026` : name;
  var INSTRUCTION = { fontFamily: "Inter-Regular", fontSize: 24, lineHeight: 36 };
  var DETAIL = { width: 1260, fontFamily: "Inter-Regular", fontSize: 24, color: "#a3a3ab", numberOfLines: 4, ellipsizeMode: "tail", lineHeight: 36 };

  function ArchiveBrowser({ onFile, onPaste, onClose }) {
    const t2 = useT();
    const { focusLater } = useNavActions();
    // "preparing", "waiting", "checking", "failed" or "locked"
    const [phase, setPhase] = useState("preparing");
    const [error2, setError] = useState("");
    const [found, setFound] = useState(null);
    const [signingIn, setSigningIn] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [last] = useState(lastPick);
    const session = useRef(null);
    const alive = useRef(true);
    (0, useEffect)(() => () => {
      alive.current = false;
    }, []);

    // A picked file goes on to its download (onFile), or the box says why it can't.
    const take = async (file) => {
      setPhase("checking");
      setError("");
      try {
        const checked = await picker.check(file);
        if (!alive.current) return;
        await onFile(checked);
      } catch (failure) {
        if (!alive.current) return;
        setFound(file);
        setError(failure.message);
        setPhase(failure.code === "locked" ? "locked" : "failed");
      }
    };

    (0, useEffect)(() => {
      let current = null;
      const heard = (state) => {
        if (alive.current && session.current === current) setPhase(state);
      };
      current = picker.pick({ onState: heard });
      session.current = current;
      current.done.then((file) => {
        if (!file || !alive.current || session.current !== current) return;
        saveList(LAST, "archive.org pick", [file.server, file.url, file.filename]);
        // The user is still in the browser: the console's notification says the file was caught.
        Notifications.show(t2("downloads.notice.captured"), file.filename);
        void take(file);
      }, (failure) => {
        if (!alive.current || session.current !== current) return;
        setError(failure.code === "browser" ? t2("archive.noBrowser") : failure.code === "expired" ? t2("archive.expired") : failure.message);
        setPhase("failed");
      });
      return () => current.cancel();
    }, [attempt]);

    (0, useEffect)(() => {
      if (phase === "failed") focusLater("archive:retry");
      else if (phase === "locked") focusLater("archive:signin");
    }, [phase]);

    const again = () => {
      session.current?.cancel();
      session.current = null;
      void take(last);
    };
    const retry = () => {
      setError("");
      setPhase("preparing");
      setAttempt((count) => count + 1);
    };
    // Back from the sign-in: the same file is checked again, now with the account's cookies.
    const signedIn = () => {
      setSigningIn(false);
      if (found && archiveAccount.enabled()) void take(found);
    };
    if (signingIn) return /* @__PURE__ */ (0, jsx)(ArchiveAccountDialog, { onClose: signedIn });

    const watching = phase === "preparing" || phase === "waiting";
    const status = phase === "failed" ? t2("archive.failed") : phase === "locked" ? t2("archive.locked") : t2(`archive.${phase}`);
    const detail = phase === "failed" ? error2 : phase === "locked" ? (archiveAccount.enabled() ? error2 : t2("archive.lockedDetail")) : t2("archive.detail");
    return /* @__PURE__ */ (0, jsx)(FocusScope, { trap: true, autoFocus: true, onBack: () => {
      onClose();
      return true;
    }, children: /* @__PURE__ */ (0, jsx)(View, { style: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 50, alignItems: "center", justifyContent: "center", backgroundColor: "#000000f2" }, children: /* @__PURE__ */ (0, jsxs)(View, { style: { width: 1380, gap: 30, borderRadius: 18, borderWidth: 2, borderColor: "#2a2a2f", backgroundColor: "#17171a", padding: 48 }, children: [
      /* @__PURE__ */ (0, jsx)(Text, { style: { fontFamily: "Inter-Regular", fontSize: 36, color: "#f2f2f3", lineHeight: 48 }, children: t2("archive.title") }),
      watching || phase === "checking"
        ? /* @__PURE__ */ (0, jsx)(ShimmerText, { textStyle: INSTRUCTION, background: colors.surface, children: status })
        : /* @__PURE__ */ (0, jsx)(Text, { style: { ...INSTRUCTION, color: colors.warn }, children: status }),
      /* @__PURE__ */ (0, jsx)(Text, { style: DETAIL, children: detail }),
      /* @__PURE__ */ (0, jsxs)(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: 12 }, children: [
        watching ? /* @__PURE__ */ (0, jsx)(Button2, { focusKey: "archive:reopen", label: t2("archive.reopen"), icon: "globe", onPress: () => session.current?.reopen() }) : null,
        watching && last ? /* @__PURE__ */ (0, jsx)(Button2, { focusKey: "archive:again", label: t2("archive.again", { name: shortName(last.filename || last.url) }), variant: "outline", onPress: again }) : null,
        phase === "failed" ? /* @__PURE__ */ (0, jsx)(Button2, { focusKey: "archive:retry", label: t2("archive.retry"), onPress: retry }) : null,
        phase === "locked" ? /* @__PURE__ */ (0, jsx)(Button2, { focusKey: "archive:signin", label: t2("archive.signIn"), onPress: () => setSigningIn(true) }) : null,
        watching || phase === "failed" ? /* @__PURE__ */ (0, jsx)(Button2, { focusKey: "archive:paste", label: t2("archive.paste"), icon: "link", variant: "outline", onPress: onPaste }) : null,
        /* @__PURE__ */ (0, jsx)(Button2, { focusKey: "archive:cancel", label: t2("urlDialog.cancel"), variant: "outline", onPress: onClose })
      ] })
    ] }) }) });
  }

export { ArchiveBrowser };
