const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { service, editorPath } = require('../vscode.cjs')
const { folderPlan } = require('../src/folder.js')

test('SSH guidance includes the SFTP root and selected subfolder', () => {
  assert.deepEqual(folderPlan('ssh', '/home/demo/', '/team', 'Team docs'), {
    command: "mkdir -- '/home/demo/team/Team docs'",
    name: 'Team docs',
    parent: '/team',
    path: '/team/Team docs',
  })
  assert.equal(
    folderPlan('ssh', '/', '/', '-test').command,
    "mkdir -- '/-test'",
  )
})
test('no shell commands for RDP, unknown roots or special shell characters', () => {
  for (const root of ['Files', '/../home', '/home//user', '/a\n', '/tmp/$name'])
    assert.equal(folderPlan('ssh', root, '/', 'team').command, null)
  for (const name of [
    "a'b",
    '$var',
    'a; exit',
    'data&more',
    '$(test)',
    '*',
    'a!b',
  ])
    assert.equal(folderPlan('ssh', '/', '/', name).command, null)
  for (const drive of ['Shared Drive', '/home'])
    assert.equal(folderPlan('rdp', drive, '/', 'Team').command, null)
})
test('reject traversal, control characters and ambiguous names', () => {
  for (const name of ['..', '.', '', 'a/b', 'a\\b', 'a\u202Etxt', 'a\r', 'a\n'])
    assert.throws(() => folderPlan('ssh', '/', '/', name))
  assert.throws(() => folderPlan('ssh', '/', '/a/..', 'test'))
})
test('reject editor paths other than installed Windows executables', () => {
  for (const name of [
    null,
    'app.exe',
    'C:\\test.cmd',
    '\\\\host\\share\\x.exe',
    'C:\\a:b.exe',
    'https://example.org/a.exe',
    'C:\\x.exe --args',
  ])
    assert.equal(editorPath(name), null)
})
test('a local editor backup warns without preventing end of edit', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-test-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  let copy
  const api = service(
    root,
    () => 'fixture',
    async (exe, profile, file) => {
      copy = file
    },
  )
  const link = await api.open('notes.txt', 'text')
  fs.writeFileSync(copy + '.bak', 'backup')
  assert.match(api.close(link.id).warning, /backup/)
  assert(!fs.existsSync(copy))
  assert.equal(fs.readFileSync(copy + '.bak', 'utf8'), 'backup')
  assert.match(api.read(link.id).error, /ended/)
})
