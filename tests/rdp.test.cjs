const test = require('node:test')
const assert = require('node:assert/strict')
const { safeOfferName, incomingFiles } = require('../src/rdp.js')
test('Windows download offers accept only safe leaf names', () => {
  for (const name of [
    '../secret',
    'C:\\share\\note.txt',
    'test:stream',
    'NUL.txt',
    'test.',
    'x\u202Etxt',
    'a\n.txt',
    'CON',
    '',
    null,
  ])
    assert.equal(safeOfferName(name), false)
  assert.equal(safeOfferName('report 42.txt'), true)
})
function fixture() {
  const client = {},
    seen = [],
    acks = [],
    reads = []
  const stop = incomingFiles(
    client,
    (offer) => seen.push(offer),
    (stream) => {
      reads.push(stream)
      return 123
    },
  )
  const send = (name = 'demo.txt') => {
    const stream = { sendAck: (reason, code) => acks.push(code) }
    client.onfile(stream, 'text/plain', name)
    return stream
  }
  return { seen, acks, reads, stop, send }
}
test('RDP file offers require acceptance before receiving data and cannot be reused', async () => {
  const f = fixture()
  const stream = f.send()
  assert.deepEqual(f.reads, [])
  const offer = f.seen[0]
  assert.equal(await offer.accept(), 123)
  assert.deepEqual(f.reads, [stream])
  await assert.rejects(offer.accept())
  f.stop()
})
test('decline, simultaneous offers, unsolicited payloads, and closing fail safely', () => {
  const f = fixture()
  f.send('../abc')
  f.send()
  f.send()
  f.seen.at(-1).decline()
  f.send().onblob('x')
  f.send()
  f.stop()
  assert.equal(f.reads.length, 0)
  assert.deepEqual(f.acks, Array(5).fill(0x303))
})
