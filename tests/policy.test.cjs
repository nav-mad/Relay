const test = require('node:test')
const assert = require('node:assert/strict')
const {
  policyOf,
  allowLogin,
  allowTunnel,
  allowAPI,
  loadPolicy,
  savePolicy,
} = require('../policy.cjs')
const { restrictedRequest, logout, getAccount, login } = require('../auth.cjs')
const { protect, setRule } = require('../network.cjs')
const fs = require('node:fs')
const path = require('node:path')
const config = policyOf({
  guacamole: 'https://gateway.example.org/guacamole/',
  identityProviders: ['https://id.example.org:8443'],
})
const base = config.guacamole
const id = config.identityProviders[0]
test('requires secure, explicit addresses', () => {
  for (const guacamole of [
    'http://127.0.0.1',
    'file:///tmp',
    'https://a:b@example.org',
    'https://*.example.org',
    'https://gateway.example.org/?token=x',
    'https://gateway.example.org/#token',
  ])
    assert.throws(() => policyOf({ guacamole, identityProviders: [] }))
  assert.throws(() =>
    policyOf({ guacamole: base, identityProviders: [id + '/path'] }),
  )
  assert.equal(base, 'https://gateway.example.org/guacamole')
})
test('sign-in checks scheme, exact host and port', () => {
  assert(allowLogin(config, id + '/login'))
  assert(allowLogin(config, base + '/'))
  for (const url of [
    'https://id.example.org/',
    'http://id.example.org:8443',
    'https://gateway.example.org.invalid',
    'https://gateway.example.org@elsewhere.example',
    'https://sub.gateway.example.org',
    'https://elsewhere.example/#' + id,
    'data:text/plain,hello',
  ])
    assert.equal(allowLogin(config, url), false)
})
test('only the WSS Guacamole tunnel is allowed', () => {
  const url = base.replace('https', 'wss') + '/websocket-tunnel'
  assert(allowTunnel(config, url + '?token=fixture'))
  for (const bad of [
    url + '/extra',
    url.replace('wss:', 'ws:'),
    url.replace('gateway.', 'sub.gateway.'),
    url.replace('/guacamole', ''),
    id.replace('https', 'wss') + '/websocket-tunnel',
  ])
    assert.equal(allowTunnel(config, bad), false)
})
test('default session denied, authentication access ends after login', () => {
  let check
  const empty = () => {}
  const s = {
    setSpellCheckerDictionaryDownloadURL: empty,
    setSpellCheckerEnabled: empty,
    setPermissionRequestHandler: empty,
    setPermissionCheckHandler: empty,
    on: empty,
    webRequest: {
      onBeforeRequest: (fn) => {
        check = fn
      },
      onHeadersReceived: empty,
      onBeforeSendHeaders: empty,
    },
  }
  protect(s)
  const allowed = (url, method = 'GET', resourceType = 'xhr') => {
    let ok
    check({ url, method, resourceType }, (r) => {
      ok = !r.cancel
    })
    return ok
  }
  assert(!allowed(base))
  setRule(s, 'login', config)
  assert(allowed(id))
  assert(!allowed('https://redirector.gvt1.com/edgedl/chrome/dict/test.bdic'))
  setRule(s, 'api', config)
  assert(!allowed(id))
  assert(allowed(base + '/api/tokens', 'POST'))
  assert(!allowed(base + '/api/tokens', 'GET'))
  assert(!allowed(base + '/api/session/data/a/connections?token=fixture'))
  setRule(s, 'ui', config, 'file:///example/dist/')
  assert(allowed('file:///example/dist/index.html'))
  assert(!allowed('file:///example/other.html'))
  assert(!allowed(base + '/api/tokens', 'POST'))
  assert(
    allowed(
      base.replace('https', 'wss') + '/websocket-tunnel',
      'GET',
      'webSocket',
    ),
  )
  setRule(s, 'off', null)
  assert(
    !allowed(
      base.replace('https', 'wss') + '/websocket-tunnel',
      'GET',
      'webSocket',
    ),
  )
})
test('listing uses only the header for authentication and refuses redirects', async () => {
  let called = 0
  const request = restrictedRequest(config, {
    fetch: (url, opts) => {
      called++
      assert.ok(
        ['connections', 'connectionGroups/ROOT/tree']
          .map((p) => base + '/api/session/data/db/' + p)
          .includes(url),
      )
      assert.equal(opts.redirect, 'error')
      assert.equal(opts.headers['Guacamole-Token'], 'fixture')
      return Response.json({
        a: { identifier: '5', name: 'Test', protocol: 'ssh' },
      })
    },
  })
  assert.throws(() => request(id + '/api/tokens', { method: 'POST' }))
  assert.throws(() => request(base + '/api/tokens', { method: 'GET' }))
  const a = await getAccount(
    base,
    { authToken: 'fixture', dataSource: 'db' },
    request,
  )
  assert.equal(a.connections.length, 1)
  assert.equal(called, 2)
})
test('local-account sign-in remains on Guacamole and handles an existing second factor', async () => {
  const request = restrictedRequest(config, {
    fetch: (url, opts) => {
      assert.equal(url, base + '/api/tokens')
      assert.equal(opts.method, 'POST')
      return Response.json(
        { expected: [{ name: 'guac-totp' }] },
        { status: 403 },
      )
    },
  })
  assert.deepEqual(
    await login(base, { username: 'fixture', password: 'fixture' }, request),
    { totp: true },
  )
})
test('checks revocation status and retries temporary failures once', async () => {
  for (const [statuses, want] of [
    [[204], true],
    [[403], false],
    [[503, 204], true],
    [[503, 503], false],
    [[0, 0], false],
  ]) {
    const ok = await logout({ base, token: 'fixture' }, async (url, o) => {
      assert(allowAPI(config, url, o.method))
      const status = statuses.shift()
      if (!status) throw Error('offline')
      return { status }
    })
    assert.equal(ok, want)
    assert.equal(statuses.length, 0)
  }
})
test('managed policy overrides personal choices, invalid configuration stops startup', () => {
  const root = fs.mkdtempSync(
    path.join(require('node:os').tmpdir(), 'relay-test-'),
  )
  const profile = path.join(root, 'profile')
  try {
    assert.equal(loadPolicy(root, profile).config, null)
    savePolicy(profile, config)
    assert.deepEqual(loadPolicy(root, profile).config, config)
    savePolicy(root, { guacamole: base, identityProviders: [] })
    const settings = loadPolicy(root, profile)
    assert(settings.managed)
    assert.equal(settings.config.identityProviders.length, 0)
    fs.writeFileSync(path.join(root, 'approved-servers.json'), 'invalid')
    assert.throws(() => loadPolicy(root, profile))
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
const { redirectMessage } = require('../policy.cjs')
test('the blocked sign-in message only discloses the HTTPS origin including nonstandard port', () => {
  const shown = redirectMessage(
    'https://id.example.org:8443/dex/auth?client_id=fixture&state=private#id_token=sensitive',
  )
  assert.equal(shown.split('\n')[1], 'https://id.example.org:8443')
  assert.doesNotMatch(
    shown,
    /fixture|private|sensitive|client_id|state=|id_token|\/dex|[?#]/,
  )
  assert.equal(
    redirectMessage('https://id.example.org:443/keys').split('\n')[1],
    'https://id.example.org',
  )
})
test('unsafe redirects have separate messages and never prompt to approve', () => {
  for (const raw of [
    'http://insecure.example/private',
    'data:text/plain,private',
    'not a URL private',
    'https://private:password@example.org/',
    'javascript:private()',
    undefined,
  ]) {
    const shown = redirectMessage(raw)
    assert.doesNotMatch(shown, /private|password|adding|https:\/\//)
  }
  assert.match(
    redirectMessage('http://insecure.example/'),
    /configure an HTTPS redirect/,
  )
})
test('rejects comma-joined hosts and encoded wildcards', () => {
  for (const bad of [
    'https://foo.example,bar.example',
    'https://%2a.example.org',
  ]) {
    assert.throws(() => policyOf({ guacamole: base, identityProviders: [bad] }))
  }
})
