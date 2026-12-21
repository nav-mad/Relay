import { uploadError } from './save'
import { fromWire, toWire } from './files'
import { incomingFiles } from './rdp'
import { watchSession } from './session'
import G from 'guacamole-common-js'

export const nameOf = (path) => path.split('/').pop()
export const parent = (path) => path.slice(0, path.lastIndexOf('/')) || '/'
export const join = (dir, name) => (dir === '/' ? '' : dir) + '/' + name
export const validName = (s) =>
  s && s !== '.' && s !== '..' && !/[\\/\x00-\x1f]/.test(s)
export const MAX_EDIT = 2 * 1024 * 1024
const MAX_DOWNLOAD = 256 * 1024 * 1024

export async function decode(blob) {
  if (blob.size > MAX_EDIT)
    throw Error(
      'The editor supports files up to 2 MB. Use Download for larger files.',
    )
  const bytes = new Uint8Array(await blob.arrayBuffer())
  if (bytes.includes(0))
    throw Error('This looks like a binary file. Use Download instead.')
  let original
  try {
    original = new TextDecoder('utf-8', {
      fatal: true,
      ignoreBOM: true,
    }).decode(bytes)
  } catch {
    throw Error('Only UTF-8 files can be edited. Use Download instead.')
  }
  const bom = original.startsWith('\uFEFF') ? '\uFEFF' : ''
  const text = original.slice(bom.length)
  const eol = text.match(/\r\n|\n|\r/)?.[0] || '\n'
  if (text.replaceAll(eol, '').match(/[\r\n]/))
    throw Error('Mixed line endings. Download this file to preserve them.')
  return { text: text.replaceAll(eol, '\n'), eol, bom, original }
}

function read(
  object,
  path,
  progress = () => {},
  limit = MAX_DOWNLOAD,
  isDir = false,
  signal,
) {
  return new Promise((resolve, reject) => {
    let timer,
      done = false
    const abort = () => fail('File loading cancelled.')
    const chunks = []
    const fail = (msg) => {
      chunks.length = 0
      done = true
      signal?.removeEventListener('abort', abort)
      clearTimeout(timer)
      reject(Error(msg))
    }
    const reset = () => {
      clearTimeout(timer)
      timer = setTimeout(
        () => fail('Read timed out. Check permissions and reconnect.'),
        30000,
      )
    }
    if (signal?.aborted) return abort()
    signal?.addEventListener('abort', abort, { once: true })
    reset()
    object.requestInputStream(path, (stream, mime) => {
      if (done || (mime === G.Object.STREAM_INDEX_MIMETYPE) !== isDir) {
        stream.sendAck('Unexpected stream', 0x030f)
        return fail('The requested file or folder is unavailable.')
      }
      let length = 0
      stream.onblob = (data) => {
        if (done) return stream.sendAck('Stopped', 0x0200)
        let bytes
        try {
          bytes = fromWire(data)
        } catch {
          stream.sendAck('Invalid file data', 0x030f)
          return fail('Received invalid file data.')
        }
        length += bytes.length
        if (length > limit) {
          stream.sendAck('Too large', 0x030d)
          return fail(
            'This exceeds the ' +
              limit / 1048576 +
              ' MB limit for ' +
              (limit === MAX_EDIT
                ? 'editing. Use Download instead.'
                : 'downloads.'),
          )
        }
        reset()
        chunks.push(bytes)
        progress(length)
        stream.sendAck('Received', 0)
      }
      stream.onend = () => {
        if (done) return
        done = true
        signal?.removeEventListener('abort', abort)
        clearTimeout(timer)
        resolve(new Blob(chunks))
      }
      stream.sendAck('Ready', 0)
    })
  })
}

function write(object, path, file, progress = () => {}) {
  return new Promise((resolve, reject) => {
    const stream = object.createOutputStream('application/octet-stream', path)
    let offset = 0,
      timer,
      done = false
    function finish(error, rejected = false) {
      if (done) return
      done = true
      clearTimeout(timer)
      // Guacamole.Client invalidates a rejected output stream itself.
      if (!rejected) stream.sendEnd()
      if (error) reject(error)
      else resolve()
    }
    function reset() {
      timer = setTimeout(
        () => finish(Error('Upload timed out. Check for a partial file.')),
        30000,
      )
    }
    reset()
    stream.onack = async (status) => {
      clearTimeout(timer)
      if (done) return
      const failure = uploadError(status, path)
      if (failure) return finish(failure, status.isError())
      progress(offset)
      if (offset >= file.size) return finish()
      try {
        const bytes = new Uint8Array(
          await file.slice(offset, offset + 6048).arrayBuffer(),
        )
        offset += bytes.length
        reset()
        stream.sendBlob(toWire(bytes))
      } catch (e) {
        finish(e)
      }
    }
  })
}

function filesystem(object, name) {
  return {
    name,
    read: (...args) => read(object, ...args),
    write: (...args) => write(object, ...args),
    async list(path, strict = false) {
      const result = await read(object, path, undefined, 16 * 1024 * 1024, true)
      const prefix = join(path, '')
      const index = JSON.parse(await result.text())
      if (!index || Array.isArray(index) || typeof index !== 'object')
        throw Error('Invalid folder listing.')
      const pairs = Object.entries(index)
      if (
        strict &&
        pairs.some(
          ([key, type]) =>
            !key.startsWith(prefix) ||
            !validName(key.slice(prefix.length)) ||
            typeof type !== 'string',
        )
      )
        throw Error(
          'Some entries could not be checked. Inspect the folder in the remote session.',
        )
      return pairs
        .filter(
          ([key]) =>
            key.startsWith(prefix) && validName(key.slice(prefix.length)),
        )
        .map(([key, type]) => ({
          path: key,
          name: nameOf(key),
          dir: type === G.Object.STREAM_INDEX_MIMETYPE,
        }))
    },
  }
}

export function connect(account, target, events) {
  const tunnel = new G.WebSocketTunnel(
    account.base.replace(/^http/, 'ws') + '/websocket-tunnel',
  )
  const client = new G.Client(tunnel)
  const endOffers =
    target.protocol?.toLowerCase() === 'rdp'
      ? incomingFiles(client, events.offer, (stream, progress) =>
          read(
            {
              requestInputStream(_path, ready) {
                ready(stream, 'application/octet-stream')
              },
            },
            '/',
            progress,
          ),
        )
      : () => {}
  const state = watchSession(
    G,
    tunnel,
    client,
    {
      ...events,
      error(message) {
        endOffers()
        events.error(message)
      },
    },
    () => {
      keyboard.reset()
      mouse.reset()
    },
  )
  client.onfilesystem = (obj, name) => {
    if (state.closed) return
    const drive = filesystem(obj, name || 'Shared drive')
    obj.onundefine = () => {
      if (!state.closed) {
        drive.removed = true
        events.removed(drive)
      }
    }
    events.drive(drive)
  }
  client.onclipboard = (stream, type) => {
    if (!type.startsWith('text/plain'))
      return stream.sendAck('Text only', 0x30f)
    const reader = new G.StringReader(stream)
    let value = ''
    let blocked = false
    reader.ontext = (s) => {
      if (blocked || state.closed) return
      if (value.length + s.length > 1048576) {
        blocked = true
        value = ''
        events.clipboard('')
        return
      }
      value += s
    }
    reader.onend = () => {
      if (!state.closed && !blocked) events.clipboard(value)
    }
  }
  const display = client.getDisplay()
  const element = display.getElement()
  const mouse = new G.Mouse(element)
  mouse.onEach(['mousedown', 'mousemove', 'mouseup'], (e) => {
    if (state.interactive) client.sendMouseState(e.state, true)
    e.preventDefault()
  })
  element.tabIndex = 0
  element.addEventListener('mousedown', () => element.focus())
  const keyboard = new G.Keyboard(element)
  keyboard.onkeydown = (k) => {
    if (state.interactive) client.sendKeyEvent(1, k)
    return false
  }
  keyboard.onkeyup = (k) => {
    if (state.interactive) client.sendKeyEvent(0, k)
  }
  element.addEventListener('blur', () => {
    keyboard.reset()
    mouse.reset()
  })
  client.connect(
    new URLSearchParams({
      token: account.token,
      GUAC_DATA_SOURCE: target.source,
      GUAC_ID: target.identifier,
      GUAC_TYPE: 'c',
      GUAC_WIDTH: 1280,
      GUAC_HEIGHT: 800,
      GUAC_DPI: 96,
      GUAC_TIMEZONE: Intl.DateTimeFormat().resolvedOptions().timeZone,
      GUAC_IMAGE: 'image/png',
    })
      .toString()
      .replaceAll('+', '%20'),
  )
  return {
    client,
    display,
    element,
    close() {
      endOffers()
      state.close()
    },
    resize: state.resize,
    send(text) {
      if (!state.interactive)
        throw Error('Wait for a working connection before sending text.')
      if (text.length > 1048576)
        throw Error('Clipboard text is too long. Use a file instead.')
      const writer = new G.StringWriter(
        client.createClipboardStream('text/plain'),
      )
      writer.sendText(text)
      writer.sendEnd()
    },
  }
}
