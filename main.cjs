const {
  app,
  BrowserWindow,
  ipcMain,
  session,
  clipboard,
  dialog,
  Menu,
  safeStorage,
} = require('electron')
const {
  login,
  logout,
  getAccount,
  restrictedRequest,
  warning,
} = require('./auth.cjs')
const { service, validName, editorPath, findCode } = require('./vscode.cjs')
const { library, batches, batchNames } = require('./tools.cjs')
const downloads = batches()
let saved = null
const { webLogin } = require('./sso.cjs')
const { loadPolicy, savePolicy, policyOf } = require('./policy.cjs')
const { protect, setRule } = require('./network.cjs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const index = path.join(__dirname, 'dist', 'index.html')
const origin = pathToFileURL(index).href
const root = new URL('./', origin).href
let recentEditor = null
const codeCopies = service(app.getPath('temp'))
const profile = path.join(app.getPath('appData'), 'Relay Restricted')
app.setName('Relay Restricted')
app.setPath('userData', profile)
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('dns-prefetch-disable')
app.commandLine.appendSwitch('disable-quic')
app.commandLine.appendSwitch(
  'force-webrtc-ip-handling-policy',
  'disable_non_proxied_udp',
)
app.on('session-created', protect)
let win,
  account,
  webSession,
  ui,
  config,
  managed,
  exiting = false
let serial = Promise.resolve()
function run(fn) {
  const result = serial.then(fn)
  serial = result.catch(() => {})
  return result
}
function handle(name, fn) {
  ipcMain.handle(name, (event, ...args) => {
    if (
      exiting ||
      !win ||
      win.isDestroyed() ||
      event.senderFrame !== win.webContents.mainFrame ||
      event.senderFrame.url !== origin
    )
      throw Error('Untrusted window')
    return fn(...args)
  })
}
function partition(role) {
  return session.fromPartition(
    'relay-' + role + '-' + require('node:crypto').randomUUID(),
    { cache: false },
  )
}
function alertUser(message) {
  const opts = {
    type: 'warning',
    title: 'Relay Restricted',
    message,
    buttons: ['OK'],
  }
  if (win && !win.isDestroyed()) dialog.showMessageBoxSync(win, opts)
  else dialog.showMessageBoxSync(opts)
}
async function signOut() {
  recentEditor = null
  downloads.clear()
  saved = null
  for (const result of codeCopies.clear())
    alertUser(result.error || result.warning)
  const current = account,
    s = webSession
  account = null
  webSession = null
  if (ui) setRule(ui, 'ui', null, root)
  if (!s) return true
  let confirmed = !current
  try {
    if (current) confirmed = await logout(current, restrictedRequest(config, s))
  } catch {
    confirmed = false
  } finally {
    setRule(s, 'off', null)
    const cleanup = await Promise.allSettled([
      s.closeAllConnections(),
      s.clearStorageData(),
      s.clearCache(),
    ])
    if (cleanup.some((r) => r.status === 'rejected'))
      alertUser(
        'A temporary session could not be cleared. Close Relay before signing in again.',
      )
  }
  if (!confirmed) alertUser(warning)
  return confirmed
}
handle('settings', () => ({ config, managed }))
handle('configure', (input) =>
  run(async () => {
    if (managed || account || webSession || exiting)
      return { error: 'Configuration locked. Sign out or contact IT.' }
    try {
      const next = policyOf(input)
      const detail = [
        'Guacamole and sign-in servers',
        next.guacamole,
        ...next.identityProviders,
        ...(next.signInAssets.length
          ? [
              '',
              'Sign-in files only',
              ...next.signInAssets,
              'Scripts from these servers run on the sign-in page.',
            ]
          : []),
      ].join('\n')
      if (
        dialog.showMessageBoxSync(win, {
          type: 'question',
          title: 'Relay Restricted',
          message: 'Trust these company servers?',
          detail:
            detail +
            '\n\nOnly approve addresses confirmed by your IT team. Sign-in pages at these origins can receive credentials.',
          buttons: ['Cancel', 'Approve servers'],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        }) !== 1
      )
        return { cancelled: true }
      savePolicy(profile, next)
      config = next
      return { config }
    } catch (e) {
      return { error: e.message }
    }
  }),
)
handle('login', (credentials) =>
  run(async () => {
    if (!config || account || exiting)
      return { error: 'Check your approved servers before signing in.' }
    try {
      const s = (webSession = partition('auth'))
      const base = config.guacamole
      const request = restrictedRequest(config, s)
      let result
      if (credentials.method === 'sso') {
        setRule(s, 'login', config)
        const data = await webLogin(win, s, config)
        setRule(s, 'api', config)
        result = await getAccount(base, data, request)
      } else {
        setRule(s, 'api', config)
        result = await login(base, credentials, request)
      }
      if (!result.token) {
        await signOut()
        return result
      }
      account = result
      saved = library(
        profile,
        account,
        process.platform === 'win32' ? safeStorage : null,
      )
      result.library = saved.state
      setRule(ui, 'ui', config, root)
      return result
    } catch (e) {
      await signOut()
      return {
        error: e.message.startsWith('net::')
          ? 'Network request failed. Check approved servers and certificates.'
          : e.message,
      }
    }
  }),
)
handle('logout', () => run(signOut))
handle('openCode', (name, content) =>
  run(async () => {
    if (!account || !validName(name))
      return {
        error:
          'Only individual text files with compatible names can be opened.',
      }
    const choices = [
      {
        title: 'Notepad',
        file: path.join(
          process.env.SystemRoot || 'C:\\Windows',
          'System32',
          'notepad.exe',
        ),
      },
      { title: 'VS Code', file: findCode() },
    ]
    if (recentEditor && !choices.some((o) => o.file === recentEditor))
      choices.unshift({
        title: path.basename(recentEditor),
        file: recentEditor,
      })
    const pick = dialog.showMessageBoxSync(win, {
      type: 'question',
      title: 'Local editor',
      noLink: true,
      buttons: [...choices.map((o) => o.title), 'Choose editor…', 'Cancel'],
      cancelId: choices.length + 1,
      defaultId: Math.max(
        0,
        choices.findIndex((o) => o.file && o.file === recentEditor),
      ),
      message: 'Edit a local copy of ' + name + '?',
      detail:
        'Choose an installed text editor. Use Choose editor to select another trusted Windows .exe. Relay remembers your last choice until sign-out.',
    })
    if (pick < 0 || pick > choices.length) return { cancelled: true }
    let file = choices[pick]?.file
    if (pick === choices.length) {
      const result = await dialog.showOpenDialog(win, {
        properties: ['openFile', 'dontAddToRecent'],
        title: 'Choose an installed text editor',
        filters: [{ name: 'Windows application', extensions: ['exe'] }],
      })
      if (result.canceled || !result.filePaths.length)
        return { cancelled: true }
      file = result.filePaths[0]
    }
    const exe = editorPath(file)
    if (!exe)
      return {
        error:
          'Editor unavailable. Use Choose editor to select an installed .exe on a local drive.',
      }
    const isolated = path.basename(exe).toLowerCase() === 'code.exe'
    const ok = dialog.showMessageBoxSync(win, {
      type: 'question',
      title: 'Confirm local editor',
      buttons: ['Cancel', 'Open local copy'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
      message: 'Open ' + name + ' in ' + path.basename(exe) + '?',
      detail:
        exe +
        '\n\nRelay will create a temporary local copy. ' +
        (isolated
          ? 'VS Code will open with a separate profile and extensions disabled. '
          : 'This editor will use its own settings and extensions. ') +
        'The editor runs outside Relay’s network restrictions. Use a trusted editor approved by IT. Each upload requires your approval.',
    })
    if (ok !== 1) return { cancelled: true }
    const result = await codeCopies.open(name, content, exe)
    if (result.id) recentEditor = exe
    return result
  }),
)
handle('readCode', (id, known) => codeCopies.read(id, known))
handle('closeCode', (id) => {
  const result = codeCopies.close(id)
  if (result.warning) alertUser(result.warning)
  return result
})
handle('saveLibrary', (value) => {
  if (!saved || !account) return { error: 'Sign in first.' }
  try {
    saved.save(value)
    return {}
  } catch {
    return {
      error: 'Could not save. Check item names, size and local permissions.',
    }
  }
})
handle('beginBatch', async (names) => {
  const current = account
  if (!current) return { error: 'Sign in first.' }
  try {
    batchNames(names)
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: 'Download ' + names.length + ' files to a local folder',
      buttonLabel: 'Choose folder',
      properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'],
    })
    if (canceled || current !== account || !filePaths.length)
      return { cancelled: true }
    const dir = filePaths[0]
    if (
      dialog.showMessageBoxSync(win, {
        type: 'question',
        title: 'Confirm download',
        message: 'Save ' + names.length + ' remote files here?',
        detail:
          dir +
          '\n\n' +
          names.slice(0, 6).join('\n') +
          (names.length > 6 ? '\n… and ' + (names.length - 6) + ' more' : '') +
          '\n\nExisting files will be kept. Choose a company-approved local folder.',
        buttons: ['Cancel', 'Download'],
        cancelId: 0,
        defaultId: 0,
        noLink: true,
      }) !== 1
    )
      return { cancelled: true }
    return { id: downloads.grant(dir, names) }
  } catch (e) {
    return { error: e.message }
  }
})
handle('batchFile', async (id, name, data) => {
  try {
    await downloads.save(id, name, data)
    return {}
  } catch (e) {
    return { error: e.message }
  }
})
handle('endBatch', (id) => downloads.close(id))
handle('download', async (name, data) => {
  const leaf = path.basename(String(name)).replace(/[\\/:*?"<>|]/g, '_')
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('downloads'), leaf),
  })
  if (canceled) return { cancelled: true }
  try {
    await require('node:fs/promises').writeFile(filePath, Buffer.from(data))
    return {}
  } catch (e) {
    return { error: e.message }
  }
})
handle('copy', (text) => clipboard.writeText(text))
handle('paste', () => clipboard.readText())
app
  .whenReady()
  .then(() => {
    try {
      const folder = app.isPackaged ? path.dirname(process.execPath) : __dirname
      ;({ config, managed } = loadPolicy(folder, profile))
    } catch (e) {
      dialog.showErrorBox('Relay Restricted', e.message)
      app.quit()
      return
    }
    ui = partition('ui')
    setRule(ui, 'ui', null, root)
    Menu.setApplicationMenu(null)
    win = new BrowserWindow({
      title: 'Relay Restricted',
      width: 1380,
      height: 920,
      minWidth: 780,
      minHeight: 580,
      backgroundColor: '#14161c',
      icon: path.join(__dirname, 'icon.png'),
      webPreferences: {
        session: ui,
        // Keep the Guacamole ping timers running when Windows minimizes Relay.
        backgroundThrottling: false,
        spellcheck: false,
        devTools: false,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, 'preload.cjs'),
      },
    })
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (e) => e.preventDefault())
    win.webContents.on('will-attach-webview', (e) => e.preventDefault())
    win.webContents.on('before-input-event', (event, key) => {
      if (
        key.key === 'F5' ||
        ((key.control || key.meta) && key.key.toLowerCase() === 'r')
      )
        event.preventDefault()
    })
    win.webContents.on('will-prevent-unload', (e) => {
      if (
        dialog.showMessageBoxSync(win, {
          type: 'warning',
          message:
            'Leave Relay? Unsaved changes or active transfers may be lost.',
          buttons: ['Stay', 'Leave'],
          cancelId: 0,
        }) === 1
      )
        e.preventDefault()
    })
    win.loadFile(index)
  })
  .catch(() => {
    dialog.showErrorBox(
      'Relay Restricted',
      'Network protection could not start. Relay will close.',
    )
    app.quit()
  })
app.on('window-all-closed', () => {
  exiting = true
  run(signOut).finally(() => app.quit())
})
