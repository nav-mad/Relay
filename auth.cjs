const { listConnections } = require('./groups.cjs')
const { allowAPI } = require('./policy.cjs')
const warning =
  'Relay could not confirm server sign-out. Your Guacamole session may remain active. Ask IT to end the session if needed.'

function restrictedRequest(policy, session) {
  return (url, options) => {
    if (!allowAPI(policy, url, options.method))
      throw Error('Request blocked by server policy.')
    return session.fetch(url, {
      ...options,
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    })
  }
}
async function logout({ base, token }, request) {
  for (let i = 0; i < 2; i++) {
    try {
      const response = await request(
        base + '/api/tokens/' + encodeURIComponent(token),
        {
          method: 'DELETE',
          headers: { 'Guacamole-Token': token },
          signal: AbortSignal.timeout(4000),
        },
      )
      if (response.status === 204 || response.status === 200) return true
      if (response.status < 500) return false
    } catch {}
  }
  return false
}
async function login(base, { username, password, code }, request) {
  const body = new URLSearchParams({ username, password })
  if (code) body.set('guac-totp', code)
  const res = await request(base + '/api/tokens', {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(20000),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.authToken) {
    if (data.expected?.some((field) => field.name === 'guac-totp'))
      return { totp: true }
    throw Error(
      'Guacamole sign-in failed. Check the server address and credentials.',
    )
  }
  return getAccount(base, data, request)
}
async function getAccount(base, data, request) {
  const token = data.authToken
  try {
    const sources = data.availableDataSources?.length
      ? data.availableDataSources
      : [data.dataSource]
    const results = await Promise.allSettled(
      sources.map((source) => listConnections(base, source, token, request)),
    )
    const connections = results
      .flatMap((r) => r.value || [])
      .sort((a, b) => a.name.localeCompare(b.name))
    if (!connections.length)
      throw Error(
        'No accessible connections. Check your Guacamole permissions.',
      )
    return { base, token, connections, username: data.username }
  } catch (err) {
    if (!(await logout({ base, token }, request))) throw Error(warning)
    throw err
  }
}
module.exports = { login, logout, getAccount, restrictedRequest, warning }
