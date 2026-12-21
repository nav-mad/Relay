const { test } = require('node:test')
const assert = require('node:assert/strict')
const { reviewChanges, changedSpan } = require('../src/diff.js')
test('compare added and removed lines while preserving CRLF and BOM metadata', () => {
  const r = reviewChanges('\uFEFFx\r\ny', 'x\nz\nw')
  assert.deepEqual(r.formats, ['CRLF · BOM', 'LF'])
  assert.deepEqual([r.removed, r.added], [1, 2])
  assert.deepEqual(reviewChanges('a\nb', 'a\r\nb').changes, [])
})
test('changed spans preserve Unicode and unmodified surrounding text', () => {
  assert.deepEqual(changedSpan('port=80;', 'port=8080;'), [
    ['port=80', '', ';'],
    ['port=80', '80', ';'],
  ])
  assert.deepEqual(changedSpan('a😀b', 'a😁b')[0], ['a', '😀', 'b'])
})
test('review includes changes beyond the old preview limit', () => {
  const prefix = 'long text\n'.repeat(8000)
  assert.deepEqual(
    reviewChanges(prefix + 'old', prefix + 'new').changes,
    [8000],
  )
})
