const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { service, validName } = require('../vscode.cjs')
const {
  filterFiles,
  byName,
  pageSize,
  fromWire,
  toWire,
} = require('../src/files.js')
function local(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-test-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const launched = []
  const api = service(
    root,
    () => 'fixture',
    async (exe, profile, file) => {
      launched.push({ exe, profile, file })
    },
  )
  return { api, launched, root }
}
test('local editing only accepts individual files and limits size', async (t) => {
  const { api, launched } = local(t)
  for (const name of [
    '../test',
    'a/b',
    'a\\b',
    'demo.code-workspace',
    'a.lnk',
    'a.vsix',
    'NUL',
    'x:ads',
    'x\n',
    'a\u202Eabc',
  ])
    assert(!validName(name))
  for (const content of ['a\0b', 'x'.repeat(2097153)])
    assert((await api.open('file.txt', content)).error)
  assert.equal(launched.length, 0)
})
test('independent local copies are addressed by opaque IDs and cleaned up', async (t) => {
  const { api, launched } = local(t)
  const a = await api.open('dev.conf', 'one'),
    b = await api.open('dev.conf', 'two')
  assert.notEqual(a.id, b.id)
  assert.notEqual(launched[0].file, launched[1].file)
  assert.deepEqual(api.read(a.id, a.hash), { unchanged: true })
  assert.ok(api.read(launched[0].file).error)
  fs.writeFileSync(launched[0].file, 'edited\r\n')
  assert.equal(api.read(a.id, a.hash).text, 'edited\r\n')
  assert.equal(api.read(b.id).text, 'two')
  const prefs = JSON.parse(
    fs.readFileSync(path.join(launched[0].profile, 'User/settings.json')),
  )
  assert.equal(prefs['telemetry.telemetryLevel'], 'off')
  assert.equal(prefs['workbench.localHistory.enabled'], false)
  api.close(a.id)
  assert.ok(api.read(a.id).error)
  assert.equal(fs.existsSync(launched[0].file), false)
  assert.deepEqual(api.clear(), [])
  assert.equal(fs.existsSync(launched[1].file), false)
})
test('changed local copy cannot redirect reads or import binary data', async (t) => {
  const { api, launched, root } = local(t)
  const link = await api.open('dev.conf', 'x')
  const { file } = launched[0]
  fs.writeFileSync(file, Buffer.from([0, 1, 2]))
  assert.ok(api.read(link.id).error)
  fs.writeFileSync(file, Buffer.from([255]))
  assert.ok(api.read(link.id).error)
  const unrelated = path.join(root, 'other')
  fs.writeFileSync(unrelated, 'do not read')
  fs.unlinkSync(file)
  fs.linkSync(unrelated, file)
  assert.ok(api.read(link.id).error)
  api.close(link.id)
  assert.equal(fs.readFileSync(unrelated, 'utf8'), 'do not read')
})
test('missing VS Code never creates a working copy', async (t) => {
  const { root } = local(t)
  const api = service(root, () => null)
  assert.match((await api.open('file.txt', 'text')).error, /not found/)
  assert.deepEqual(fs.readdirSync(root), [])
})
test('all pages are searched and folders sort before files', () => {
  const entries = Array.from({ length: pageSize * 3 }, (_, n) => ({
    name: 'Item ' + n,
    dir: false,
  }))
  entries.push({ name: 'Folder', dir: true }, { name: '.secret', dir: false })
  const visible = filterFiles(entries, true, '').sort(byName)
  assert.equal(visible[0].name, 'Folder')
  assert.equal(visible[3].name, 'Item 2')
  assert.equal(visible.length, pageSize * 3 + 1)
  assert.equal(filterFiles(entries, true, 'item 299').length, 1)
})
test('wire conversion preserves multi-chunk binary data', () => {
  const block = Uint8Array.from({ length: 6048 }, (_, i) => i % 256)
  assert.deepEqual(fromWire(toWire(block)), block)
})
