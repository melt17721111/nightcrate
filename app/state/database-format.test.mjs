import assert from 'node:assert/strict';
import {register} from 'node:module';
import test from 'node:test';

register(new URL('./download-queue-test-loader.mjs', import.meta.url), import.meta.url);
const {archiveItem, holdsDatabase, isDatabaseLink, itemDatabase, parseDatabase} = await import('./database-format.js');

const URL1 = 'https://raw.githubusercontent.com/me/db/main/nightcrate.json';

test('a database file lists its apps with their downloads', () => {
  const database = parseDatabase({
    name: 'My homebrew',
    apps: [{
      id: 'my-tool', title: 'My Tool', version: '1.2', developer: 'me', kind: 'tool', category: 'Emulators',
      cover: 'https://example.com/icon.png', about: ['What it does.'], releaseDate: '2026-12-01',
      downloads: [{url: 'https://archive.org/download/my-homebrew/tool.zip', sizeBytes: 1234, folder: 'Nightcrate/files/tools', after: 'install',
        sha256: 'A'.repeat(64)}],
    }],
  }, URL1);
  assert.equal(database.name, 'My homebrew');
  assert.equal(database.apps.length, 1);
  const [app] = database.apps;
  assert.equal(app.key, 'my-tool');
  assert.equal(app.kind, 'tool');
  assert.equal(app.releaseDate, '2026-12-01');
  const [download] = app.downloads;
  assert.equal(download.url, 'https://archive.org/download/my-homebrew/tool.zip');
  assert.equal(download.filename, 'tool.zip');
  assert.equal(download.format, 'zip');
  assert.equal(download.provider, 'archive.org');
  assert.equal(download.sizeBytes, 1234);
  assert.equal(download.folder, 'Nightcrate/files/tools');
  assert.equal(download.after, 'install');
  assert.equal(download.sha256, 'a'.repeat(64));
  assert.equal(download.link, true, 'the queue treats a database download as the user\'s own link');
});

test('an app needs only a title, and a single url is its download', () => {
  const {apps} = parseDatabase([{title: 'Payload', url: 'https://example.com/files/payload.elf'}, {title: 'No link'}], URL1);
  assert.equal(apps.length, 2);
  assert.equal(apps[0].downloads[0].filename, 'payload.elf');
  assert.equal(apps[0].downloads[0].format, 'binary');
  assert.deepEqual(apps[1].downloads, []);
});

test('keys stay unique, and bad links, folders and choices are left out', () => {
  const {apps} = parseDatabase({apps: [
    {title: 'Same'}, {title: 'Same'},
    {title: 'Odd', downloads: [
      {url: 'ftp://example.com/a.zip'}, {url: 'https://example.com/a b.zip'}, {url: 'javascript:alert(1)'},
      {url: 'https://example.com/ok.pkg', folder: '../outside', after: 'delete'},
      {url: 'https://example.com/abs.pkg', folder: '/mnt/usb0/x'},
    ]},
  ]}, URL1);
  assert.deepEqual(apps.map(app => app.key), ['same', 'same-2', 'odd']);
  assert.deepEqual(apps[2].downloads.map(item => item.filename), ['ok.pkg', 'abs.pkg']);
  for (const item of apps[2].downloads) {
    assert.equal(item.folder, undefined);
    assert.equal(item.after, undefined);
  }
});

test('a file with no apps is refused with why', () => {
  assert.throws(() => parseDatabase({games: []}, URL1), /no "apps" list/);
  assert.throws(() => parseDatabase({apps: [{}, {title: ''}]}, URL1), /no app with a title/);
});

test('a database with no name is named after its host', () => {
  assert.equal(parseDatabase({apps: [{title: 'A'}]}, URL1).name, 'raw.githubusercontent.com');
});

test('an Archive.org item lists each file it holds as an app', () => {
  const metadata = {
    metadata: {identifier: 'my-homebrew', title: 'My homebrew', creator: ['me'], date: '2026-11-30'},
    files: [
      {name: 'tool.zip', source: 'original', size: '2048'},
      {name: 'sub dir/game.ffpkg', source: 'original', size: '4096'},
      {name: 'my-homebrew_meta.xml', source: 'original'},
      {name: 'my-homebrew_files.xml', source: 'original'},
      {name: '__ia_thumb.jpg', source: 'original'},
      {name: 'tool.zip.thumbs/x.jpg', source: 'derivative'},
    ],
  };
  const database = itemDatabase(metadata, 'my-homebrew');
  assert.equal(database.name, 'My homebrew');
  assert.deepEqual(database.apps.map(app => app.title), ['tool', 'game']);
  assert.equal(database.apps[1].downloads[0].url, 'https://archive.org/download/my-homebrew/sub%20dir/game.ffpkg');
  assert.equal(database.apps[1].downloads[0].format, 'ffpkg');
  assert.equal(database.apps[0].downloads[0].sizeBytes, 2048);
  assert.equal(database.apps[0].cover, 'https://archive.org/services/img/my-homebrew');
  assert.equal(database.apps[0].developer, 'me');
  assert.throws(() => itemDatabase({files: []}, 'gone'), /lists no files/);
  assert.equal(holdsDatabase({files: [{name: 'nightcrate.json'}]}), true);
  assert.equal(holdsDatabase(metadata), false);
});

test('database links: an Archive.org item or a .json file, never a file to download', () => {
  assert.equal(archiveItem('https://archive.org/details/my-homebrew'), 'my-homebrew');
  assert.equal(archiveItem('https://archive.org/download/my-homebrew/'), 'my-homebrew');
  assert.equal(archiveItem('https://archive.org/download/my-homebrew/tool.zip'), null);
  assert.equal(isDatabaseLink('https://archive.org/details/my-homebrew'), true);
  assert.equal(isDatabaseLink(URL1), true);
  assert.equal(isDatabaseLink(`${URL1}?token=1`), true);
  assert.equal(isDatabaseLink('https://archive.org/download/my-homebrew/tool.zip'), false);
  assert.equal(isDatabaseLink('https://example.com/tool.pkg'), false);
});

test('the example database in the repository reads', async () => {
  const {readFile} = await import('node:fs/promises');
  const document = JSON.parse(await readFile(new URL('../../database-example.json', import.meta.url), 'utf8'));
  const database = parseDatabase(document, 'https://raw.githubusercontent.com/me/db/main/database-example.json');
  assert.equal(database.name, 'My homebrew');
  assert.deepEqual(database.apps.map(app => app.key), ['example-tool', 'example-payload']);
  assert.equal(database.apps[0].downloads[0].after, 'install');
  assert.equal(database.apps[1].downloads[0].folder, 'payloads');
});
