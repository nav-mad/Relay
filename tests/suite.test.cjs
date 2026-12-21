const { test } = require('node:test')
const assert = require('node:assert/strict')
const os = require('node:os'),
  fs = require('node:fs'),
  path = require('node:path')
const {
  library,
  batches,
  batchNames,
  validateLibrary,
} = require('../tools.cjs')
const { compareLines } = require('../src/diff.js')
const actor = {
  base: 'https://gateway.example.org/guacamole',
  username: 'test',
  dataSource: 'userdb',
}
const items = {
  favorites: ['host'],
  bookmarks: [{ scope: 'host', path: '/logs' }],
  snippets: [{ title: 'Show folder', text: 'pwd' }],
}
function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-suite-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}
test('storage unavailable keeps explicit preferences in memory only', (t) => {
  const dir = scratch(t),
    store = library(dir, actor, null)
  store.save(items)
  assert.deepEqual(store.state.items, items)
  assert.equal(store.state.persistent, false)
  assert.deepEqual(fs.readdirSync(dir), [])
})
test('saved items use the platform protector with per-account and gateway scope', (t) => {
  const dir = scratch(t)
  const records = []
  const mock = {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from([records.push(s) - 1]),
    decryptString: (b) => records[b[0]],
  }
  const store = library(dir, actor, mock)
  store.save(items)
  assert.equal(store.state.persistent, true)
  assert.deepEqual(library(dir, actor, mock).state.items, items)
  for (const change of [
    { base: actor.base + '/alt' },
    { username: 'another' },
    { dataSource: 'other' },
  ])
    assert.deepEqual(
      library(dir, { ...actor, ...change }, mock).state.items.favorites,
      [],
    )
  const file = path.join(dir, fs.readdirSync(dir)[0])
  assert.equal(fs.readFileSync(file).length, 1)
  fs.writeFileSync(file, Buffer.from([80]))
  const locked = library(dir, actor, mock)
  assert.equal(locked.state.persistent, false)
  locked.save(items)
  assert.deepEqual(fs.readFileSync(file), Buffer.from([80]))
})
test('reject multiline snippets, control keys and traversal in bookmarks', () => {
  for (const text of [
    'x\ry',
    'echo\n',
    '\t',
    '\x1b[1~',
    '\u2028',
    'x'.repeat(4097),
  ])
    assert.throws(() =>
      validateLibrary({ ...items, snippets: [{ title: 'x', text }] }),
    )
  for (const path of ['../x', '/a/../b', '/c\\foo', '/a/', '//share'])
    assert.throws(() =>
      validateLibrary({ ...items, bookmarks: [{ scope: 'a', path }] }),
    )
  assert.deepEqual(validateLibrary({ ...items, token: 'ignored' }), items)
})
test('batch filenames are plain, unique and limited', () => {
  for (const input of [
    [],
    ['x', 'X'],
    ['..'],
    ['A/B'],
    ['../d.txt'],
    ['nul.txt'],
    ['a:b'],
    ['a.exe'],
    Array.from({ length: 101 }, (_, i) => String(i)),
  ])
    assert.throws(() => batchNames(input))
  assert.deepEqual(batchNames(['one.txt', 'two.txt']), ['one.txt', 'two.txt'])
})
test('batches only write approved names once and keep existing files', async (t) => {
  const dir = scratch(t),
    api = batches(),
    data = new Uint8Array([42]).buffer
  fs.writeFileSync(path.join(dir, 'existing.txt'), 'keep')
  const id = api.grant(dir, ['existing.txt', 'new.txt', 'last.txt'])
  await assert.rejects(api.save(id, 'existing.txt', data), /Already exists/)
  assert.equal(fs.readFileSync(path.join(dir, 'existing.txt'), 'utf8'), 'keep')
  await assert.rejects(api.save(id, 'wrong.txt', data))
  await api.save(id, 'new.txt', data)
  assert.deepEqual(
    fs.readFileSync(path.join(dir, 'new.txt')),
    Buffer.from([42]),
  )
  await assert.rejects(api.save(id, 'new.txt', data))
  api.close(id)
  await assert.rejects(api.save(id, 'last.txt', data))
})
test('comparison aligns insertions, replacements and trailing line breaks', () => {
  const d = compareLines('a\nb\nc\nd', 'a\nx\nb\nC\nd\n')
  assert.deepEqual(d.changes, [1, 3, 5])
  assert.deepEqual(d.rows[1], [null, 1, true])
  assert.deepEqual(d.rows[3], [2, 3, true])
  assert.deepEqual(compareLines('', '').changes, [])
})
test('diff preserves original line order and data, including repeated lines and large inputs', () => {
  function check(a, b) {
    const { rows, changes } = compareLines(a, b)
    const aa = a.split('\n'),
      bb = b.split('\n')
    assert.deepEqual(
      rows.flatMap(([i]) => (i === null ? [] : [aa[i]])),
      aa,
    )
    assert.deepEqual(
      rows.flatMap(([, i]) => (i === null ? [] : [bb[i]])),
      bb,
    )
    for (const [i, j, d] of rows) if (!d) assert.equal(aa[i], bb[j])
    assert.equal(changes.length === 0, a === b)
  }
  for (let i = 0; i < 100; i++)
    check(
      Array.from({ length: i % 13 }, (_, k) => (i * k) % 3).join('\n'),
      Array.from({ length: i % 17 }, (_, k) => (i + k) % 4).join('\n'),
    )
  check('A\n'.repeat(2000) + 'same\nfirst', 'B\n'.repeat(2000) + 'same\nsecond')
  assert.throws(() => compareLines('\n'.repeat(100000), 'x'))
})
