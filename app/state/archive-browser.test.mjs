// The header's + opens archive.org in the console's browser and catches the file pressed there
// (archive-browser.js). The capture, the browser, HTTP and the account are stand-ins here.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import test from 'node:test';

register(new URL('./download-queue-test-loader.mjs', import.meta.url), import.meta.url);
const {createArchivePicker, downloadLink} = await import('./archive-browser.js');

const server = 'https://dn710002.ca.archive.org/0/items/freedoom-0.13.0/freedm-0.13.0.zip';
const link = 'https://archive.org/download/freedoom-0.13.0/freedm-0.13.0.zip';

// BrowserCapture as the native layer runs it: one capture at a time, each settled by the test.
function fakeCapture() {
  const tasks = [];
  return {
    tasks,
    capture(options) {
      if (tasks.some(task => !task.settled)) throw new Error('browser.capture: A browser capture is already running; wait for its completion.');
      let resolve, reject;
      const listeners = new Set();
      let snapshot = {state: 'queued'};
      const done = new Promise((res, rej) => { resolve = res; reject = rej; });
      done.catch(() => {});
      const tell = next => { snapshot = next; for (const listener of [...listeners]) listener(snapshot); };
      const task = {
        options, done, settled: false, cancelled: false,
        get snapshot() { return snapshot; },
        subscribe(listener) { listeners.add(listener); listener(snapshot); return () => listeners.delete(listener); },
        cancel() { if (task.settled) return; task.cancelled = true; task.fail('cancelled', 'AbortError'); },
        arm() { tell({state: 'capturing'}); },
        find(url) { task.settled = true; tell({state: 'completed', url}); resolve({url}); },
        fail(message, name = 'Error') {
          task.settled = true;
          tell({state: name === 'AbortError' ? 'cancelled' : 'failed'});
          reject(Object.assign(new Error(`BrowserCapture.capture: ${message}`), {name}));
        },
      };
      tasks.push(task);
      return task;
    },
  };
}

function fixture({opens = true, answer, account} = {}) {
  const browserCapture = fakeCapture();
  const opened = [], states = [], requests = [];
  let clock = 0;
  const picker = createArchivePicker({
    browserCapture,
    linking: {openURL(url) { opened.push(url); return opens; }},
    http: {async request(url, options) {
      requests.push({url, options});
      if (answer instanceof Error) throw answer;
      return answer ?? {status: 206, ok: true, headers: {'content-range': 'bytes 0-0/11331651', 'content-length': '1'}, text: async () => 'x'};
    }},
    account,
    now: () => clock,
    log: () => {},
  });
  return {picker, browserCapture, opened, states, requests, tick(ms) { clock += ms; }, pick: () => picker.pick({onState: state => states.push(state)})};
}

async function until(predicate) {
  for (let i = 0; i < 200; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 2));
  }
  throw new Error('condition timed out');
}

test("a file server's address becomes the item's own download link", () => {
  assert.equal(downloadLink(server), link);
  assert.equal(downloadLink('https://ia600506.us.archive.org/16/items/my-homebrew/sub/My%20Tool%20%28v1.2%29.pkg'),
    'https://archive.org/download/my-homebrew/sub/My%20Tool%20%28v1.2%29.pkg');
  assert.equal(downloadLink('https://ia800100.us.archive.org/3/items/my-homebrew/Store.exfat?download=1'),
    'https://archive.org/download/my-homebrew/Store.exfat');
  assert.equal(downloadLink(link), null);
  assert.equal(downloadLink('https://ia800100.us.archive.org.evil.test/3/items/x/a.zip'), null);
  assert.equal(downloadLink('https://ia800100.us.archive.org/3/items/x/'), null);
  assert.equal(downloadLink(undefined), null);
});

test('the browser opens on archive.org only once the capture is armed, and the pressed file comes back', async () => {
  const f = fixture();
  const session = f.pick();
  await until(() => f.browserCapture.tasks.length === 1);
  const [task] = f.browserCapture.tasks;
  assert.deepEqual(task.options, {prefix: 'https://', suffix: '/archive.org', timeoutSeconds: 300, rejected: [], resume: false});
  assert.deepEqual(f.opened, [], 'nothing opens while the capture fingerprints what the browser already holds');
  task.arm();
  await until(() => f.opened.length === 1);
  assert.deepEqual(f.opened, ['https://archive.org/']);
  task.find(server);
  assert.deepEqual(await session.done, {server, url: link, filename: 'freedm-0.13.0.zip'});
  assert.deepEqual(f.states, ['preparing', 'waiting', 'checking']);
});

test('a capture that cannot start says why and never opens the browser', async () => {
  const f = fixture();
  const session = f.pick();
  await until(() => f.browserCapture.tasks.length === 1);
  f.browserCapture.tasks[0].fail('Browser capture requires a PS5 with an ELF loader on port 9021.');
  await assert.rejects(session.done, error => error.code === 'capture' && error.message === 'Browser capture requires a PS5 with an ELF loader on port 9021.');
  assert.deepEqual(f.opened, []);
});

test('a browser that does not open is reported, and its capture stopped', async () => {
  const f = fixture({opens: false});
  const session = f.pick();
  await until(() => f.browserCapture.tasks.length === 1);
  f.browserCapture.tasks[0].arm();
  await assert.rejects(session.done, error => error.code === 'browser');
  assert.equal(f.browserCapture.tasks[0].cancelled, true);
});

test('a capture that runs out of time watches again, without opening the page again', async () => {
  const f = fixture();
  const session = f.pick();
  await until(() => f.browserCapture.tasks.length === 1);
  f.browserCapture.tasks[0].arm();
  await until(() => f.opened.length === 1);
  f.tick(300e3);
  f.browserCapture.tasks[0].fail('Browser capture timed out.');
  await until(() => f.browserCapture.tasks.length === 2);
  const again = f.browserCapture.tasks[1];
  assert.equal(again.options.resume, true, 'the first pass\u2019s fingerprints are kept');
  again.arm();
  again.find(server);
  assert.equal((await session.done).url, link);
  assert.equal(f.opened.length, 1);
});

test('three quick failures in a row are reported instead of watched again', async () => {
  const f = fixture();
  const session = f.pick();
  await until(() => f.browserCapture.tasks.length === 1);
  f.browserCapture.tasks[0].arm();
  await until(() => f.opened.length === 1);
  for (let attempt = 0; attempt < 3; attempt++) {
    await until(() => f.browserCapture.tasks.length === attempt + 1);
    f.browserCapture.tasks[attempt].fail('Browser memory reads failed. Check the jailbreak and retry.');
  }
  await assert.rejects(session.done, error => error.code === 'capture' && /memory reads failed/.test(error.message));
  assert.equal(f.browserCapture.tasks.length, 3);
});

test('nothing picked for half an hour ends the watch', async () => {
  const f = fixture();
  const session = f.pick();
  await until(() => f.browserCapture.tasks.length === 1);
  f.browserCapture.tasks[0].arm();
  await until(() => f.opened.length === 1);
  for (let attempt = 0; attempt < 6; attempt++) {
    await until(() => f.browserCapture.tasks.length === attempt + 1);
    f.tick(300e3);
    f.browserCapture.tasks[attempt].fail('Browser capture timed out.');
  }
  await assert.rejects(session.done, error => error.code === 'expired');
});

test('Cancel ends the session, and the next one starts only once its capture has finished', async () => {
  const f = fixture();
  const first = f.pick();
  await until(() => f.browserCapture.tasks.length === 1);
  f.browserCapture.tasks[0].arm();
  await until(() => f.opened.length === 1);
  first.cancel();
  const second = f.pick();
  assert.equal(await first.done, null);
  await until(() => f.browserCapture.tasks.length === 2);
  assert.equal(f.browserCapture.tasks[0].cancelled, true);
  assert.equal(f.browserCapture.tasks[1].options.resume, false, 'a new session fingerprints the browser again');
  second.cancel();
  assert.equal(await second.done, null);
});

test('Open archive.org again reopens the page only once it was opened', async () => {
  const f = fixture();
  const session = f.pick();
  await until(() => f.browserCapture.tasks.length === 1);
  assert.equal(session.reopen(), false);
  f.browserCapture.tasks[0].arm();
  await until(() => f.opened.length === 1);
  assert.equal(session.reopen(), true);
  assert.deepEqual(f.opened, ['https://archive.org/', 'https://archive.org/']);
  assert.equal(f.browserCapture.tasks.length, 1, 'reopening never starts another capture');
  session.cancel();
  await session.done;
});

test('a picked file is checked with one byte from its server, which gives its size', async () => {
  const f = fixture();
  const file = await f.picker.check({server, url: link, filename: 'freedm-0.13.0.zip'});
  assert.deepEqual(file, {url: link, filename: 'freedm-0.13.0.zip', sizeBytes: 11331651});
  assert.equal(f.requests[0].url, server);
  assert.deepEqual(f.requests[0].options, {method: 'GET', headers: {Range: 'bytes=0-0'}, maxBytes: 8192, followRedirects: false});
});

test('a file only a signed-in account may download says so', async () => {
  for (const status of [401, 403]) {
    const f = fixture({answer: {status, ok: false, headers: {}, text: async () => ''}});
    await assert.rejects(f.picker.check({server, url: link, filename: 'x.zip'}), error => error.code === 'locked');
  }
});

test("with Nightcrate's archive.org account set, the check carries its cookies", async () => {
  const asked = [];
  const account = {enabled: () => true, async headersFor(url) { asked.push(url); return {Cookie: 'logged-in-user=a; logged-in-sig=b'}; }};
  const f = fixture({account});
  await f.picker.check({server, url: link, filename: 'x.zip'});
  assert.deepEqual(asked, [server]);
  assert.equal(f.requests[0].options.headers.Cookie, 'logged-in-user=a; logged-in-sig=b');
  const refused = fixture({account: {enabled: () => true, async headersFor() { throw new Error('Archive.org refused that password.'); }}});
  await assert.rejects(refused.picker.check({server, url: link, filename: 'x.zip'}), error => error.code === 'locked' && /password/.test(error.message));
  const denied = fixture({account, answer: {status: 403, ok: false, headers: {}, text: async () => ''}});
  await assert.rejects(denied.picker.check({server, url: link, filename: 'x.zip'}), error => error.code === 'locked' && /your account/.test(error.message));
});

test('a check that fails for another reason leaves the file to the download, with no size', async () => {
  const f = fixture({answer: new Error('Http.request: timed out')});
  assert.deepEqual(await f.picker.check({server, url: link, filename: 'x.zip'}), {url: link, filename: 'x.zip', sizeBytes: 0});
  const odd = fixture({answer: {status: 503, ok: false, headers: {}, text: async () => ''}});
  assert.equal((await odd.picker.check({server, url: link, filename: 'x.zip'})).sizeBytes, 0);
});
