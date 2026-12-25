import assert from 'node:assert/strict';
import test from 'node:test';
import {FAMOUS, selectFeatured} from './picks.js';
import {featured, games} from '../data/catalog.js';

const withBanner = featured.filter((id) => games.find((game) => game.id === id)?.art.hero);

test('the featured apps are the ones my-apps.json marks, all in the catalog', () => {
  assert.deepEqual(FAMOUS, featured);
  for (const id of featured) assert.ok(games.some((game) => game.id === id), `${id} is in the catalog`);
});

test('the spotlight shows featured apps with a banner, only apps with one, never twice', () => {
  for (let attempt = 0; attempt < 20; attempt++) {
    const slides = selectFeatured(games);
    assert.ok(slides.length <= 5);
    assert.equal(new Set(slides.map((game) => game.id)).size, slides.length);
    assert.ok(slides.every((game) => game.art.hero));
    for (const id of withBanner.slice(0, 4)) assert.ok(slides.some((game) => game.id === id), `${id} is shown`);
  }
});

test('an app without a banner never shows in the spotlight', () => {
  const pool = games.map((game) => ({...game, art: {cover: game.art.cover}}));
  assert.deepEqual(selectFeatured(pool), []);
});
