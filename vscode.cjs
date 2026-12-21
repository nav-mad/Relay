const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawn } = require('node:child_process')
const limit = 2 * 1024 * 1024

// The renderer has no API to supply an executable, arbitrary path or command.
function editorPath(file) {
  if (
    typeof file !== 'string' ||
    !/^[a-z]:\\/i.test(file) ||
    !/\.exe$/i.test(file) ||
    /[:\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/i.test(file.slice(2))
  )
    return null
  try {
    if (
      fs.lstatSync(file).isFile() &&
      fs.realpathSync.native(file).toLowerCase() === file.toLowerCase()
    )
      return file
  } catch {}
  return null
}
function findCode() {
  if (process.platform !== 'win32') return null
  for (const base of [
    process.env.ProgramFiles,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs'),
  ]) {
    if (!base || !/^[a-z]:\\/i.test(base)) continue
    const file = path.join(base, 'Microsoft VS Code', 'Code.exe')
    try {
      if (
        fs.lstatSync(file).isFile() &&
        fs.realpathSync.native(file).toLowerCase() === file.toLowerCase()
      )
        return file
    } catch {}
  }
  return null
}
function validName(name) {
  return (
    typeof name === 'string' &&
    name.length > 0 &&
    name.length <= 150 &&
    !/[<>:"/\\|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(name) &&
    !/[. ]$/.test(name) &&
    !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) &&
    !/\.(?:code-workspace|code-profile|vsix|lnk|url|exe|com|scr|msi|dll)$/i.test(
      name,
    )
  )
}
const digest = (data) => crypto.createHash('sha256').update(data).digest('hex')
function launch(exe, profile, file) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      exe,
      profile
        ? [
            '--user-data-dir',
            profile,
            '--disable-extensions',
            '--new-window',
            file,
          ]
        : [file],
      { shell: false, stdio: 'ignore', detached: true },
    )
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
    // Only the disposable VS Code profile created by this invocation.
    if (profile)
      child.once('exit', () =>
        fs.promises
          .rm(profile, { recursive: true, force: true, maxRetries: 2 })
          .catch(() => {}),
      )
  })
}
function service(temp, locate = findCode, start = launch) {
  const links = new Map()
  function close(id) {
    const link = links.get(id)
    if (!link) return {}
    try {
      if (fs.realpathSync.native(link.dir) !== link.dir) throw Error()
      try {
        fs.unlinkSync(link.file)
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
      links.delete(id)
      try {
        fs.rmdirSync(link.dir)
      } catch {
        return {
          warning:
            'Working file removed. Check for leftover files or editor backups in ' +
            link.dir,
        }
      }
      return {}
    } catch {
      return {
        error:
          'Could not remove the temporary copy. Close the local editor and check ' +
          link.dir,
      }
    }
  }
  async function open(name, content, editor) {
    if (
      !validName(name) ||
      typeof content !== 'string' ||
      content.includes('\0') ||
      Buffer.byteLength(content) > limit
    )
      return {
        error:
          'Use a single UTF-8 text file up to 2 MiB with a Windows-compatible filename.',
      }
    const exe = editor ? editorPath(editor) : locate()
    if (!exe)
      return {
        error: editor
          ? 'Choose an installed editor on a local Windows drive.'
          : 'VS Code was not found in a standard Windows installation folder. Use Download file to edit a copy manually.',
      }
    let id, profile
    try {
      const base = fs.realpathSync.native(temp)
      if (process.platform === 'win32' && !/^[a-z]:\\/i.test(base))
        throw Error()
      const dir = fs.mkdtempSync(path.join(base, 'Relay-edit-'))
      const file = path.join(dir, name)
      id = crypto.randomUUID()
      links.set(id, { dir, file })
      fs.writeFileSync(file, content, { mode: 0o600, flag: 'wx' })
      if (!editor || path.basename(exe).toLowerCase() === 'code.exe') {
        profile = fs.mkdtempSync(path.join(base, 'Relay-Code-'))
        fs.mkdirSync(path.join(profile, 'User'), { mode: 0o700 })
        fs.writeFileSync(
          path.join(profile, 'User', 'settings.json'),
          JSON.stringify({
            'telemetry.telemetryLevel': 'off',
            'update.mode': 'none',
            'extensions.autoUpdate': false,
            'extensions.autoCheckUpdates': false,
            'extensions.ignoreRecommendations': true,
            'workbench.enableExperiments': false,
            'workbench.localHistory.enabled': false,
            'workbench.startupEditor': 'none',
            'files.hotExit': 'off',
            'files.autoSave': 'off',
            'window.restoreWindows': 'none',
            'chat.disableAIFeatures': true,
            'git.enabled': false,
            'typescript.disableAutomaticTypeAcquisition': true,
            'json.schemaDownload.enable': false,
          }),
          { mode: 0o600, flag: 'wx' },
        )
      }
      await start(exe, profile, file)
      return {
        id,
        hash: digest(content),
        editor: profile ? 'VS Code' : path.basename(exe, '.exe'),
      }
    } catch {
      const cleanup = close(id)
      if (profile) fs.rmSync(profile, { recursive: true, force: true })
      return cleanup.error || cleanup.warning
        ? { error: cleanup.error || cleanup.warning }
        : {
            error:
              'Unable to open the temporary copy in your editor. Check local application permissions.',
          }
    }
  }
  function read(id, known) {
    const link = links.get(id)
    if (!link) return { error: 'This local edit has ended.' }
    let fd
    try {
      const file = link.file
      const stat = fs.lstatSync(file, { bigint: true })
      if (
        !stat.isFile() ||
        stat.nlink !== 1n ||
        stat.size > BigInt(limit) ||
        fs.realpathSync.native(file) !== file
      )
        throw Error()
      const stamp = [stat.ino, stat.mtimeNs, stat.ctimeNs, stat.size].join('-')
      if (known && link.stamp === stamp && link.hash === known)
        return { unchanged: true }
      fd = fs.openSync(
        file,
        fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0),
      )
      const opened = fs.fstatSync(fd, { bigint: true })
      if (
        opened.ino !== stat.ino ||
        opened.dev !== stat.dev ||
        opened.nlink !== 1n ||
        !opened.isFile()
      )
        throw Error()
      const bytes = Buffer.alloc(Number(stat.size))
      if (fs.readSync(fd, bytes, 0, bytes.length, 0) !== bytes.length)
        throw Error()
      const after = fs.fstatSync(fd, { bigint: true })
      if (
        after.size !== stat.size ||
        after.mtimeNs !== stat.mtimeNs ||
        after.ctimeNs !== stat.ctimeNs
      )
        throw Error()
      const text = new TextDecoder('utf-8', {
        fatal: true,
        ignoreBOM: true,
      }).decode(bytes)
      if (text.includes('\0')) throw Error()
      link.stamp = stamp
      link.hash = digest(bytes)
      return known === link.hash
        ? { unchanged: true }
        : { hash: link.hash, text }
    } catch {
      return {
        error:
          'Cannot read the temporary copy. Save the same file as UTF-8, up to 2 MiB.',
      }
    } finally {
      if (fd !== undefined) fs.closeSync(fd)
    }
  }
  return {
    open,
    read,
    close,
    clear() {
      return [...links.keys()].map(close).filter((v) => v.error || v.warning)
    },
  }
}
module.exports = { service, validName, editorPath, findCode }
