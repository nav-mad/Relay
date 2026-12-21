const { observeLogin } = require('./network.cjs')
const { diagnostics } = require('./diagnostics.cjs')
const { BrowserWindow } = require('electron')

// Guacamole 1.6's own authentication service exposes the completed session.
// The callback runs only on the configured Guacamole page, never on Dex.
function completedSession(expected) {
  if (
    location.origin !== expected.origin ||
    !expected.paths.includes(location.pathname)
  )
    return null
  const injector = window.angular?.element(document.documentElement).injector()
  if (!injector?.has('authenticationService')) return null
  const api = injector.get('authenticationService')
  const username = api.getCurrentUsername()
  const dataSource = api.getDataSource()
  if (!username || !dataSource) return null
  const authToken = api.getCurrentToken()
  if (!authToken) return null
  return {
    username,
    dataSource,
    authToken,
    availableDataSources: api.getAvailableDataSources(),
  }
}

const { allowLogin, redirectMessage } = require('./policy.cjs')
function webLogin(parent, isolated, config) {
  const base = config.guacamole
  const url = new URL(base + '/')
  const expected = {
    origin: url.origin,
    paths: [
      url.pathname,
      url.pathname + 'index.html',
      url.pathname.slice(0, -1),
    ],
  }
  const permitted = (value) => allowLogin(config, value)
  const popup = new BrowserWindow({
    parent,
    modal: true,
    width: 880,
    height: 750,
    title: 'Sign in to Guacamole',
    autoHideMenuBar: true,
    webPreferences: {
      session: isolated,
      preload: require('node:path').join(__dirname, 'login-preload.cjs'),
      spellcheck: false,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      devTools: false,
    },
  })
  const wc = popup.webContents
  const issues = diagnostics(config)
  observeLogin(isolated, issues.record)
  popup.setMenu(null)
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
  popup.on('page-title-updated', (e) => e.preventDefault())
  return new Promise((resolve, reject) => {
    let done = false,
      checking = false
    function finish(error, data) {
      if (done) return
      done = true
      observeLogin(isolated, null)
      clearInterval(check)
      clearTimeout(deadline)
      if (!popup.isDestroyed()) popup.destroy()
      if (error) reject(error)
      else resolve(data)
    }
    wc.ipc.on('relay-signin-block', (event, kind, origin) => {
      if (!done && event.senderFrame === wc.mainFrame)
        issues.record(kind, origin)
    })
    wc.ipc.on('relay-signin-empty', (event, delay) => {
      if (done || event.senderFrame !== wc.mainFrame || !permitted(wc.getURL()))
        return
      const reason = issues.report()
      if (reason || delay >= 25000)
        finish(
          Error(
            'The sign-in window stayed blank.\n' +
              (reason ||
                'No blocked file host was detected. Check sign-in in Chrome and ask IT whether embedded sign-in is allowed.'),
          ),
        )
    })
    wc.on('render-process-gone', () =>
      finish(
        Error(
          'The sign-in window stopped responding. Close Relay and try again.',
        ),
      ),
    )
    const check = setInterval(async () => {
      if (checking || done || wc.isLoadingMainFrame()) return
      const here = wc.getURL()
      if (!permitted(here)) return
      const page = new URL(here)
      if (
        page.origin !== expected.origin ||
        !expected.paths.includes(page.pathname)
      )
        return
      checking = true
      try {
        const info = await wc.executeJavaScript(
          '(' +
            completedSession.toString() +
            ')(' +
            JSON.stringify(expected) +
            ')',
        )
        if (
          info &&
          typeof info.authToken === 'string' &&
          typeof info.username === 'string'
        )
          finish(null, info)
      } catch {
        // During an OIDC redirect the old document may already be gone.
      } finally {
        checking = false
      }
    }, 350)
    const deadline = setTimeout(
      () =>
        finish(
          Error(
            issues.report() ||
              'Sign-in timed out. Check the Guacamole URL and try again.',
          ),
        ),
      300000,
    )
    popup.once('closed', () =>
      finish(Error(issues.report() || 'Sign-in cancelled.')),
    )
    for (const event of ['will-navigate', 'will-redirect']) {
      wc.on(event, (e, destination) => {
        const target = e.url ?? destination?.url ?? destination
        if (!permitted(target)) {
          e.preventDefault()
          finish(Error(redirectMessage(target)))
        }
      })
    }
    wc.on('did-navigate', (_, address) => {
      if (permitted(address))
        popup.setTitle('Relay sign-in · ' + new URL(address).origin)
    })
    wc.on('did-fail-load', (_event, code, description, _address, main) => {
      if (main && code === -20 && !permitted(_address)) {
        finish(Error(redirectMessage(_address)))
        return
      }
      if (main && code !== -3)
        finish(
          Error(
            'Check the approved sign-in servers and certificates. ' +
              description,
          ),
        )
    })
    popup.loadURL(url.href).catch((e) => {
      if (e.code !== 'ERR_ABORTED')
        finish(Error('Could not open Guacamole. Check your URL and network.'))
    })
  })
}

module.exports = { webLogin }
