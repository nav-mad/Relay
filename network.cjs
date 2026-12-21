const {
  allowTunnel,
  allowAPI,
  allowLogin,
  allowAsset,
  assetOrigin,
} = require('./policy.cjs')
const rules = new WeakMap()

// Every new session begins with no network access, including the default session.
function protect(s) {
  const rule = { mode: 'off', policy: null }
  rules.set(s, rule)
  s.setSpellCheckerDictionaryDownloadURL('file:///unused/')
  s.setSpellCheckerEnabled(false)
  s.setPermissionRequestHandler((_, __, cb) => cb(false))
  s.setPermissionCheckHandler(() => false)
  s.on('will-download', (event) => event.preventDefault())
  s.webRequest.onBeforeRequest((d, respond) => {
    let ok = false
    if (rule.mode === 'ui') {
      ok =
        /^(data|blob):/.test(d.url) ||
        d.url.startsWith(rule.root) ||
        (d.resourceType === 'webSocket' && allowTunnel(rule.policy, d.url))
    } else if (rule.mode === 'login') {
      ok =
        allowLogin(rule.policy, d.url) ||
        allowAsset(rule.policy, d) ||
        (d.resourceType !== 'mainFrame' && /^(data|blob):/.test(d.url))
    } else if (rule.mode === 'api') ok = allowAPI(rule.policy, d.url, d.method)
    if (!ok && rule.mode === 'login')
      rule.onBlock?.(d.resourceType, assetOrigin(d.url))
    respond({ cancel: !ok })
  })
  s.webRequest.onBeforeSendHeaders((d, respond) => {
    if (rule.mode !== 'login' || !allowAsset(rule.policy, d)) return respond({})
    const headers = { ...d.requestHeaders }
    for (const key of Object.keys(headers))
      if (
        ['authorization', 'cookie', 'referer', 'guacamole-token'].includes(
          key.toLowerCase(),
        )
      )
        delete headers[key]
    respond({ requestHeaders: headers })
  })
  s.webRequest.onHeadersReceived((d, respond) => {
    const isAsset = allowAsset(rule.policy, d)
    if (rule.mode !== 'login' || !(allowLogin(rule.policy, d.url) || isAsset))
      return respond({})
    const headers = { ...d.responseHeaders }
    for (const k of Object.keys(headers)) {
      if (isAsset && k.toLowerCase() === 'set-cookie') delete headers[k]
      if (
        [
          'report-to',
          'reporting-endpoints',
          'nel',
          'link',
          'x-dns-prefetch-control',
          'referrer-policy',
        ].includes(k.toLowerCase())
      )
        delete headers[k]
    }
    headers['X-DNS-Prefetch-Control'] = ['off']
    headers['Referrer-Policy'] = ['no-referrer']
    if (['mainFrame', 'subFrame'].includes(d.resourceType)) {
      const allowed = [
        new URL(rule.policy.guacamole).origin,
        ...rule.policy.identityProviders,
      ].join(' ')
      const files = [allowed, ...rule.policy.signInAssets].join(' ')
      const key =
        Object.keys(headers).find(
          (k) => k.toLowerCase() === 'content-security-policy',
        ) || 'Content-Security-Policy'
      headers[key] = [
        ...(headers[key] || []),
        'default-src ' +
          allowed +
          " data: blob: 'unsafe-inline' 'unsafe-eval'; script-src " +
          files +
          " 'unsafe-inline' 'unsafe-eval' blob: data:; style-src " +
          files +
          " 'unsafe-inline' blob: data:; font-src " +
          files +
          ' data: blob:; img-src ' +
          files +
          ' data: blob:; connect-src ' +
          allowed +
          '; form-action ' +
          allowed +
          "; worker-src 'none'; object-src 'none'; base-uri " +
          allowed,
      ]
    }
    respond({ responseHeaders: headers })
  })
}
function setRule(s, mode, policy, root) {
  const rule = rules.get(s)
  if (!rule) throw Error('Session protection unavailable.')
  Object.assign(rule, { mode, policy, root, onBlock: null })
}
function observeLogin(s, fn) {
  const rule = rules.get(s)
  if (rule?.mode === 'login') rule.onBlock = fn
}
module.exports = { protect, setRule, observeLogin }
