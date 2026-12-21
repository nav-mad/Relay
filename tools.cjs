const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { validName } = require('./vscode.cjs')
const empty = () => ({ favorites: [], bookmarks: [], snippets: [] })
function validateLibrary(value) {
  const short = (s, n) =>
    typeof s === 'string' &&
    !!s.trim() &&
    s.length <= n &&
    !/[\0-\x1f\x7f\u2028-\u202e\u2066-\u2069]/.test(s)
  const list = (values, limit, valid) =>
    Array.isArray(values) && values.length <= limit && values.every(valid)
  if (
    !list(value?.favorites, 1000, (x) => short(x, 2048)) ||
    !list(
      value.bookmarks,
      500,
      (x) =>
        short(x?.scope, 4096) &&
        short(x.path, 4096) &&
        x.path.startsWith('/') &&
        (x.path === '/' ||
          x.path
            .slice(1)
            .split('/')
            .every((p) => p && p !== '.' && p !== '..' && !p.includes('\\'))),
    ) ||
    !list(
      value.snippets,
      100,
      (x) => short(x?.title, 80) && short(x.text, 4096),
    )
  )
    throw Error('Invalid saved item or limit reached.')
  const clean = {
    favorites: [...value.favorites],
    bookmarks: value.bookmarks.map(({ scope, path }) => ({ scope, path })),
    snippets: value.snippets.map(({ title, text }) => ({ title, text })),
  }
  if (Buffer.byteLength(JSON.stringify(clean)) > 1024 * 1024)
    throw Error('Library is full.')
  return clean
}
function library(profile, account, protector) {
  const scope = crypto
    .createHash('sha256')
    .update(
      JSON.stringify([account.base, account.dataSource, account.username]),
    )
    .digest('hex')
  const file = path.join(profile, 'library-' + scope + '.bin')
  const open = () => {
    if (!protector?.isEncryptionAvailable())
      return { items: empty(), persistent: false }
    if (!fs.existsSync(file)) return { items: empty(), persistent: true }
    const record = JSON.parse(protector.decryptString(fs.readFileSync(file)))
    if (record.scope !== scope) throw Error()
    return { items: validateLibrary(record.items), persistent: true }
  }
  let state
  try {
    state = open()
  } catch {
    state = {
      items: empty(),
      persistent: false,
      warning:
        'Saved items could not be unlocked. This session will use memory only.',
    }
  }
  return {
    state,
    save(value) {
      const items = validateLibrary(value)
      if (state.persistent) {
        const bytes = protector.encryptString(JSON.stringify({ scope, items }))
        const temp = file + '.' + crypto.randomUUID()
        try {
          fs.writeFileSync(temp, bytes, { flag: 'wx', mode: 0o600 })
          fs.renameSync(temp, file)
        } catch (e) {
          try {
            fs.unlinkSync(temp)
          } catch {}
          throw e
        }
      }
      state.items = items
    },
  }
}
function batchNames(names) {
  if (
    !Array.isArray(names) ||
    !names.length ||
    names.length > 100 ||
    names.some((n) => !validName(n))
  )
    throw Error(
      'Select 1–100 files with safe Windows filenames. Download other files individually.',
    )
  if (
    new Set(names.map((n) => n.normalize('NFC').toLowerCase())).size !==
    names.length
  )
    throw Error('Choose only one of the files with matching Windows names.')
  return names
}
function batches() {
  const grants = new Map()
  function grant(dir, names) {
    const checked = batchNames(names)
    const root = fs.realpathSync.native(dir)
    if (
      !fs.statSync(root).isDirectory() ||
      (process.platform === 'win32' && !/^[a-z]:\\/i.test(root))
    )
      throw Error('Choose a local folder.')
    const id = crypto.randomUUID()
    grants.set(id, { root, allowed: new Set(checked) })
    return id
  }
  async function save(id, name, data) {
    const batch = grants.get(id)
    if (
      !batch ||
      !batch.allowed.delete(name) ||
      !validName(name) ||
      !(data instanceof ArrayBuffer) ||
      data.byteLength > 256 * 1024 * 1024
    )
      throw Error('Download was not approved.')
    if (fs.realpathSync.native(batch.root) !== batch.root)
      throw Error('Download folder changed.')
    try {
      await fs.promises.writeFile(
        path.join(batch.root, name),
        Buffer.from(data),
        { flag: 'wx', mode: 0o600 },
      )
    } catch (e) {
      throw Error(
        e.code === 'EEXIST'
          ? 'Already exists. Existing file kept.'
          : 'Could not finish the download. Check for a partial file.',
      )
    }
  }
  return {
    grant,
    save,
    close: (id) => grants.delete(id),
    clear: () => grants.clear(),
  }
}
module.exports = { library, batches, batchNames, validateLibrary }
