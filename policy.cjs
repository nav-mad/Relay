const fs = require('node:fs')
const path = require('node:path')

function parseHTTPS(raw) {
  if (
    typeof raw !== 'string' ||
    !/^https:\/\/[^/]/i.test(raw) ||
    /[\s\\*?#@\u0000-\u001f\u007f]/.test(raw)
  )
    throw Error(
      'Use a full HTTPS address without credentials, wildcards, query or fragment.',
    )
  let u
  try {
    u = new URL(raw)
  } catch {
    throw Error('Invalid HTTPS address.')
  }
  if (
    u.protocol !== 'https:' ||
    !u.hostname ||
    /[*,]/.test(u.hostname) ||
    u.username ||
    u.password
  )
    throw Error('Use HTTPS without credentials.')
  return u
}

function policyOf(input) {
  const u = parseHTTPS(input?.guacamole?.trim())
  const guacamole = u.origin + u.pathname.replace(/\/+$/, '')
  const entries = input.identityProviders
  if (!Array.isArray(entries) || entries.length > 32)
    throw Error('Enter up to 32 sign-in origins.')
  const identityProviders = [
    ...new Set(
      entries.map((value) => {
        const login = parseHTTPS(value.trim())
        if (login.pathname !== '/')
          throw Error(
            'For sign-in servers use only https://host and optional port. Omit the path.',
          )
        return login.origin
      }),
    ),
  ].filter((o) => o !== u.origin)
  const files = input.signInAssets === undefined ? [] : input.signInAssets
  if (!Array.isArray(files) || files.length > 32)
    throw Error('Enter up to 32 sign-in file servers.')
  const signInAssets = [
    ...new Set(
      files.map((value) => {
        const site = parseHTTPS(value.trim())
        if (site.pathname !== '/')
          throw Error(
            'For file servers enter the HTTPS origin only. Omit all paths.',
          )
        if (site.origin === u.origin || identityProviders.includes(site.origin))
          throw Error(
            'Use each server once. Move file servers out of the sign-in server list before adding them here.',
          )
        return site.origin
      }),
    ),
  ]
  return Object.freeze({
    guacamole,
    signInAssets: Object.freeze(signInAssets),
    identityProviders: Object.freeze(identityProviders),
  })
}
function readPolicy(file) {
  try {
    return policyOf(
      JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')),
    )
  } catch (e) {
    if (e.code === 'ENOENT') return null
    throw Error(
      'Invalid or unreadable configuration. Check ' +
        file +
        ' before restarting Relay.',
    )
  }
}
function loadPolicy(root, profile) {
  const managed = readPolicy(path.join(root, 'approved-servers.json'))
  if (managed) return { config: managed, managed: true }
  return {
    config: readPolicy(path.join(profile, 'approved-servers.json')),
    managed: false,
  }
}
function savePolicy(profile, policy) {
  const file = path.join(profile, 'approved-servers.json')
  const part = file + '.' + require('node:crypto').randomUUID() + '.tmp'
  fs.mkdirSync(profile, { recursive: true })
  fs.writeFileSync(part, JSON.stringify(policy, null, 2) + '\n', {
    mode: 0o600,
    flag: 'wx',
  })
  fs.renameSync(part, file)
}

// Never return the full URL, which may contain an OIDC code, state or ID token.
function redirectMessage(raw) {
  const unknown =
    'Sign-in redirect blocked. Ask IT to check the sign-in address and HTTPS settings.'
  if (typeof raw !== 'string') return unknown
  let u
  try {
    u = new URL(raw)
  } catch {
    return unknown
  }
  if (u.username || u.password)
    return 'Sign-in redirect blocked. The address contains embedded credentials. Ask IT to correct the redirect.'
  if (!u.hostname || !/^[a-z0-9.\-_:\[\]]+$/i.test(u.hostname)) return unknown
  if (u.protocol === 'http:')
    return (
      'Insecure sign-in redirect blocked for ' +
      u.host +
      '. Ask IT to configure an HTTPS redirect.'
    )
  if (u.protocol !== 'https:') return unknown
  return (
    'Sign-in redirect blocked. This server is missing from the approved list.\n' +
    u.origin +
    '\nConfirm this address with IT before adding it to the sign-in servers.'
  )
}

function allowLogin(policy, raw) {
  try {
    const url = new URL(raw)
    return (
      !!policy &&
      !url.username &&
      !url.password &&
      url.protocol === 'https:' &&
      (new URL(policy.guacamole).origin === url.origin ||
        policy.identityProviders.includes(url.origin))
    )
  } catch {
    return false
  }
}

function assetOrigin(raw) {
  try {
    const url = new URL(raw)
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      /^[a-z0-9.\-_:\[\]]+$/i.test(url.hostname)
    )
      return url.origin
  } catch {}
  return null
}
function allowAsset(policy, d) {
  if (
    !policy?.signInAssets?.length ||
    d.method !== 'GET' ||
    !['script', 'stylesheet', 'font', 'image'].includes(d.resourceType)
  )
    return false
  return policy.signInAssets.includes(assetOrigin(d.url))
}
function allowTunnel(policy, raw) {
  try {
    const u = new URL(raw)
    return (
      !!policy &&
      !u.username &&
      !u.password &&
      !u.hash &&
      u.protocol === 'wss:' &&
      u.origin + u.pathname ===
        policy.guacamole.replace(/^https:/, 'wss:') + '/websocket-tunnel'
    )
  } catch {
    return false
  }
}
function allowAPI(policy, raw, method) {
  try {
    const u = new URL(raw)
    if (
      !policy ||
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      u.protocol !== 'https:'
    )
      return false
    const prefix = policy.guacamole + '/api/'
    if (!u.href.startsWith(prefix)) return false
    const tail = u.href.slice(prefix.length)
    return (
      (method === 'POST' && tail === 'tokens') ||
      (method === 'GET' &&
        /^session\/data\/[^/]+\/(?:connections|connectionGroups\/ROOT\/tree)$/.test(
          tail,
        )) ||
      (method === 'DELETE' && /^tokens\/[^/]+$/.test(tail))
    )
  } catch {
    return false
  }
}
module.exports = {
  assetOrigin,
  allowAsset,
  redirectMessage,
  policyOf,
  loadPolicy,
  savePolicy,
  allowLogin,
  allowTunnel,
  allowAPI,
}
