import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { transformWithEsbuild } from 'vite';

const source = new URL('../src/adapters/observeTimedText.ts', import.meta.url);
const { code } = await transformWithEsbuild(await readFile(source, 'utf8'), source.pathname);
const { observeTimedText } = await import('data:text/javascript,' + encodeURIComponent(code));

const relative = '/api/timedtext?v=video&lang=en';
const absolute = 'https://www.youtube.com' + relative;
const location = { href: 'https://www.youtube.com/watch?v=video' };

test('fetch keeps its original promise and body, sharing one observer per page', async () => {
  let request;
  const fetch = () => (request = Promise.resolve(new Response('captions')));
  const win = { location, fetch };
  const seen = [];
  const stopFirst = observeTimedText(win, () => { throw Error('bad listener'); });
  const wrapped = win.fetch;
  const stopSecond = observeTimedText(win, (...args) => seen.push(args));
  assert.equal(win.fetch, wrapped);
  for (const input of [relative, new URL(absolute), { url: absolute }]) {
    const original = win.fetch(input);
    assert.equal(original, request);
    assert.equal(await (await original).text(), 'captions');
  }
  await setImmediate();
  assert.deepEqual(seen, Array(3).fill([absolute, 'captions']));
  stopFirst();
  assert.equal(win.fetch, wrapped);
  stopSecond();
  assert.equal(win.fetch, fetch);
});

test('skip unrelated requests and failed loads without touching their responses', async () => {
  let clones = 0;
  const win = {
    location,
    async fetch(url) {
      return { ok: url !== relative, clone() { clones++; } };
    },
  };
  const stop = observeTimedText(win, () => {});
  const wrapped = win.fetch;
  await win.fetch('https://notyoutube.com' + relative);
  await win.fetch('/redirect?next=' + relative);
  await win.fetch(relative);
  assert.equal(clones, 0);
  const otherHook = win.fetch = (...args) => wrapped(...args);
  stop();
  assert.equal(win.fetch, otherHook);
  await win.fetch(absolute);
  assert.equal(clones, 0);
});

test('XHR handles text, JSON and reuse after an aborted request', () => {
  class XMLHttpRequest extends EventTarget {
    status = 200;
    open(...args) { this.args = args; }
    load() { this.dispatchEvent(new Event('load')); }
  }
  const win = { location, XMLHttpRequest };
  const seen = [];
  const open = XMLHttpRequest.prototype.open;
  const stop = observeTimedText(win, (...args) => seen.push(args));
  const xhr = new XMLHttpRequest();
  xhr.open('GET', relative);
  xhr.open('POST', '/other');
  xhr.load();
  xhr.open('GET', new URL(absolute));
  xhr.responseText = 'text';
  xhr.load();
  xhr.open('GET', relative, true);
  assert.deepEqual(xhr.args, ['GET', relative, true]);
  xhr.responseType = 'json';
  xhr.response = { events: [] };
  xhr.load();
  xhr.open('GET', relative);
  stop();
  xhr.load();
  assert.deepEqual(seen, [[absolute, 'text'], [absolute, xhr.response]]);
  assert.equal(XMLHttpRequest.prototype.open, open);
});
