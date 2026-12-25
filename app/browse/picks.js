// The apps the store front leads with: the spotlight draws from the featured ones, "You might like"
// mixes them with the rest of the catalog. An id that is not in the catalog is passed over.

import { featured } from '../data/catalog.js';

  // The apps my-apps.json marks "featured" (tools/build_my_catalog.py), first in the spotlight and
  // in "You might like". INDIE stays for the screens that read it; this store lists none.
  var FAMOUS = featured;
  var INDIE = [];
  var shuffle = (list) => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  // The listed games among `ids`, the catalog's own objects, in a new random order on every launch.
  function picked(games, ids) {
    const byId = new Map(games.map((game) => [game.id, game]));
    return shuffle(ids.map((id) => byId.get(id)).filter(Boolean));
  }

  // An app to open the spotlight with every time, by its id ("" for none), and any it should skip.
  var FIRST_FEATURED = "";
  var EXCLUDED_FEATURED = /* @__PURE__ */ new Set();
  function selectFeatured(games) {
    const first = games.find((game) => game.id === FIRST_FEATURED && game.art.hero);
    const pool = games.filter((game) => game !== first && !EXCLUDED_FEATURED.has(game.id));
    const famous = picked(pool, FAMOUS).filter((game) => game.art.hero);
    const chosen = new Set(famous);
    const surprise = shuffle(pool.filter((game) => game.art.hero && game.genres.length && !chosen.has(game) && (game.art.logo || game.recommendations > 0 || game.metacritic)));
    const slides = [...famous.slice(0, 4), ...surprise.slice(0, 5 - Math.min(4, famous.length))];
    const rest = shuffle(slides.length ? slides : pool.filter((game) => game.art.hero).slice(0, 5));
    return first ? [first, ...rest.slice(0, 4)] : rest;
  }

export { FAMOUS, FIRST_FEATURED, INDIE, picked, selectFeatured, shuffle };
