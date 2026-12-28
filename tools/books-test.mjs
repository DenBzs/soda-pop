import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { openBooks, scopedTerms, learn, books, rules, imported } from '../src/addons/translator/notebooks.js';
import { pickGlossaryEntries } from '../src/addons/translator/glossary-prompt.js';
const { window: w } = new JSDOM('<html><body></body></html>');
Object.assign(globalThis, {
  document: w.document,
  Option: w.Option,
  alert: (m) => {
    throw Error(m);
  },
  prompt: () => '개인',
  confirm: () => true,
});
w.HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
w.HTMLDialogElement.prototype.close = function () {
  this.open = false;
  this.remove();
};
const s = {
  glossary_entries: [
    { id: '1', scope: 'global', src: 'Will', dst: '공통', exact: true },
    { id: '2', scope: 'A', src: 'Stark', dst: '스타크' },
  ],
};
const c = { chatId: 'abc', chatMetadata: {}, characters: [{ avatar: 'A' }, { avatar: 'B' }], characterId: 0 };
const first = () =>
  pickGlossaryEntries(...scopedTerms(s, c, [c.characters[c.characterId].avatar], [])).find(
    (e) => e.src === 'Will',
  )?.dst;
const ui = () =>
  openBooks(
    s,
    () => c,
    () => {},
    () => {},
    async () => '{"voices":"Tony = 반말"}',
    async () => [],
    {
      put: (scope, src, dst, id, q, exact) =>
        s.glossary_entries.push({ scope, src, dst, id: id || '3', exact }),
      remove: (id) => (s.glossary_entries = s.glossary_entries.filter((e) => e.id !== id)),
      refresh() {},
    },
  );
const click = (t) => [...document.querySelectorAll('button')].find((x) => x.textContent === t).onclick();
const page = (v) => {
  const el = document.querySelector('select');
  el.value = v;
  el.onchange();
};
const edit = (i, v) => {
  const x = document.querySelector(i===0?'[data-field=words] textarea':'[data-field=voices] textarea');
  x.value = v;
  x.oninput();
};
ui();
assert.equal(document.querySelector('[data-field=words] textarea').value, 'Stark = 스타크');
await click('수정');
await click('AI 낱말·말씨');
await click('모두 저장');
assert.equal(first(), '개인');
assert.equal(s.glossary_entries[2].exact, true);
c.characterId = 1;
assert.equal(first(), '공통');
c.characterId = 0;
ui();
assert.match(document.querySelector('[data-field=words] textarea').value, /개인/);
page('chat');
edit(0, 'Will = 채팅');
edit(2, 'Tony = 존댓말');
await click('모두 저장');
assert.equal(first(), '채팅');
assert.match(rules(books(s, c), 'Tony'), /존댓말/);
assert.doesNotMatch(rules(books(s, c), 'Tony'), /반말/);
c.chatMetadata = {};
assert.equal(first(), '개인');
assert.match(rules(books(s, c), 'Tony'), /반말/);
c.chatMetadata.sodaBooksV1 = { skip: true };
assert.equal(first(), '공통');
assert.equal(
  books(s, c).some((b) => b.voices),
  false,
);
c.chatMetadata = {};
ui();
edit(0, 'Stark = 스타크');
await click('모두 저장');
assert.equal(first(), '공통');
assert(!learn(s, c, {}, 'a', 'b'));
s.sodaBooksV1['@A'].learn = true;
assert(learn(s, c, {}, 'a', 'b'));
assert.match(rules(books(s, c), 'test'), /before/);
assert.match(
  imported({ app: 'naratmal-book', version: 1, book: { words: [{ source: 'ABC', target: '정답' }] } }).words,
  /정답/,
);
console.log('OK');
import { preserveCase, glossaryLines } from '../src/addons/translator/glossary-match.js';
const terms = [{ src: 'hey', dst: 'hey' }];
assert.equal(preserveCase(terms, 'hey Hey HEY', 'hey hey hey'), 'hey Hey HEY');
assert.equal(preserveCase(terms, 'Hey', '<i title="hey">hey</i>'), ' <i title="hey">Hey</i>'.trim());
assert.match(glossaryLines(terms, 'Hey!').lines[0], /Hey → Hey/);
assert.deepEqual(glossaryLines([{ ...terms[0], exact: true }], 'Hey!').lines, []);
import {chatBook} from '../src/addons/translator/notebooks.js';
assert.equal(chatBook({llmRulePrompt:'A',sodaBooksV1:{instruction:'A'}}).instruction,'A');
assert.equal(chatBook({llmRulePrompt:'A',sodaBooksV1:{instruction:'B'}}).instruction,'A\n\nB');
import {keepWords} from '../src/addons/translator/notebooks.js';
const protect=keepWords([{keep:'hey\nC++'}]);
const kept=[];
assert.equal(protect('hey Hey HEY they C++ [[__VAR_2__]]',m=>{kept.push(m);return '#'}),'# # # they # [[__VAR_2__]]');
assert.deepEqual(kept,['hey','Hey','HEY','C++']);
assert.match(rules([{banned:'당신 = 너'}],'hi'),/Use instead: "너"/);
