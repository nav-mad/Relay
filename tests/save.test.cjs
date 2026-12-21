const { test } = require('node:test')
const assert = require('node:assert/strict')
const { uploadError } = require('../src/save.js')
const status = (code, message = 'SFTP: Open failed') => ({
  code,
  message,
  isError: () => code >= 0x100,
})

test('SFTP permission failure indicates the actual path and next step', () => {
  const e = uploadError(status(0x303), '/draft.txt')
  assert.equal(e.sftp.folder, '/')
  assert.match(e.message, /\/draft.txt/)
  assert.match(e.message, /Permission denied/)
})
test('differentiate missing folder, timeout and disabled transfers', () => {
  assert.match(
    uploadError(status(0x204), '/docs/file').message,
    /could not be found/,
  )
  assert.match(uploadError(status(0x202), '/docs/file').message, /timed out/)
  const e = uploadError(status(0x303, 'SFTP: Upload disabled'), '/docs/file')
  assert.equal(e.sftp.disabled, true)
  assert.match(e.message, /disabled/)
})
test('a generic SFTP failure is never attributed to a definite cause', () => {
  for (const code of [0, 0x203, 0x200]) {
    const e = uploadError(status(code), '/docs/test.txt')
    assert.equal(e.sftp.folder, '/docs')
    assert.doesNotMatch(e.message, /Permission denied/)
  }
})
test('ordinary file acknowledgements and other protocol errors are preserved', () => {
  assert.equal(uploadError(status(0, 'SFTP: File opened'), '/test.txt'), null)
  assert.equal(uploadError(status(0, 'ready'), '/test.txt'), null)
  assert.equal(
    uploadError(status(0x303, 'Drive unavailable'), '/a').message,
    'Drive unavailable',
  )
})
