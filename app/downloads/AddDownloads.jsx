// The Downloads page's own section for downloads that do not come from the catalog: one card that
// opens either a pasted link or the Archive.org account. A link goes through the same steps as the
// header's Add button (link-adder.jsx): a package installs, anything else is kept in a folder.
//
// The strip scrolls with the list, so it is the screen that places it (useAddDownloads returns it
// beside the dialogs): a fixed strip above the list took the focus with it when the list scrolled.

import '../assets/Inter-Regular.ttf';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { useState } from 'react';
import { useT } from '../i18n/index.js';
import { useNavActions } from '../state/nav.jsx';
import { useArchiveAccount } from '../state/archive-account.js';
import { ArchiveAccountDialog, Dialog } from './ArchiveAccountDialog.jsx';
import { useLinkAdder } from './link-adder.jsx';
import { primaryKey } from './DownloadRow.jsx';
import { FocusRing } from '../ui/FocusRing.jsx';
import { Icon } from '../ui/Icon.jsx';
import { colors } from '../ui/colors.js';
import { Text, View } from '@ps5-react/core';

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

  // The strip and its dialogs. The strip belongs in the page's list, where it scrolls with it, and
  // the dialogs above everything: the screen asks for both.
  function useAddDownloads({ onAdded, down } = {}) {
    const t2 = useT();
    const account = useArchiveAccount();
    const { focusLater } = useNavActions();
    const adder = useLinkAdder({ onAdded: (id) => onAdded ? onAdded(id) : focusLater(primaryKey(id)) });
    // null, { kind: "linkChoose" } or { kind: "archive" }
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
      dialog && dialog.kind === "archive" ? /* @__PURE__ */ (0, jsx)(ArchiveAccountDialog, { onClose: () => setDialog(null) }) : null
    ] });

    return { strip, dialogs };
  }

export { useAddDownloads };
