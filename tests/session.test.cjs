const test = require('node:test')
const assert = require('node:assert/strict')
const { watchSession } = require('../src/session.js')
const G = {
  Tunnel: { State: { OPEN: 1, CLOSED: 2, UNSTABLE: 3 } },
  Client: { State: { CONNECTED: 3, DISCONNECTED: 5 } },
}
const T = G.Tunnel.State
const C = G.Client.State

function fixture() {
  const tunnel = {},
    log = []
  let width = 0
  const display = { getWidth: () => width, getHeight: () => 768 }
  const client = {
    getDisplay: () => display,
    disconnect() {
      log.push('close')
      tunnel.onstatechange(T.CLOSED)
      client.onstatechange(C.DISCONNECTED)
    },
  }
  const session = watchSession(
    G,
    tunnel,
    client,
    {
      opened: () => log.push('open'),
      ready: () => log.push('ready'),
      paused: (value) => log.push(value ? 'pause' : 'resume'),
      error: (m) => log.push(m),
    },
    () => {},
  )
  function size() {
    width = 1024
    display.onresize()
  }
  function connect() {
    tunnel.onstatechange(T.OPEN)
    size()
    client.onstatechange(C.CONNECTED)
  }
  return { session, tunnel, client, log, size, connect }
}
test('a normal tunnel close before the first frame ends the attempt', () => {
  const { tunnel, client, session, log } = fixture()
  tunnel.onstatechange(T.CLOSED)
  client.onstatechange(C.CONNECTED)
  assert.equal(session.closed, true)
  assert.match(log[0], /secure WebSocket/)
  assert.equal(log.length, 2)
})
test('a clean remote close ends the display even without a protocol error', () => {
  const { tunnel, session, log, connect } = fixture()
  connect()
  assert.equal(session.interactive, true)
  tunnel.onstatechange(T.CLOSED)
  assert.equal(session.interactive, false)
  assert.match(log[2], /ended/)
  assert.equal(log.length, 4)
})
test('first sync without dimensions does not enable keyboard input', () => {
  const { tunnel, client, log, session, size } = fixture()
  tunnel.onstatechange(T.OPEN)
  client.onstatechange(C.CONNECTED)
  assert.equal(session.interactive, false)
  size()
  size()
  assert.equal(session.interactive, true)
  assert.deepEqual(log, ['open', 'ready'])
})
test('a transient pause resumes the same session, with input gated', () => {
  const { tunnel, log, session, connect } = fixture()
  assert.equal(tunnel.receiveTimeout, 30000)
  assert.equal(tunnel.unstableThreshold, 5000)
  connect()
  tunnel.onstatechange(T.UNSTABLE)
  assert.equal(session.interactive, false)
  tunnel.onstatechange(T.OPEN)
  assert.equal(session.interactive, true)
  assert.deepEqual(log, ['open', 'ready', 'pause', 'resume'])
})
test('a local switch never produces an error or revives the old session', () => {
  const { session, client, tunnel, log, connect } = fixture()
  connect()
  session.close()
  session.close()
  tunnel.onerror({ code: 0x202 })
  tunnel.onstatechange(T.OPEN)
  client.onstatechange(C.CONNECTED)
  assert.equal(session.interactive, false)
  assert.deepEqual(log, ['open', 'ready', 'close'])
})
test('tunnel errors do not expose the close reason or lose the first code', () => {
  const { log, tunnel, client } = fixture()
  tunnel.onerror({ code: 0x207, message: 'wss://example.org?token=testsecret' })
  client.onerror({ code: 0x300 })
  assert.match(log[0], /0x0207/)
  assert.doesNotMatch(log[0], /token|secret|example/)
  assert.equal(log.length, 2)
})
test('Guacamole sign-in prompts and denials are distinguished from network issues', () => {
  const a = fixture()
  a.client.onrequired(['username', 'password'])
  assert.match(a.log[0], /additional sign-in/)
  assert.equal(a.session.closed, true)
  const b = fixture()
  b.client.onerror({ code: 0x301 })
  assert.match(b.log[0], /new sign-in/)
  const c = fixture()
  c.client.onerror({ code: 0x303 })
  assert.match(c.log[0], /denied access/)
})
