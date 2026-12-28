// Nightcrate asks what to do with each file once it is down (download-queue.js decide): it waits in
// Nightcrate/files, or the folder picked, until the user installs it or keeps it.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import test from 'node:test';

register(new URL('./download-queue-test-loader.mjs', import.meta.url), import.meta.url);
const {createDownloadQueue} = await import('./download-queue.js');
const {folderFormats} = await import('./link-folder.js');
const {DownloadFormats} = await import('../../ps5-react/runtime/js/download-formats.js');

function harness({filename, after, folder, inspections = [], options} = {}) {
  const files = new Map();
  const dirs = new Set(['/data']);
  const root = '/data';
  const extractions = [];
  const fs = {
    exists: path => dirs.has(path) || files.has(path),
    stat: path => dirs.has(path) ? {isDirectory: true, device: 'dev', inode: 'root', modified: 0} :
      files.has(path) ? {isFile: true, size: 4096, modified: 0} : null,
    diskUsage: () => ({free: 1024 ** 4}),
    mkdir: path => { dirs.add(path); },
    writeFile: (path, data) => { files.set(path, data); },
    readFile: path => files.get(path) ?? '',
    rename: (source, target) => { if (files.has(source)) { files.set(target, files.get(source)); files.delete(source); } },
    readDir: () => [],
    removeAsync: async path => { files.delete(path); dirs.delete(path); },
  };
  const downloads = {
    enqueue({destination}) {
      files.set(destination, 'bytes');
      return {done: Promise.resolve({written: 4096}), snapshot: {state: 'completed'}, subscribe: () => () => {}, cancel: () => {}};
    },
  };
  const archives = {
    supportsAsyncInspection: true,
    inspect: () => { throw new Error('synchronous read used'); },
    async inspectAsync() {
      const next = inspections.shift();
      if (!next) throw new Error('native worker unavailable');
      return next;
    },
    extract(options) {
      extractions.push(options);
      return {done: Promise.resolve({artifacts: []}), subscribe: () => () => {}, cancel: () => {}};
    },
  };
  const queue = createDownloadQueue({
    fs, downloads, archives, formats: folderFormats(DownloadFormats),
    dataDir: root, platform: 'desktop', storeFolder: 'Nightcrate', askAfter: true,
    notifications: {show() {}}, power: {keepAwake() {}},
    sources: {resolve: async entry => ({url: entry.url})},
  });
  const release = {
    id: 'r1', filename, url: `https://archive.org/download/my-homebrew/${filename}`, format: filename.replace(/^[^.]*\./, '').toLowerCase(),
    link: true, ...after ? {after} : {}, ...folder ? {saveTo: `${root}/${folder}`} : {},
  };
  if (!/\.(?:pkg|zip|7z|rar|ffpkg|exfat)$/i.test(filename)) release.format = 'binary';
  const id = queue.enqueue({id: 'db-test-app', title: 'App'}, release, root, options);
  return {queue, id, files, extractions, root};
}

async function until(fixture, states) {
  for (const stop = Date.now() + 10000; Date.now() < stop;) {
    const job = fixture.queue.snapshot().find(item => item.id === fixture.id);
    if (states.includes(job?.state)) return job;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  throw new Error(`Queue did not reach ${states.join(' or ')}`);
}

test('a package waits in Nightcrate/files for the choice, then goes on to install', async () => {
  const fixture = harness({filename: 'tool.pkg'});
  const job = await until(fixture, ['choice-required', 'failed']);
  assert.equal(job.state, 'choice-required', job.error);
  assert.equal(job.downloadDestination, '/data/Nightcrate/files/tool.pkg');
  assert.deepEqual(job.choices, ['install', 'keep']);
  assert.equal(job.release.after, 'ask');
  assert.throws(() => fixture.queue.decide(fixture.id, 'unzip'), /can't be done/);
  fixture.queue.decide(fixture.id, 'install');
  const done = await until(fixture, ['installer-required', 'failed']);
  assert.equal(done.state, 'installer-required', done.error);
  assert.equal(done.downloadDestination, '/data/Nightcrate/files/tool.pkg');
});

test('keep leaves the file as it downloaded, where it downloaded', async () => {
  const fixture = harness({filename: 'tools.zip', folder: 'payloads'});
  const job = await until(fixture, ['choice-required', 'failed']);
  assert.equal(job.state, 'choice-required', job.error);
  assert.deepEqual(job.choices, ['install', 'unzip', 'keep']);
  assert.equal(job.downloadDestination, '/data/payloads/tools.zip');
  fixture.queue.decide(fixture.id, 'keep');
  const kept = fixture.queue.snapshot().find(item => item.id === fixture.id);
  assert.equal(kept.state, 'file-downloaded');
  assert.equal(kept.release.after, 'keep');
  assert.equal(fixture.files.has('/data/payloads/tools.zip'), true);
  assert.equal(fixture.extractions.length, 0);
});

test('an image waits outside homebrew, and moves there only when it is installed', async () => {
  const fixture = harness({filename: 'game.ffpkg'});
  const job = await until(fixture, ['choice-required', 'failed']);
  assert.equal(job.state, 'choice-required', job.error);
  assert.equal(job.downloadDestination, '/data/Nightcrate/files/game.ffpkg');
  assert.equal(fixture.files.has('/data/homebrew/game.ffpkg'), false);
  fixture.queue.decide(fixture.id, 'install');
  const done = await until(fixture, ['downloaded', 'failed']);
  assert.equal(done.state, 'downloaded', done.error);
  assert.equal(done.downloadDestination, '/data/homebrew/game.ffpkg');
  assert.equal(fixture.files.has('/data/homebrew/game.ffpkg'), true);
  assert.equal(fixture.files.has('/data/Nightcrate/files/game.ffpkg'), false);
});

test('an archive that waited in Nightcrate/files unzips into Nightcrate/extracted', async () => {
  const fixture = harness({filename: 'tools.7z'});
  await until(fixture, ['choice-required', 'failed']);
  fixture.queue.decide(fixture.id, 'install');
  await until(fixture, ['extracted', 'failed', 'file-downloaded']);
  assert.equal(fixture.extractions.length, 1);
  assert.match(fixture.extractions[0].destination, /^\/data\/Nightcrate\/extracted\/tools/);
});

test('an archive in a folder the user picked unzips there', async () => {
  const fixture = harness({filename: 'tools.zip', folder: 'payloads'});
  await until(fixture, ['choice-required', 'failed']);
  fixture.queue.decide(fixture.id, 'unzip');
  await until(fixture, ['extracted', 'failed', 'file-downloaded']);
  assert.equal(fixture.extractions.length, 1);
  assert.match(fixture.extractions[0].destination, /^\/data\/payloads\/tools/);
});

test('a file nothing installs is kept without a question', async () => {
  const fixture = harness({filename: 'notes.txt'});
  const job = await until(fixture, ['file-downloaded', 'choice-required', 'failed']);
  assert.equal(job.state, 'file-downloaded', job.error);
  assert.equal(job.downloadDestination, '/data/Nightcrate/files/notes.txt');
  assert.equal(job.release.after, 'keep');
  assert.ok(job.message, 'the row says where it was kept');
});

test('a file whose headers say package is asked about as one', async () => {
  const fixture = harness({filename: 'download', inspections: [{kind: 'pkg'}]});
  const job = await until(fixture, ['file-downloaded', 'choice-required', 'failed']);
  assert.equal(job.state, 'choice-required', job.error);
  assert.deepEqual(job.choices, ['install', 'keep']);
});

// A package from a link picked on archive.org or pasted installs as soon as it is down (link-adder.jsx).
test('a package queued with ask off installs at once, as in Overdrive, with no question', async () => {
  const fixture = harness({filename: 'tool.pkg', options: {ask: false}});
  const job = await until(fixture, ['installer-required', 'choice-required', 'failed']);
  assert.equal(job.state, 'installer-required', job.error);
  assert.equal(job.release.after, undefined);
  assert.equal(job.downloadDestination, '/data/Nightcrate/packages/tool.pkg');
});

test('what the catalog suggested is only offered first', async () => {
  const fixture = harness({filename: 'tool.pkg', after: 'keep'});
  const job = await until(fixture, ['choice-required', 'failed']);
  assert.equal(job.state, 'choice-required', job.error);
  assert.equal(job.release.suggested, 'keep');
});
