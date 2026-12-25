// The Homebrew page (the header's Homebrew item): every app the community catalog lists, newest release
// first, by kind or category, with the apps of the homebrew databases the user added by their link
// (state/databases.js) first and a chip of their own for each database. And an app's own page, which
// first reads the app's file from the catalog (its download and description) and is then a game's page.

import '../assets/Inter-Regular.ttf';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GameScreen } from '../game/index.jsx';
import { SPAN_MAX, fitBytes } from '../i18n/fit.js';
import { useLocale, useT } from '../i18n/index.js';
import { detailsOf, loadDetails, refresh, useHomebrew } from '../state/homebrew.js';
import { addDatabase, refreshDatabase, removeDatabase } from '../state/databases.js';
import { URLDialog } from '../downloads/URLDialog.jsx';
import { Icon } from '../ui/Icon.jsx';
import { useNavActions } from '../state/nav.jsx';
import { Button2 } from '../ui/Button.jsx';
import { FocusRing } from '../ui/FocusRing.jsx';
import { DETAILED_CAPTION, GameCard, useFavoriteAction } from '../ui/GameCard.jsx';
import { Spinner } from '../ui/Spinner.jsx';
import { FocusScope, ScrollView, Text, View, VirtualList, useIsFocused } from '@ps5-react/core';

  var COLUMNS = 6;
  var CARD_WIDTH = 182;
  var CARD_HEIGHT = 243 + DETAILED_CAPTION;
  var TITLE = { fontFamily: "Inter-Regular", fontSize: 30, fontWeight: 600, color: "#f2f2f3", lineHeight: 42, letterSpacing: -0.75 };
  var NOTE = { fontFamily: "Inter-Regular", fontSize: 21, color: "#a3a3ab", lineHeight: 30 };
  var SOURCE = "prosperostore.net";
  // The chips: the catalog's kinds, and emulators, a category of apps people look for on their own.
  var FILTERS = [
    { id: "all", label: "homebrew.kind.all", test: () => true },
    { id: "app", label: "homebrew.kind.app", test: (app) => app.homebrew.kind === "app" },
    { id: "game", label: "homebrew.kind.game", test: (app) => app.homebrew.kind === "game" },
    { id: "emulators", label: "genre.emulators", test: (app) => app.homebrew.category === "emulators" },
    { id: "tool", label: "homebrew.kind.tool", test: (app) => app.homebrew.kind === "tool" }
  ];
  // An app's file is read once focus has rested on its card this long, so its page usually opens at once.
  var PREFETCH_MS = 250;
  var prefetching = null;
  function prefetch(app) {
    clearTimeout(prefetching);
    prefetching = setTimeout(() => void loadDetails(app).catch(() => {}), PREFETCH_MS);
  }
  function ChipLabel({ label, count, current }) {
    const focused = useIsFocused();
    return /* @__PURE__ */ (0, jsxs)(Fragment, { children: [
      /* @__PURE__ */ (0, jsx)(FocusRing, {}),
      /* @__PURE__ */ (0, jsx)(Text, { focused, style: [{ fontFamily: "Inter-Regular", fontSize: 21, color: current ? "#0d0d0f" : "#f2f2f3d9", lineHeight: 30 }, focused && !current ? { color: "#f2f2f3" } : null], children: label }),
      /* @__PURE__ */ (0, jsx)(Text, { style: { fontFamily: "Inter-Regular", fontSize: 21, color: current ? "#0d0d0f99" : "#8a8a94", lineHeight: 30 }, children: String(count) })
    ] });
  }
  function Chip({ id, label, count, current, onPress }) {
    return /* @__PURE__ */ (0, jsx)(View, { focusKey: `homebrew-kind:${id}`, onPress, style: (state) => [
      { height: 60, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14999, paddingHorizontal: 24, backgroundColor: current ? "#f2f2f3" : "#17171a" },
      state.focused && !current ? { backgroundColor: "#2b2b30" } : null
    ], children: /* @__PURE__ */ (0, jsx)(ChipLabel, { label, count, current }) });
  }
  // Add database: the chip after the others, with a plus.
  function AddLabel() {
    const t2 = useT();
    const focused = useIsFocused();
    return /* @__PURE__ */ (0, jsxs)(Fragment, { children: [
      /* @__PURE__ */ (0, jsx)(FocusRing, {}),
      /* @__PURE__ */ (0, jsx)(Icon, { name: "plus", size: 20, color: "#f2f2f3" }),
      /* @__PURE__ */ (0, jsx)(Text, { focused, style: { fontFamily: "Inter-Regular", fontSize: 21, color: "#f2f2f3d9", lineHeight: 30 }, children: t2("homebrew.addDatabase") })
    ] });
  }
  function AddChip({ onPress }) {
    return /* @__PURE__ */ (0, jsx)(View, { focusKey: "homebrew-kind:add", onPress, style: (state) => [
      { height: 60, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14999, paddingHorizontal: 24, backgroundColor: "#17171a" },
      state.focused ? { backgroundColor: "#2b2b30" } : null
    ], children: /* @__PURE__ */ (0, jsx)(AddLabel, {}) });
  }
  // Under a database's chip: where its list comes from, and its Refresh and Remove. Remove asks for a
  // second press; the database comes back by pasting its link again.
  function DatabaseBar({ database, onRemoved }) {
    const t2 = useT();
    const [working, setWorking] = (0, useState)(false);
    const [problem, setProblem] = (0, useState)("");
    const [armed, setArmed] = (0, useState)(false);
    (0, useEffect)(() => {
      setProblem("");
      setArmed(false);
    }, [database.key]);
    const again = () => {
      if (working) return;
      setWorking(true);
      setProblem("");
      refreshDatabase(database.key).catch((error2) => setProblem(error2.message)).finally(() => setWorking(false));
    };
    const remove = () => {
      if (!armed) return setArmed(true);
      removeDatabase(database.key);
      onRemoved();
    };
    return /* @__PURE__ */ (0, jsxs)(View, { style: { marginTop: 24, gap: 12 }, children: [
      /* @__PURE__ */ (0, jsx)(Text, { style: [NOTE, { width: 1400, numberOfLines: 1, ellipsizeMode: "middle" }], children: t2("homebrew.databaseFrom", { url: database.url }) }),
      problem ? /* @__PURE__ */ (0, jsx)(Text, { style: [NOTE, { width: 1400, color: "#f2f2f3", numberOfLines: 3, ellipsizeMode: "tail" }], children: problem }) : null,
      /* @__PURE__ */ (0, jsx)(FocusScope, { row: true, children: /* @__PURE__ */ (0, jsxs)(View, { style: { flexDirection: "row", gap: 12 }, children: [
        /* @__PURE__ */ (0, jsx)(Button2, { label: t2(working ? "homebrew.refreshingDatabase" : "homebrew.refreshDatabase"), focusKey: "homebrew-db:refresh", onPress: again }),
        /* @__PURE__ */ (0, jsx)(Button2, { variant: armed ? "primary" : "outline", halo: false, label: t2(armed ? "homebrew.confirmRemove" : "homebrew.removeDatabase"), focusKey: "homebrew-db:remove", onBlur: () => setArmed(false), onPress: remove })
      ] }) })
    ] });
  }
  function Grid({ apps }) {
    const { openGame } = useNavActions();
    const renderItem = (0, useCallback)(
      ({ item: app, index }) => /* @__PURE__ */ (0, jsx)(
        GameCard,
        {
          game: app,
          width: CARD_WIDTH,
          detailed: true,
          rowEnd: index % COLUMNS === COLUMNS - 1 || index === apps.length - 1,
          rowStart: index % COLUMNS === 0,
          onFocus: () => prefetch(app),
          onPress: () => openGame(app.id, `card:${app.id}`)
        }
      ),
      [apps, openGame]
    );
    return /* @__PURE__ */ (0, jsx)(VirtualList, { style: { marginTop: 36 }, data: apps, numColumns: COLUMNS, itemHeight: CARD_HEIGHT, rowGap: 40, columnGap: 24, initialNumRows: 3, keyExtractor: (app) => app.id, renderItem });
  }
  // Waiting for the list, or why there is none, with a way to ask again.
  function Status({ failed }) {
    const t2 = useT();
    if (!failed) return /* @__PURE__ */ (0, jsx)(View, { style: { marginTop: 120, alignItems: "center" }, children: /* @__PURE__ */ (0, jsx)(Spinner, {}) });
    return /* @__PURE__ */ (0, jsxs)(View, { style: { marginTop: 96, alignItems: "center", gap: 30 }, children: [
      /* @__PURE__ */ (0, jsx)(Text, { style: [NOTE, { width: 900, textAlign: "center" }], children: t2("homebrew.failed") }),
      /* @__PURE__ */ (0, jsx)(Button2, { label: t2("homebrew.retry"), focusKey: "homebrew:retry", autoFocus: true, onPress: () => void refresh(true) })
    ] });
  }
  // The filter chosen; the page stays mounted under an app's page (index.jsx), so it is only for a later
  // visit from the header.
  var chosenFilter = "all";
  var filterListeners = /* @__PURE__ */ new Set();
  /** Opens the Homebrew page on one database's apps: the header's Add button, once it added the database. */
  function openDatabase(key) {
    chosenFilter = `db:${key}`;
    filterListeners.forEach((listener) => listener(chosenFilter));
  }
  // A chip for each database, after the kinds: that database's apps only.
  var databaseFilters = (databases) => databases.map((database) => ({ id: `db:${database.key}`, name: database.name, database, test: (app) => app.homebrew.database === database.key }));
  function HomebrewScreen({ onBack }) {
    const t2 = useT();
    const { rtl } = useLocale();
    const { apps, status, databases } = useHomebrew();
    const [filter, setFilter] = (0, useState)(chosenFilter);
    const [adding, setAdding] = (0, useState)(false);
    const choose = (next) => {
      chosenFilter = next;
      setFilter(next);
    };
    (0, useEffect)(() => {
      filterListeners.add(setFilter);
      return () => filterListeners.delete(setFilter);
    }, []);
    // On a first launch the list can arrive after the page opened, with nothing focused yet.
    const { focusLater } = useNavActions();
    const listed = apps.length > 0;
    const listedAtOpen = (0, useRef)(listed);
    (0, useEffect)(() => {
      if (listed && !listedAtOpen.current) focusLater(`homebrew-kind:${chosenFilter}`);
    }, [listed]);
    const filters = [...FILTERS, ...databaseFilters(databases)];
    const counts = Object.fromEntries(filters.map(({ id, test }) => [id, apps.filter(test).length]));
    const chips = filters.filter(({ id, database }) => id === "all" || database || counts[id] > 0);
    const active = chips.find(({ id }) => id === filter) ?? FILTERS[0];
    const shown = apps.filter(active.test);
    // A database is read before the box closes, so a link that is not one says why in it.
    const add = async (value) => {
      const added = await addDatabase(value);
      choose(`db:${added.key}`);
      focusLater(`homebrew-kind:db:${added.key}`);
    };
    const removed = () => {
      choose("all");
      focusLater("homebrew-kind:all");
    };
    const onAction = useFavoriteAction();
    const back2 = () => {
      onBack();
      return true;
    };
    // Not a trap: Up from the chips reaches the header, as on Downloads and Files. Add database shows
    // even with nothing listed, so a first database can be added while the community catalog is out.
    const chipRow = [
      ...apps.length ? chips.map(
        ({ id, label, name }) => /* @__PURE__ */ (0, jsx)(Chip, { id, label: name ? fitBytes(name, SPAN_MAX) : t2(label), count: counts[id], current: active.id === id, onPress: () => choose(id) }, id)
      ) : [],
      /* @__PURE__ */ (0, jsx)(AddChip, { onPress: () => setAdding(true) }, "add")
    ];
    return /* @__PURE__ */ (0, jsx)(FocusScope, { autoFocus: true, onBack: back2, onAction, children: /* @__PURE__ */ (0, jsxs)(View, { style: { flex: 1 }, children: [
      /* @__PURE__ */ (0, jsxs)(ScrollView, { style: { flex: 1, paddingHorizontal: 48, paddingTop: 48, paddingBottom: 96 }, children: [
        /* @__PURE__ */ (0, jsxs)(View, { scrollAnchor: true, children: [
          /* @__PURE__ */ (0, jsxs)(Text, { style: TITLE, children: [
            fitBytes(t2("nav.homebrew"), SPAN_MAX),
            apps.length ? /* @__PURE__ */ (0, jsx)(Text, { style: { fontWeight: 400, color: "#8a8a94" }, children: fitBytes(`  ${t2("homebrew.count", { count: apps.length })}`, SPAN_MAX) }) : null
          ] }),
          /* @__PURE__ */ (0, jsx)(Text, { style: [NOTE, { marginTop: 12, width: 1400, textAlign: rtl ? "right" : "left" }], children: t2("homebrew.about", { source: SOURCE }) }),
          /* @__PURE__ */ (0, jsx)(FocusScope, { row: true, children: /* @__PURE__ */ (0, jsx)(View, { style: { marginTop: 36, flexDirection: "row", flexWrap: "wrap", gap: 12 }, children: chipRow }) }),
          active.database ? /* @__PURE__ */ (0, jsx)(DatabaseBar, { database: active.database, onRemoved: removed }) : null
        ] }),
        apps.length ? /* @__PURE__ */ (0, jsx)(Grid, { apps: shown }, active.id) : /* @__PURE__ */ (0, jsx)(Status, { failed: status === "failed" })
      ] }),
      adding ? /* @__PURE__ */ (0, jsx)(URLDialog, { title: t2("homebrew.addTitle"), detail: t2("homebrew.addBody"), confirm: t2("homebrew.addConfirm"), submit: add, onClose: () => setAdding(false) }) : null
    ] }) });
  }
  // An app's page: its file is read first, so the page opens with its download ready. While it is read
  // the screen shows a spinner alone; a failure says so, with Retry and Back.
  function HomebrewGame({ game, ...props }) {
    const t2 = useT();
    const [state, setState] = (0, useState)(() => !game ? "failed" : detailsOf(game) ? "ready" : "loading");
    const [attempt, setAttempt] = (0, useState)(0);
    (0, useEffect)(() => {
      if (!game || state === "ready") return void 0;
      let live = true;
      setState("loading");
      loadDetails(game).then(() => live && setState("ready"), (error2) => {
        console.log(`[homebrew] ${game.id} not read: ${error2.message}`);
        if (live) setState("failed");
      });
      return () => {
        live = false;
      };
    }, [game?.id, attempt]);
    if (state === "ready") return /* @__PURE__ */ (0, jsx)(GameScreen, { game, ...props });
    const back2 = () => {
      props.onBack();
      return true;
    };
    if (state === "loading") {
      return /* @__PURE__ */ (0, jsx)(FocusScope, { trap: true, autoFocus: true, onBack: back2, children: /* @__PURE__ */ (0, jsx)(View, { style: { flex: 1, alignItems: "center", justifyContent: "center" }, children: /* @__PURE__ */ (0, jsx)(Spinner, {}) }) });
    }
    return /* @__PURE__ */ (0, jsx)(FocusScope, { trap: true, autoFocus: true, onBack: back2, children: /* @__PURE__ */ (0, jsxs)(View, { style: { flex: 1, alignItems: "center", justifyContent: "center", gap: 30 }, children: [
      game ? /* @__PURE__ */ (0, jsx)(Text, { style: TITLE, children: game.title }) : null,
      /* @__PURE__ */ (0, jsx)(Text, { style: [NOTE, { width: 900, textAlign: "center" }], children: t2("homebrew.appFailed") }),
      /* @__PURE__ */ (0, jsxs)(View, { style: { flexDirection: "row", gap: 15 }, children: [
        game ? /* @__PURE__ */ (0, jsx)(Button2, { label: t2("homebrew.retry"), focusKey: "homebrew-app:retry", onPress: () => setAttempt((count) => count + 1) }) : null,
        /* @__PURE__ */ (0, jsx)(Button2, { variant: "outline", label: t2("hints.back"), focusKey: "homebrew-app:back", onPress: props.onBack })
      ] })
    ] }) });
  }

export { HomebrewGame, HomebrewScreen, openDatabase };
