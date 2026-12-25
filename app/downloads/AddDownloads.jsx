// The Downloads page's own section for downloads that do not come from the catalog: one card that
// opens either a pasted link or the Archive.org account. A link goes through the same steps as the
// header's Add button (link-adder.jsx): a package installs, anything else is kept in a folder.
//
// The strip scrolls with the list, so it is the screen that places it (useAddDownloads returns it
// beside the dialogs): a fixed strip above the list took the focus with it when the list scrolled.

import '../assets/Inter-Regular.ttf';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { useEffect, useState } from 'react';
import { useT } from '../i18n/index.js';
import { useNavActions } from '../state/nav.jsx';
import { useArchiveAccount } from '../state/archive-account.js';
import { URLDialog } from './URLDialog.jsx';
import { useLinkAdder } from './link-adder.jsx';
import { primaryKey } from './DownloadRow.jsx';
import { Button2 } from '../ui/Button.jsx';
import { FocusRing } from '../ui/FocusRing.jsx';
import { Icon } from '../ui/Icon.jsx';
import { colors } from '../ui/colors.js';
import { FocusScope, Text, View } from '@ps5-react/core';

  var CARD = { width: 430, height: 124, flexDirection: "row", alignItems: "center", gap: 18, borderRadius: 16, paddingHorizontal: 20, backgroundColor: colors.surface };
  function AddCard({ icon, title, detail, onPress, focusKey, nextFocusDown }) {
    return /* @__PURE__ */ (0, jsxs)(View, {
      focusKey, onPress, nextFocusDown,
      style: (state) => [CARD, state.focused ? { backgroundColor: colors.surface2 } : null],
      children: [
        /* @__PURE__ */ (0, jsx)(FocusRing, {}),
        /* @__PURE__ */ (0, jsx)(View, { style: { width: 58, height: 58, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: colors.surface2 }, children: /* @__PURE__ */ (0, jsx)(Icon, { name: icon, size: 30, color: colors.fg }) }),
        /* @__PURE__ */ (0, jsxs)(View, { style: { flex: 1, gap: 4 }, children: [
          /* @__PURE__ */ (0, jsx)(Text, { style: { fontFamily: "Inter-Regular", fontSize: 24, fontWeight: 600, color: colors.fg, numberOfLines: 1 }, children: title }),
          /* @__PURE__ */ (0, jsx)(Text, { style: { fontFamily: "Inter-Regular", fontSize: 19, color: colors.muted, numberOfLines: 2, lineHeight: 26 }, children: detail })
        ] })
      ]
    });
  }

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

  function LinkDialog({ account, onPaste, onArchive, onCancel }) {
    const t2 = useT();
    return /* @__PURE__ */ (0, jsxs)(Dialog, { width: 900, onBack: onCancel, children: [
      /* @__PURE__ */ (0, jsx)(Text, { style: { fontFamily: "Inter-Regular", fontSize: 34, fontWeight: 600, color: colors.fg }, children: t2("add.link") }),
      /* @__PURE__ */ (0, jsxs)(View, { style: { flexDirection: "row", gap: 14 }, children: [
        /* @__PURE__ */ (0, jsxs)(View, {
          focusKey: "downloads:link:paste",
          onPress: onPaste,
          style: (state) => [{ width: 380, alignItems: "center", gap: 12, borderRadius: 14, paddingVertical: 24, paddingHorizontal: 20, backgroundColor: colors.surface2 }, state.focused ? { backgroundColor: colors.surface3 } : null],
          children: [
            /* @__PURE__ */ (0, jsx)(FocusRing, {}),
            /* @__PURE__ */ (0, jsx)(Icon, { name: "link", size: 52, color: colors.fg }),
            /* @__PURE__ */ (0, jsx)(Text, { style: { fontFamily: "Inter-Regular", fontSize: 23, fontWeight: 600, color: colors.fg }, children: t2("add.linkTitle") }),
            /* @__PURE__ */ (0, jsx)(Text, { style: { fontFamily: "Inter-Regular", fontSize: 18, color: colors.muted, textAlign: "center" }, children: t2("add.linkDetail") })
          ]
        }),
        /* @__PURE__ */ (0, jsxs)(View, {
          focusKey: "downloads:link:archive",
          onPress: onArchive,
          style: (state) => [{ width: 380, alignItems: "center", gap: 12, borderRadius: 14, paddingVertical: 24, paddingHorizontal: 20, backgroundColor: colors.surface2 }, state.focused ? { backgroundColor: colors.surface3 } : null],
          children: [
            /* @__PURE__ */ (0, jsx)(FocusRing, {}),
            /* @__PURE__ */ (0, jsx)(Icon, { name: "globe", size: 52, color: colors.fg }),
            /* @__PURE__ */ (0, jsx)(Text, { style: { fontFamily: "Inter-Regular", fontSize: 23, fontWeight: 600, color: colors.fg }, children: t2("add.archive") }),
            /* @__PURE__ */ (0, jsx)(Text, { style: { fontFamily: "Inter-Regular", fontSize: 18, color: account.passwordSet ? colors.fg : colors.subtle, textAlign: "center" }, children: t2(account.passwordSet ? "add.archiveDetail" : "add.archiveSetup") })
          ]
        })
      ] })
    ] });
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

  // The strip and its dialogs. The strip belongs in the page's list, where it scrolls with it, and
  // the dialogs above everything: the screen asks for both.
  function useAddDownloads({ onAdded, down } = {}) {
    const t2 = useT();
    const account = useArchiveAccount();
    const { focusLater } = useNavActions();
    const adder = useLinkAdder({ onAdded: (id) => onAdded ? onAdded(id) : focusLater(primaryKey(id)) });
    // null, { kind: "linkChoose" }, { kind: "archive" } or { kind: "archiveField", field }
    const [dialog, setDialog] = useState(null);

    const strip = /* @__PURE__ */ (0, jsxs)(View, { style: { gap: 14 }, children: [
      /* @__PURE__ */ (0, jsx)(Text, { style: { paddingHorizontal: 6, fontFamily: "Inter-Regular", fontSize: 20, fontWeight: 600, color: colors.subtle, letterSpacing: 1 }, children: t2("add.title") }),
      // The focus ring is drawn 7 px outside the card, and the scroll view clips what it has no room
      // for, so the row keeps a margin on the left. Down goes to the first row of the list.
      /* @__PURE__ */ (0, jsx)(View, { style: { flexDirection: "row", gap: 14, paddingLeft: 12 }, children:
        /* @__PURE__ */ (0, jsx)(AddCard, { icon: "link", title: t2("add.link"), detail: t2("add.linkCardDetail"), focusKey: "downloads:add:link", nextFocusDown: down, onPress: () => setDialog({ kind: "linkChoose" }) })
      })
    ] });

    const dialogs = /* @__PURE__ */ (0, jsxs)(Fragment, { children: [
      dialog && dialog.kind === "linkChoose" ? /* @__PURE__ */ (0, jsx)(LinkDialog, {
        account,
        onPaste: () => {
          setDialog(null);
          adder.paste();
        },
        onArchive: () => setDialog({ kind: "archive" }),
        onCancel: () => setDialog(null)
      }) : null,
      adder.dialogs,
      dialog && dialog.kind === "archive" ? /* @__PURE__ */ (0, jsx)(ArchiveDialog, {
        account,
        onEdit: (field) => setDialog({ kind: "archiveField", field }),
        onClose: () => setDialog(null)
      }) : null,
      dialog && dialog.kind === "archiveField" ? /* @__PURE__ */ (0, jsx)(URLDialog, {
        title: t2(dialog.field === "user" ? "settings.archiveUser" : "settings.archivePassword"),
        detail: t2(`settings.archiveFieldBody.${dialog.field}`),
        initial: dialog.field === "user" ? account.user : "",
        secret: dialog.field === "password",
        confirm: t2("settings.archiveSave"),
        submit: (value) => {
          account.setField(dialog.field, value);
          setDialog({ kind: "archive" });
        },
        onClose: () => setDialog({ kind: "archive" })
      }) : null
    ] });

    return { strip, dialogs };
  }

export { useAddDownloads };
