// The Archive.org account, entered once on this console (state/archive-account.js): its email and
// password, and the sign-in they open. The Downloads page's "Links and accounts" card opens it
// (AddDownloads.jsx), and so does a file picked on archive.org that needs a signed-in account
// (ArchiveBrowser.jsx). Moved here from AddDownloads.jsx as it was.

import '../assets/Inter-Regular.ttf';
import { jsx, jsxs } from 'react/jsx-runtime';
import { useEffect, useState } from 'react';
import { useT } from '../i18n/index.js';
import { useArchiveAccount } from '../state/archive-account.js';
import { URLDialog } from './URLDialog.jsx';
import { Button2 } from '../ui/Button.jsx';
import { FocusRing } from '../ui/FocusRing.jsx';
import { Icon } from '../ui/Icon.jsx';
import { colors } from '../ui/colors.js';
import { FocusScope, Text, View } from '@ps5-react/core';

  function Dialog({ width = 980, onBack, children }) {
    return /* @__PURE__ */ (0, jsx)(FocusScope, {
      trap: true, autoFocus: true,
      onBack: () => {
        onBack();
        return true;
      },
      children: /* @__PURE__ */ (0, jsx)(View, { style: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 50, alignItems: "center", justifyContent: "center", backgroundColor: "#000000f2" }, children: /* @__PURE__ */ (0, jsxs)(View, { style: { width, gap: 20, borderRadius: 18, borderWidth: 2, borderColor: colors.line, backgroundColor: colors.surface, padding: 44 }, children }) })
    });
  }

  function ArchiveDialog({ account, onEdit, onClose }) {
    const t2 = useT();
    const [busy, setBusy] = useState(false);
    const [error2, setError] = useState("");
    const { user, passwordSet } = account;
    (0, useEffect)(() => setError(""), [user, passwordSet]);
    const signIn = async () => {
      setBusy(true);
      setError("");
      try {
        await account.signIn();
      } catch (failure) {
        setError(failure.message);
      } finally {
        setBusy(false);
      }
    };
    const signOut = async () => {
      setError("");
      try {
        await account.signOut();
      } catch (failure) {
        setError(failure.message);
      }
    };
    // What the line under the rows says: the attempt, its failure, the session, or what is missing.
    const status = busy ? t2("settings.archiveSigningIn") : error2 || (account.signedIn
      ? t2("settings.archiveSignedIn", { name: account.screenname })
      : passwordSet ? t2("settings.archiveReady") : t2("settings.archiveHint"));
    const rows = [
      { field: "user", icon: "globe", title: t2("settings.archiveUser"), value: account.user, empty: !account.user },
      { field: "password", icon: "controller", title: t2("settings.archivePassword"), value: passwordSet ? "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022" : "", empty: !passwordSet }
    ];
    return /* @__PURE__ */ (0, jsxs)(Dialog, { width: 900, onBack: onClose, children: [
      /* @__PURE__ */ (0, jsx)(Text, { style: { fontFamily: "Inter-Regular", fontSize: 34, fontWeight: 600, color: colors.fg }, children: t2("settings.archive") }),
      /* @__PURE__ */ (0, jsx)(Text, { style: { fontFamily: "Inter-Regular", fontSize: 21, color: colors.muted, lineHeight: 30 }, children: t2("settings.archiveDetail") }),
      rows.map((row) => /* @__PURE__ */ (0, jsxs)(View, {
        focusKey: `downloads:archive:${row.field}`,
        onPress: () => onEdit(row.field),
        style: (state) => [{ flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 12, paddingHorizontal: 16, height: 64, backgroundColor: colors.surface2 }, state.focused ? { backgroundColor: colors.surface3 } : null],
        children: [
          /* @__PURE__ */ (0, jsx)(FocusRing, {}),
          /* @__PURE__ */ (0, jsx)(Icon, { name: row.icon, size: 20, color: colors.muted }),
          /* @__PURE__ */ (0, jsx)(Text, { style: { flex: 1, fontFamily: "Inter-Regular", fontSize: 22, color: colors.fg }, children: row.title }),
          /* @__PURE__ */ (0, jsx)(Text, { style: { fontFamily: "Inter-Regular", fontSize: 20, color: row.empty ? colors.subtle : colors.fg, numberOfLines: 1, ellipsizeMode: "head" }, children: row.value || t2("settings.archiveNotSet") })
        ]
      }, row.field)),
      /* @__PURE__ */ (0, jsx)(Text, { style: { fontFamily: "Inter-Regular", fontSize: 20, color: error2 ? colors.warn : account.signedIn ? colors.ok : colors.muted, lineHeight: 28 }, children: status }),
      /* @__PURE__ */ (0, jsxs)(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: 12, paddingTop: 4 }, children: [
        passwordSet && !account.signedIn ? /* @__PURE__ */ (0, jsx)(Button2, { label: t2("settings.archiveSignIn"), focusKey: "downloads:archive:signin", autoFocus: true, onPress: busy ? void 0 : signIn }) : null,
        /* @__PURE__ */ (0, jsx)(Button2, { label: t2("hints.close"), variant: "outline", onPress: onClose }),
        passwordSet ? /* @__PURE__ */ (0, jsx)(Button2, { label: t2("settings.archiveSignOut"), variant: "ghost", onPress: signOut }) : null
      ] })
    ] });
  }

  // The account's rows, or the box that edits one of them in their place.
  function ArchiveAccountDialog({ onClose }) {
    const t2 = useT();
    const account = useArchiveAccount();
    const [field, setField] = useState(null);
    if (field) return /* @__PURE__ */ (0, jsx)(URLDialog, {
      title: t2(field === "user" ? "settings.archiveUser" : "settings.archivePassword"),
      detail: t2(`settings.archiveFieldBody.${field}`),
      initial: field === "user" ? account.user : "",
      secret: field === "password",
      confirm: t2("settings.archiveSave"),
      submit: (value) => {
        account.setField(field, value);
        setField(null);
      },
      onClose: () => setField(null)
    });
    return /* @__PURE__ */ (0, jsx)(ArchiveDialog, { account, onEdit: setField, onClose });
  }

export { ArchiveAccountDialog, Dialog };
