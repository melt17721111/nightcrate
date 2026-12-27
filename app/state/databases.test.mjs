import assert from 'node:assert/strict';
import {register} from 'node:module';
import test from 'node:test';

register(new URL('./download-queue-test-loader.mjs', import.meta.url), import.meta.url);
const {Http} = await import('@ps5-react/core');

// The console's network.request refuses a maxBytes above 4 MiB (ps5-react native/shared/network_api.cpp)
// with "invalid method/body/maxBytes" before anything is sent, so a database read must stay within it.
const LIMIT = 4 * 1024 * 1024;
const pages = new Map();
Http.request = async (url, options = {}) => {
  if (!Number.isInteger(options.maxBytes) || options.maxBytes < 1 || options.maxBytes > LIMIT) throw new TypeError('network.request: invalid method/body/maxBytes');
  const page = pages.get(url);
  if (page instanceof Error) throw page;
  return {ok: page !== undefined, status: page !== undefined ? 200 : 404, json: async () => page};
};
const {addDatabase, databaseApps} = await import('./databases.js');

test('a database file is read within what the console accepts', async () => {
  pages.set('https://example.com/db.json', {name: 'Mine', apps: [{title: 'Tool', url: 'https://example.com/tool.zip'}]});
  const added = await addDatabase('https://example.com/db.json');
  assert.equal(added.name, 'Mine');
  assert.equal(added.count, 1);
  assert.ok(databaseApps().some(app => app.title === 'Tool'));
});

test('an archive.org item is read within what the console accepts', async () => {
  pages.set('https://archive.org/metadata/my-item', {metadata: {title: 'My item'}, files: [{name: 'app.pkg', source: 'original', size: '10'}]});
  const added = await addDatabase('https://archive.org/details/my-item');
  assert.equal(added.name, 'My item');
  assert.equal(added.count, 1);
});

test('a list too big for the console says so', async () => {
  pages.set('https://example.com/big.json', new Error('network.request: response exceeds maxBytes'));
  await assert.rejects(addDatabase('https://example.com/big.json'), /over 4 MB/);
});
