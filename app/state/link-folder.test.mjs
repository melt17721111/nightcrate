import assert from 'node:assert/strict';
import {register} from 'node:module';
import test from 'node:test';

register(new URL('./download-queue-test-loader.mjs', import.meta.url), import.meta.url);
const {checkFolder, choicesFor, folderFormats, folderNameInput, inFolder, kindOf, parentOf, rootOf, subfolders} = await import('./link-folder.js');
const {isItemPage, linkInput, linkRelease} = await import('./link-download.js');
const {DownloadFormats} = await import('../../ps5-react/runtime/js/download-formats.js');

const ROOTS = ['/data', '/mnt/usb0'];
const formats = folderFormats(DownloadFormats);
const link = (filename, folder, after) => linkRelease({url: `https://archive.org/download/item/${filename}`, filename, folder, after});

test('a package installs and an archive unzips and installs by default; anything else is kept', () => {
  assert.deepEqual(choicesFor('pkg'), ['install', 'keep']);
  for (const type of ['zip', '7z', 'rar', 'tar.gz']) assert.deepEqual(choicesFor(type), ['install', 'unzip', 'keep'], type);
  assert.deepEqual(choicesFor('exfat'), ['keep', 'install']);
  assert.deepEqual(choicesFor('binary'), ['keep', 'install']);
  assert.equal(kindOf('tar.gz'), 'archive');
  assert.equal(kindOf('elf'), 'file');
});

test('a picked folder must be on a drive, with no way out of it', () => {
  assert.deepEqual(checkFolder('/data/apps/tools/', ROOTS), {folder: '/data/apps/tools', root: '/data'});
  assert.deepEqual(checkFolder('/mnt/usb0', ROOTS), {folder: '/mnt/usb0', root: '/mnt/usb0'});
  for (const bad of ['/data/../system', '/data/./x', '/data//x', 'data/x', '/system/x', '/mnt/usb1/x', '/data/a\u0000b'])
    assert.throws(() => checkFolder(bad, ROOTS), bad);
  assert.equal(rootOf('/mnt/usb0/x', ['/mnt', '/mnt/usb0']), '/mnt/usb0');
  assert.equal(parentOf('/data/apps/tools', ROOTS), '/data/apps');
  assert.equal(parentOf('/data/apps', ROOTS), '/data');
  assert.equal(parentOf('/data', ROOTS), null);
});

test('a new folder name is one plain part', () => {
  assert.equal(folderNameInput('  My Apps '), 'My Apps');
  for (const bad of ['', '   ', '.hidden', 'a/b', 'a\\b', 'x'.repeat(81), 'what?'])
    assert.throws(() => folderNameInput(bad), JSON.stringify(bad));
});

test('a kept file goes to the folder as it is, whatever it is', () => {
  for (const name of ['tool.zip', 'app.pkg', 'payload.elf', 'game.exfat']) {
    const artifact = formats.artifact(link(name, '/data/stuff', 'keep'), '/data');
    assert.equal(artifact.destination, `/data/stuff/${name}`, name);
    assert.equal(artifact.nextAction, 'downloaded', name);
  }
});

test('an archive unzips in the folder, and installs only when asked', () => {
  const unzip = formats.artifact(link('tool.zip', '/data/stuff', 'unzip'), '/data');
  assert.deepEqual([unzip.destination, unzip.nextAction], ['/data/stuff/tool.zip', 'extraction-required']);
  const install = formats.artifact(link('tool.zip', '/data/stuff', 'install'), '/data');
  assert.equal(install.nextAction, 'extraction-required');
});

test('a package installs from the folder; a game image still goes where ShadowMount looks', () => {
  const pkg = formats.artifact(link('app.pkg', '/mnt/usb0/pkgs', 'install'), '/mnt/usb0');
  assert.deepEqual([pkg.destination, pkg.nextAction], ['/mnt/usb0/pkgs/app.pkg', 'installer-required']);
  const image = formats.artifact(link('game.exfat', '/data/stuff', 'install'), '/data');
  assert.deepEqual([image.destination, image.nextAction], ['/data/homebrew/game.exfat', 'shadowmount']);
});

test('a file whose bytes turn out to be an archive follows the choice too', () => {
  const unknown = link('download', '/data/stuff', 'install');
  assert.equal(formats.artifact(unknown, '/data').destination, '/data/stuff/download');
  const detected = formats.detected(unknown, '/data', 'zip');
  assert.deepEqual([detected.destination, detected.nextAction], ['/data/stuff/download.zip', 'extraction-required']);
});

test(`without a folder of its own a download goes in Nightcrate's folder, never Overdrive's "downloads"`, () => {
  const plain = linkRelease({url: 'https://archive.org/download/item/tool.zip'});
  assert.equal(plain.saveTo, undefined);
  const planned = DownloadFormats.artifact(plain, '/data');
  assert.equal(planned.destination, '/data/downloads/archives/tool.zip', 'the framework plans in downloads');
  assert.deepEqual(formats.artifact(plain, '/data'), {...planned, directory: '/data/Nightcrate/archives', destination: '/data/Nightcrate/archives/tool.zip'});
  const pkg = linkRelease({url: 'https://archive.org/download/item/app.pkg'});
  assert.equal(formats.artifact(pkg, '/mnt/usb0').destination, '/mnt/usb0/Nightcrate/packages/app.pkg');
  assert.equal(formats.detected(linkRelease({url: 'https://archive.org/download/item/blob'}), '/data', 'pkg').destination, '/data/Nightcrate/packages/blob.pkg');
  const image = linkRelease({url: 'https://archive.org/download/item/game.exfat'});
  assert.equal(formats.artifact(image, '/data').destination, '/data/homebrew/game.exfat', 'images stay where ShadowMount mounts them');
});

test('a folder off its drive, or with a way out of it, is not used', () => {
  const elsewhere = link('tool.zip', '/mnt/usb0/stuff', 'keep');
  assert.deepEqual(inFolder(DownloadFormats.artifact(elsewhere, '/data'), elsewhere, '/data'), DownloadFormats.artifact(elsewhere, '/data'));
  const sneaky = {...link('tool.zip', '/data/x', 'keep'), saveTo: '/data/../etc'};
  assert.deepEqual(inFolder(DownloadFormats.artifact(sneaky, '/data'), sneaky, '/data'), DownloadFormats.artifact(sneaky, '/data'));
});

test('an unknown choice is kept as a plain save', () => {
  assert.equal(link('tool.zip', '/data/x', 'explode').after, 'keep');
});

test('subfolders skips files and hidden folders and sorts by name', () => {
  const fs = {readDir: () => [
    {name: 'zeta', isDirectory: true}, {name: '.ps5-react-stage', isDirectory: true},
    {name: 'Alpha', isDirectory: true}, {name: 'notes.txt', isDirectory: false}, {name: 'beta', isDirectory: true}
  ]};
  assert.deepEqual(subfolders(fs, '/data'), ['Alpha', 'beta', 'zeta']);
});

test('an archive.org item page is told apart from a file in it', () => {
  for (const page of ['https://archive.org/download/some-item', 'https://archive.org/download/some-item/', 'https://archive.org/details/some-item',
    'https://www.archive.org/details/some-item?tab=about'])
    assert.equal(isItemPage(page), true, page);
  for (const file of ['https://archive.org/download/some-item/tool.zip', 'https://archive.org/download/some-item/folder/app.pkg', 'https://example.com/download/x'])
    assert.equal(isItemPage(file), false, file);
});

test('a whole link pasted after the address the box starts with is the link used', () => {
  assert.deepEqual(linkInput('https://archive.org/download/https://archive.org/download/item/tool.zip'),
    {kind: 'link', value: 'https://archive.org/download/item/tool.zip', name: 'tool.zip'});
  assert.equal(linkInput('  https://archive.org/download/item/app.pkg ').value, 'https://archive.org/download/item/app.pkg');
});

test(`an archive unzips into Nightcrate's extracted folder, anything kept into its files folder`, async () => {
  const {extractedFolder, filesFolder} = await import('./store-folder.js');
  assert.equal(extractedFolder('/data'), '/data/Nightcrate/extracted');
  assert.equal(extractedFolder('/mnt/usb0/'), '/mnt/usb0/Nightcrate/extracted');
  assert.equal(filesFolder('/mnt/usb0'), '/mnt/usb0/Nightcrate/files');
  const zipped = link('tool.7z', '/data/Nightcrate/extracted', 'install');
  const planned = formats.artifact(zipped, '/data');
  assert.deepEqual([planned.destination, planned.nextAction], ['/data/Nightcrate/extracted/tool.7z', 'extraction-required']);
});
