const test = require('node:test')
const assert = require('node:assert/strict')
const {
  policyOf,
  allowLogin,
  allowTunnel,
  allowAPI,
  allowAsset,
} = require('../policy.cjs')
const { protect, setRule } = require('../network.cjs')
const { diagnostics } = require('../diagnostics.cjs')
const id = 'https://login.example.org'
const files = 'https://static.example.org:8443'
const original = {
  guacamole: 'https://guac.example.org/app',
  identityProviders: [id],
}
const policy = policyOf({ ...original, signInAssets: [files] })
const script = {
  url: files + '/app.js?session=private',
  method: 'GET',
  resourceType: 'script',
}
test('existing configurations do not allow external assets by default', () => {
  assert(!allowAsset(policyOf(original), script))
  for (const bad of [
    id,
    original.guacamole,
    'http://cdn.example.org',
    'https://*.example.org',
    files + '/auth',
  ]) {
    assert.throws(() => policyOf({ ...original, signInAssets: [bad] }))
  }
})
test('only approved static resource types over HTTPS GET are permitted', () => {
  for (const resourceType of ['image', 'script', 'stylesheet', 'font'])
    assert(allowAsset(policy, { ...script, resourceType }))
  for (const resourceType of [
    'xhr',
    'mainFrame',
    'subFrame',
    'webSocket',
    'ping',
    'other',
    'object',
    'media',
  ])
    assert(!allowAsset(policy, { ...script, resourceType }))
  for (const method of ['POST', 'PUT', 'DELETE', 'CONNECT', 'OPTIONS'])
    assert(!allowAsset(policy, { ...script, method }))
  for (const url of [
    files.replace(':8443', ''),
    files.replace('https', 'http'),
    files.replace('static', 'other'),
    files.replace('static', 'test@static'),
  ])
    assert(!allowAsset(policy, { ...script, url }))
  assert(!allowLogin(policy, files + '/login'))
  assert(!allowAPI(policy, files + '/api/tokens', 'POST'))
  assert(
    !allowTunnel(policy, files.replace('https', 'wss') + '/websocket-tunnel'),
  )
})
test('resource access ends at login and headers are minimized', () => {
  const noop = () => {}
  let check, before, after
  const s = {
    setSpellCheckerDictionaryDownloadURL: noop,
    setSpellCheckerEnabled: noop,
    setPermissionRequestHandler: noop,
    setPermissionCheckHandler: noop,
    on: noop,
    webRequest: {
      onBeforeRequest: (fn) => {
        check = fn
      },
      onBeforeSendHeaders: (fn) => {
        before = fn
      },
      onHeadersReceived: (fn) => {
        after = fn
      },
    },
  }
  protect(s)
  const cancelled = () => {
    let result
    check(script, ({ cancel }) => {
      result = cancel
    })
    return result
  }
  assert(cancelled())
  setRule(s, 'login', policy)
  assert(!cancelled())
  before(
    {
      ...script,
      requestHeaders: {
        Cookie: 'a',
        authorization: 'b',
        Referer: 'c',
        'Guacamole-Token': 'd',
        Accept: '*/*',
      },
    },
    (res) => assert.deepEqual(res.requestHeaders, { Accept: '*/*' }),
  )
  after({ ...script, responseHeaders: { 'Set-Cookie': ['x'] } }, (res) =>
    assert(!('Set-Cookie' in res.responseHeaders)),
  )
  after(
    {
      url: id,
      resourceType: 'mainFrame',
      responseHeaders: { 'Content-Security-Policy': ["base-uri 'self'"] },
    },
    (res) => {
      const headers = res.responseHeaders['Content-Security-Policy']
      assert.equal(headers[0], "base-uri 'self'")
      assert(
        headers[1]
          .split(';')
          .find((x) => x.includes('script-src'))
          .includes(files),
      )
      for (const k of ['connect-src', 'form-action', 'base-uri', 'default-src'])
        assert(
          !headers[1]
            .split(';')
            .find((x) => x.includes(k))
            .includes(files),
        )
    },
  )
  setRule(s, 'api', policy)
  assert(cancelled())
  setRule(s, 'ui', policy, 'file:///test/')
  assert(cancelled())
})
test('blocked resource reports contain origins only and distinguish API requests', () => {
  const d = diagnostics(policyOf(original))
  d.record('script', script.url + '#sensitive')
  d.record('stylesheet', files + '/private')
  d.record('xhr', 'https://other.example.org/session?private')
  d.record('script', 'https://user:private@wrong.example.org/path')
  const text = d.report()
  assert(text.includes(files))
  assert.equal(text.split(files).length, 2)
  assert(text.includes('Other blocked sign-in requests'))
  assert(!/private|sensitive|wrong|app.js|session=/.test(text))
})
