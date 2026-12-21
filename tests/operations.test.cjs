const { test } = require('node:test')
const assert = require('node:assert/strict')
const {
  planAction,
  checkBefore,
  checkResult,
  copyName,
} = require('../src/operations.js')
const item = (path, dir = false) => ({ path, name: path.split('/').pop(), dir })
const file = item('/reports/file.txt')
const dir = item('/reports', true)
const ssh = (op, f, to) => planAction(op, 'ssh', '/home/demo/', f, to)
test('SSH uses an interactive single-file removal and nonrecursive empty folder removal', () => {
  assert.equal(
    ssh('delete', file).command,
    "rm -i -- '/home/demo/reports/file.txt'",
  )
  assert.equal(ssh('delete', dir).command, "rmdir -- '/home/demo/reports'")
  assert.equal(
    ssh('rename', file, 'new report.txt').command,
    "mv -nT -- '/home/demo/reports/file.txt' '/home/demo/reports/new report.txt'",
  )
})
test('unknown drive, RDP and special paths never get shell commands', () => {
  for (const [protocol, drive] of [
    ['rdp', '/'],
    ['ssh', 'Files'],
    ['ssh', '/path//tmp'],
    ['vnc', '/'],
  ])
    assert.equal(planAction('delete', protocol, drive, file).command, null)
  for (const name of [
    "a'b",
    'x;y',
    '$name',
    '(foo)',
    'a*',
    'two|files',
    'name!',
  ]) {
    assert.equal(ssh('delete', item('/' + name)).command, null)
    assert.equal(ssh('rename', file, name).command, null)
  }
})
test('reject ambiguous names and untrusted traversal paths', () => {
  for (const x of [
    '.',
    '..',
    '',
    'a/b',
    '/',
    'a\\b',
    'test\r',
    't\u202efoo',
    'test\ncat',
    'file.txt',
    'FILE.txt',
    'file.txt ',
  ])
    assert.throws(() => ssh('rename', file, x))
  for (const x of ['/a/../b', '/./a', '/\u200blet/a', '//a', '/'])
    assert.throws(() => ssh('delete', item(x)))
  assert.throws(() =>
    planAction('rename', 'rdp', 'Shared Drive', file, 'NUL.txt'),
  )
  assert.throws(() =>
    planAction('rename', 'rdp', 'Shared Drive', file, 'out:stream'),
  )
})
test('verify the selected entry and protect open tabs, child files and destination names', () => {
  const task = ssh('rename', dir, 'reports2')
  assert.throws(() => checkBefore(task, [], []))
  assert.throws(() => checkBefore(task, [item(dir.path)], []))
  assert.throws(() => checkBefore(task, [dir, item('/REPORTS2')], []))
  assert.throws(() => checkBefore(task, [dir], [file]))
  assert.throws(() => checkBefore(task, [dir], [item('/reports2/new.txt')]))
  checkBefore(task, [dir], [item('/reports-other/name')])
})
test('rename verification requires source absence and a matching destination type', () => {
  const task = ssh('rename', file, 'done.txt')
  const target = item('/reports/done.txt')
  for (const list of [[], [file], [file, target], [item(target.path, true)]])
    assert.throws(() => checkResult(task, list))
  assert.match(checkResult(task, [target]), /new name is listed/)
})
test('delete verification refuses unchanged or replaced names', () => {
  const task = ssh('delete', file)
  assert.throws(() => checkResult(task, [file]))
  assert.throws(() => checkResult(task, [item(file.path, true)]))
  assert.match(checkResult(task, [dir]), /no longer listed/)
})
test('duplicate uses a fresh file draft with an extension-aware name', () => {
  assert.equal(copyName('foo.txt'), 'foo copy.txt')
  assert.equal(copyName('.env'), '.env copy')
  assert.equal(ssh('duplicate', file, 'copy.txt').command, null)
  assert.throws(() => ssh('duplicate', dir, 'copy'))
})
