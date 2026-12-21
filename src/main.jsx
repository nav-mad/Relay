import {
  Library,
  libraryState,
  Bookmarks,
  Snippets,
  connectionKey,
} from './Library'
import { SessionTools, themes, label } from './SessionTools'
import { Compare } from './Compare'
import {
  Columns2,
  PanelsTopLeft,
  Bookmark,
  FileDiff,
  ListChecks,
  SquareTerminal,
} from 'lucide-react'
import { ItemAction } from './ItemAction'
import { checkResult, checkBefore, folded } from './operations'
import { Destination } from './Destination'
import { FileMenu } from './FileMenu'
import { FolderTask } from './FolderTask'
import { folderPlan } from './folder'
import { CodePanel } from './CodePanel'
import { byName, filterFiles, pageSize } from './files'
import { SessionStrip, describe } from './Connections'
import React, { useState, useRef, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Monitor,
  CodeXml,
  HardDrive,
  CircleHelp,
  Terminal,
  Clipboard,
  Settings,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Search,
  RefreshCw,
  FilePlus2,
  Ellipsis,
  House,
  CloudUpload,
  X,
  Download,
  WrapText,
  Save,
  Plus,
  Copy,
  ClipboardPaste,
  Check,
  CheckCircle2,
  CircleAlert,
  LoaderCircle,
  ArrowRight,
  FileCode2,
  PanelLeft,
  FolderOpen,
  ChevronLeft,
  RotateCw,
  Maximize,
  Minimize,
} from 'lucide-react'
import { openSearchPanel } from '@codemirror/search'
import { Editor, syntax } from './Editor'
import {
  connect,
  decode,
  join,
  parent,
  nameOf,
  validName,
  MAX_EDIT,
} from './remote'
import {
  IconButton as Icon,
  Mark,
  FileIcon,
  Modal,
  ConnectDialog,
  Screen,
} from './Controls'
import './styles.css'

const fmt = (n) =>
  n === undefined
    ? ''
    : n >= 1048576
      ? (n / 1048576).toFixed(1) + ' MB'
      : n >= 1024
        ? (n / 1024).toFixed(1) + ' KB'
        : n + ' B'
const dirty = (t) => t && (t.fresh || t.text !== t.saved)
const copy = (text) => window.relay.copy(text)
const paste = () => window.relay.paste()
function App() {
  const [account, setAccount] = useState(null)
  const [sessions, setSessions] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [pair, setPair] = useState([])
  const library = libraryState(account, setAccount)
  function activate(id) {
    if (pair.length && !pair.includes(id))
      setPair(pair.map((p) => (p === activeId ? id : p)))
    setActiveId(id)
  }
  function add(_auth, connection, beside = null) {
    const id = crypto.randomUUID()
    setSessions((existing) => {
      const previous = existing.filter(
        (item) => item.connection.name === connection.name,
      )
      const sequence = 1 + Math.max(0, ...previous.map((s) => s.sequence))
      return [
        ...existing,
        {
          id,
          connection,
          sequence,
          status: 'Connecting',
          changed: false,
          control: React.createRef(),
        },
      ]
    })
    if (beside) {
      setPair([beside, id])
      setActiveId(id)
    } else activate(id)
  }
  function options(id, patch) {
    setSessions((prev) =>
      prev.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    )
  }
  function update(id, status, changed) {
    setSessions((existing) =>
      existing.map((s) => (s.id === id ? { ...s, status, changed } : s)),
    )
  }
  function canEnd(items, all) {
    if (items.some((s) => s.control.current?.busy)) {
      alert('Wait for active transfers and saves to finish before closing.')
      return false
    }
    if (items.some((s) => s.control.current?.linked)) {
      alert(
        'Use End edit on the linked file before closing this session or signing out.',
      )
      return false
    }
    const dirty = items.filter((s) => s.control.current?.dirty)
    const label = all
      ? 'Disconnect all ' + items.length + ' sessions and sign out?'
      : 'Close the session for ' + describe(items[0].connection) + '?'
    if (dirty.length)
      return confirm(
        label +
          '\nUnsaved changes will be discarded in ' +
          dirty.map((s) => s.connection.name).join(', ') +
          '.',
      )
    return (
      (!all && items[0].status === 'Disconnected') ||
      !items.length ||
      confirm(label)
    )
  }
  function remove(id) {
    const item = sessions.find((s) => s.id === id)
    if (!item || !canEnd([item], false)) return
    const index = sessions.indexOf(item)
    const left = sessions.filter((s) => s !== item)
    if (pair.includes(id)) {
      setPair([])
      setActiveId(pair.find((k) => k !== id))
    } else if (activeId === id)
      setActiveId((left[index] || left.at(-1))?.id ?? null)
    setSessions(left)
  }
  function signOut() {
    if (!canEnd(sessions, true)) return
    sessions.forEach((s) => s.control.current?.stop())
    setSessions([])
    setPair([])
    setActiveId(null)
    setAccount(null)
    window.relay
      .logout()
      .catch(() => alert('Server sign-out could not be confirmed. Contact IT.'))
  }
  return (
    <Library.Provider value={library}>
      {!sessions.length ? (
        <ConnectDialog
          account={account}
          setAccount={setAccount}
          onStart={add}
          onSignOut={signOut}
        />
      ) : (
        <div className={pair.length ? 'stage paired' : 'stage'}>
          {sessions.map((item) => (
            <Workspace
              key={item.id}
              item={item}
              visible={item.id === activeId || pair.includes(item.id)}
              focused={item.id === activeId}
              position={pair.indexOf(item.id)}
              pairWith={(other) => setPair(other ? [item.id, other] : [])}
              options={(patch) => options(item.id, patch)}
              account={account}
              sessions={sessions}
              add={add}
              signOut={signOut}
              update={update}
              activate={activate}
              removeSession={remove}
            />
          ))}
        </div>
      )}
    </Library.Provider>
  )
}

function Workspace({
  item,
  visible,
  focused,
  position,
  pairWith,
  options,
  account,
  sessions,
  add,
  signOut,
  update,
  activate,
  removeSession,
}) {
  const split = position >= 0
  const target = item.connection
  const [selection, setSelection] = useState(null)
  const [picking, setPicking] = useState(false)
  const [menu, setMenu] = useState(null)
  const [selectedItem, setSelectedItem] = useState(null)
  const [task, setTask] = useState(null)
  const [destination, setDestination] = useState('/')
  const uploadTo = useRef(null)
  const [status, setStatus] = useState('Connecting'),
    [paused, setPaused] = useState(false)
  const [link, setLink] = useState(null)
  const linkedId = useRef(null)
  const [offer, setOffer] = useState(null)
  const parked = useRef(new Map())
  const [drives, setDrives] = useState([]),
    [drive, setDrive] = useState(null)
  const [splitSide, setSplitSide] = useState(false)
  const [path, setPath] = useState('/'),
    [items, setItems] = useState([]),
    [loading, setLoading] = useState(false),
    [filter, setFilter] = useState(null)
  const [tabs, setTabs] = useState([]),
    [active, setActive] = useState('')
  const [queue, setQueue] = useState([]),
    [expanded, setExpanded] = useState(false)
  const [dialog, setDialog] = useState(''),
    [note, setNote] = useState(null),
    [saving, setSaving] = useState(false),
    [drag, setDrag] = useState(false)
  const [cursor, setCursor] = useState({ line: 1, col: 1 }),
    [wrap, setWrap] = useState(localStorage.wrap === 'true'),
    [size, setSize] = useState(+localStorage.fontSize || 14)
  const [remoteText, setRemoteText] = useState(''),
    [draft, setDraft] = useState(''),
    [error, setError] = useState(''),
    [readPath, setReadPath] = useState('')
  const [singleSide, setSingleSide] = useState(innerWidth > 700),
    [screen, setScreen] = useState(true),
    [hidden, setHidden] = useState(localStorage.hidden === 'true')
  const side = split ? splitSide : singleSide
  const setSide = split ? setSplitSide : setSingleSide
  useEffect(() => {
    if (!focused) setSplitSide(false)
  }, [focused])
  const [pageIndex, setPageIndex] = useState(0)
  const [readBytes, setReadBytes] = useState(0)
  const pendingRead = useRef(null)
  const [newError, setNewError] = useState(''),
    [driveDelay, setDriveDelay] = useState(false)
  const session = useRef(null),
    fileInput = useRef(null),
    editor = useRef(null),
    callbacks = useRef(),
    cache = useRef(new Map()),
    timer = useRef(),
    generation = useRef(0),
    chain = useRef(Promise.resolve()),
    listId = useRef(0),
    openId = useRef(0)
  const tab = tabs.find((t) => t.path === active)
  const protocol = target?.protocol?.toLowerCase()
  const remoteLabel =
    protocol === 'ssh'
      ? 'SSH Terminal'
      : protocol === 'rdp'
        ? 'RDP Desktop'
        : protocol === 'vnc'
          ? 'VNC Desktop'
          : 'Remote session'
  const online = status === 'Connected'
  const transferring = queue.some((t) =>
    ['Active', 'Queued'].includes(t.status),
  )
  const files = React.useMemo(
    () => filterFiles(items, hidden, filter),
    [items, hidden, filter],
  )
  const page = Math.max(
    0,
    Math.min(pageIndex, Math.ceil(files.length / pageSize) - 1),
  )
  const startRow = page * pageSize
  React.useLayoutEffect(() => {
    setPageIndex(0)
  }, [filter, hidden, path, drive])
  const busy = saving || transferring || picking
  const hasChanges =
    !!link ||
    tabs.some(dirty) ||
    [...parked.current.values()].some((v) => v.tabs.some(dirty))
  const allowLeave = () =>
    !busy && (!hasChanges || confirm('Discard unsaved changes in all tabs?'))
  const canWrite = drive && !drive.removed && online && !paused
  function notify(text, bad = false) {
    clearTimeout(timer.current)
    setNote({ text, bad })
    timer.current = setTimeout(() => setNote(null), bad ? 6500 : 2600)
  }
  const report = (e) => notify(e.message || String(e), true)
  const close = () => {
    setDialog('')
    setSelectedItem(null)
  }
  React.useLayoutEffect(() => {
    if (focused && !screen && !dialog && tab) editor.current?.focus()
  }, [focused])
  function stop() {
    if (linkedId.current) window.relay.closeCode(linkedId.current)
    linkedId.current = null
    generation.current++
    pendingRead.current?.abort()
    openId.current++
    listId.current++
    clearTimeout(timer.current)
    session.current?.close()
    session.current = null
  }
  React.useImperativeHandle(item.control, () => ({
    busy,
    dirty: hasChanges,
    linked: !!link,
    visible,
    stop,
  }))
  React.useLayoutEffect(() => {
    start(account, target)
    return stop
  }, [])
  React.useLayoutEffect(() => {
    update(item.id, paused ? 'Connection interrupted' : status, hasChanges)
  }, [paused, status, hasChanges])
  function start(auth, connection) {
    if (linkedId.current)
      return notify('End the local edit before reconnecting.', true)
    if (busy)
      return notify('Wait for the current transfer or save to finish.', true)
    if (!allowLeave()) return
    session.current?.close()
    session.current = null
    const g = ++generation.current
    pendingRead.current?.abort()
    openId.current++
    listId.current++
    setReadPath('')
    setLoading(false)
    setFilter(null)
    setItems([])
    setDrives([])
    setOffer(null)
    parked.current.clear()
    setDrive(null)
    setMenu(null)
    setTask(null)
    setDriveDelay(false)
    setTabs([])
    setActive('')
    setQueue([])
    setError('')
    setPaused(false)
    setScreen(Boolean(connection))
    setExpanded(false)
    setRemoteText('')
    setDraft('')
    setNote(null)
    cache.current = new Map()
    close()
    setPath('/')
    setStatus('Connecting')
    function failed(msg) {
      if (g === generation.current) {
        setPaused(false)
        setStatus('Disconnected')
        setError(msg)
        setLoading(false)
        listId.current++
      }
    }
    try {
      session.current = connect(auth, connection, {
        opened() {
          if (g === generation.current) setStatus('Waiting for display')
        },
        paused(value) {
          if (g === generation.current) setPaused(value)
        },
        ready() {
          if (g === generation.current) setStatus('Connected')
        },
        offer(next) {
          if (g === generation.current) setOffer(next)
        },
        removed(fs) {
          if (g !== generation.current) return
          setDrives((all) => all.slice())
          notify(
            fs.name +
              ' is no longer shared. Download any unsaved edits before reconnecting.',
            true,
          )
        },
        drive(fs) {
          if (g !== generation.current) return
          setDrives((d) => [...d, fs])
          setDrive((prev) => prev || fs)
        },
        clipboard(text) {
          if (g === generation.current) setRemoteText(text)
        },
        error: failed,
      })
    } catch (e) {
      failed(e.message)
    }
  }
  useEffect(() => {
    if (!drive && online) {
      const id = setTimeout(() => setDriveDelay(true), 3500)
      return () => clearTimeout(id)
    }
  }, [target, online, drive])
  async function refresh(fs = drive, dir = path) {
    const id = ++listId.current
    if (!fs || fs.removed || !online) return
    setLoading(true)
    try {
      const entries = await fs.list(dir)
      if (id !== listId.current) return
      setItems(entries.sort(byName))
      setError('')
    } catch (e) {
      if (id === listId.current) setError(e.message)
    } finally {
      if (id === listId.current) setLoading(false)
    }
  }
  useEffect(() => {
    pendingRead.current?.abort()
    openId.current++
    setReadPath('')
    setItems([])
    setFilter(null)
    refresh()
  }, [drive, drive?.removed, path, online])
  useEffect(() => {
    const unload = (e) => {
      if (hasChanges || busy) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    const key = (e) => {
      if (
        !focused ||
        dialog ||
        screen ||
        document.querySelector('dialog[open]')
      )
        return
      if (e.key === 's' && (e.ctrlKey || e.meta)) {
        e.preventDefault()
        if (tab) save()
      }
      if (
        e.key === 'f' &&
        (e.ctrlKey || e.meta) &&
        editor.current &&
        !e.target.closest('input')
      ) {
        e.preventDefault()
        openSearchPanel(editor.current)
      }
    }
    window.addEventListener('beforeunload', unload)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('beforeunload', unload)
      window.removeEventListener('keydown', key)
    }
  })
  useEffect(() => {
    if (!visible) return
    document
      .querySelector('.app:not([hidden]) .tab.selected')
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [active, screen, visible])
  function showSession() {
    pendingRead.current?.abort()
    openId.current++
    setReadPath('')
    if (split) setSide(false)
    setScreen(true)
    if (screen && online)
      session.current?.element.focus({ preventScroll: true })
  }
  function select(file) {
    if (split || innerWidth <= 700) setSide(false)
    pendingRead.current?.abort()
    openId.current++
    setReadPath('')
    setActive(file)
    setScreen(!file)
  }
  async function open(file, code = false) {
    if (file.dir) {
      setPath(file.path)
      return
    }
    if (tabs.some((t) => t.path === file.path)) {
      select(file.path)
      if (code) await launchCode(tabs.find((t) => t.path === file.path))
      return
    }
    if (readPath === file.path && pendingRead.current) return
    pendingRead.current?.abort()
    const openingGeneration = generation.current
    const controller = new AbortController()
    pendingRead.current = controller
    const id = ++openId.current
    let last = 0
    const progress = (bytes) => {
      const now = performance.now()
      if (id === openId.current && now - last > 200) {
        last = now
        setReadBytes(bytes)
      }
    }
    setReadBytes(0)
    setReadPath(file.path)
    try {
      const data = await decode(
        await drive.read(
          file.path,
          progress,
          MAX_EDIT,
          false,
          controller.signal,
        ),
      )
      if (id !== openId.current) return
      cache.current.delete(file.path)
      setTabs((prev) => [
        ...prev,
        { path: file.path, ...data, saved: data.text },
      ])
      select(file.path)
      if (
        code &&
        item.control.current?.visible &&
        generation.current === openingGeneration &&
        !linkedId.current
      )
        await launchCode({ path: file.path, ...data, saved: data.text })
    } catch (e) {
      if (id === openId.current) report(e)
    } finally {
      if (id === openId.current) {
        pendingRead.current = null
        setReadPath('')
      }
    }
  }
  function changeTab(file, patch) {
    setTabs((prev) =>
      prev.map((t) => (t.path === file ? { ...t, ...patch } : t)),
    )
  }
  function remove(t) {
    if (saving) return
    if (link?.path === t.path) {
      select(t.path)
      return finishCode()
    }
    if (
      dirty(t) &&
      !confirm('Discard unsaved changes to ' + nameOf(t.path) + '?')
    )
      return
    const index = tabs.indexOf(t)
    const left = tabs.filter((x) => x !== t)
    setTabs(left)
    cache.current.delete(t.path)
    if (t === tab) {
      const next = (left[index] || left.at(-1))?.path || ''
      if (screen) setActive(next)
      else select(next)
    }
  }
  function changeDraftFolder() {
    setDestination(path !== parent(tab.path) ? path : parent(tab.path))
    setNewError('')
    setDialog('moveDraft')
  }
  function create(e) {
    e.preventDefault()
    const name = new FormData(e.target).get('name')
    const file = join(destination, name)
    if (!validName(name) || !name.trim())
      return setNewError('Use a filename without slashes.')
    if (!canWrite || busy) return setNewError('Wait for a writable session.')
    if (dialog === 'moveDraft' && (!tab?.fresh || tab.path === file))
      return setNewError('Choose a different name or folder.')
    if (
      (path === destination && items.some((f) => f.path === file)) ||
      tabs.some((t) => t.path === file)
    )
      return setNewError('A file with this name already exists.')
    if (dialog === 'folder') {
      if (task)
        return setNewError('Check or dismiss the current session action first.')
      try {
        const plan = folderPlan(protocol, drive.name, destination, name)
        setTask({ ...plan, drive })
        close()
        showSession()
        return
      } catch (e) {
        return setNewError(e.message)
      }
    }
    cache.current.delete(file)
    if (dialog === 'moveDraft') {
      changeTab(tab.path, { path: file, saveIssue: null })
      setPath(destination)
      select(file)
      close()
      return
    }
    setTabs([
      ...tabs,
      {
        path: file,
        text: '',
        original: '',
        saved: '',
        eol: '\n',
        bom: '',
        fresh: true,
      },
    ])
    select(file)
    close()
    setTimeout(() => editor.current?.focus(), 50)
  }
  const newFile = () => {
    setDestination(path)
    setNewError('')
    setDialog('new')
  }
  async function launchCode(t) {
    if (busy || !t || linkedId.current) return
    if (dirty(t))
      return notify(
        'Save your Relay changes before opening a local editor.',
        true,
      )
    setSaving(true)
    try {
      const result = await window.relay.openCode(nameOf(t.path), t.original)
      if (result.error) throw Error(result.error)
      if (result.cancelled) return
      linkedId.current = result.id
      setLink({ ...result, path: t.path })
    } catch (e) {
      report(e)
    } finally {
      setSaving(false)
    }
  }
  async function finishCode() {
    if (!link || busy) return
    if (
      !confirm(
        'Close the local editor first. Remove the temporary copy? Changes not sent to the VM will be lost.',
      )
    )
      return
    setSaving(true)
    try {
      const result = await window.relay.closeCode(link.id)
      if (result.error) throw Error(result.error)
      linkedId.current = null
      setLink(null)
    } catch (e) {
      report(e)
    } finally {
      setSaving(false)
    }
  }
  async function uploadCode(local) {
    if (!link || tab?.path !== link.path || busy || !canWrite)
      throw Error('The remote file is unavailable.')
    setSaving(true)
    try {
      const content = new Blob([local.text])
      const data = await decode(content)
      const current = await decode(
        await drive.read(link.path, undefined, MAX_EDIT),
      )
      if (current.original !== tab.original)
        throw Error(
          'The VM file changed. Upload blocked. Save a separate local copy and compare the versions.',
        )
      const check = await window.relay.readCode(link.id, local.hash)
      if (!check.unchanged)
        throw Error(
          'The local file changed. Review the latest save before uploading.',
        )
      await drive.write(link.path, content)
      const verified = await decode(
        await drive.read(link.path, undefined, MAX_EDIT),
      )
      if (verified.original !== data.original)
        throw Error(
          'Remote verification failed. Keep the local copy and check the VM file.',
        )
      cache.current.delete(link.path)
      changeTab(link.path, { ...verified, saved: verified.text, fresh: false })
      setLink({ ...link, hash: local.hash })
      notify('Local changes saved and verified.')
    } finally {
      setSaving(false)
    }
  }
  async function save() {
    if (link?.path === tab?.path || !canWrite || !dirty(tab) || saving) return
    if (transferring)
      return notify('Wait for the transfer to finish before saving.')
    setSaving(true)
    try {
      const content = tab.bom + tab.text.replaceAll('\n', tab.eol)
      const blob = new Blob([content])
      if (blob.size > MAX_EDIT)
        throw Error('This file exceeds the 2 MB editor limit.')
      const exists = (await drive.list(parent(tab.path), !!tab.fresh)).find(
        (f) =>
          tab.fresh ? folded(f.path) === folded(tab.path) : f.path === tab.path,
      )
      if (exists?.dir) throw Error('A folder has this name.')
      if (exists && tab.fresh) {
        changeTab(tab.path, {
          saveIssue:
            'This filename is already in use. Choose a different name or folder.',
        })
        return
      }
      if (exists) {
        const current = await decode(
          await drive.read(tab.path, undefined, MAX_EDIT),
        )
        if (
          current.original !== tab.original &&
          !confirm(
            describe(target) +
              '\nThe remote file already exists or changed since you opened it. Overwrite it with this version?',
          )
        )
          return
      } else if (
        !tab.fresh &&
        !confirm(describe(target) + '\nThis file was removed. Recreate it?')
      )
        return
      await drive.write(tab.path, blob)
      const check = await decode(
        await drive.read(tab.path, undefined, MAX_EDIT),
      )
      if (check.original !== content)
        throw Error(
          'Could not verify saved contents. Your edits are still open.',
        )
      changeTab(tab.path, {
        saved: tab.text,
        original: content,
        fresh: false,
        saveIssue: null,
      })
      if (currentPath.current === parent(tab.path))
        refresh(drive, currentPath.current)
      notify(nameOf(tab.path) + ' saved')
    } catch (e) {
      if (e.sftp) changeTab(tab.path, { saveIssue: e.message })
      else {
        changeTab(tab.path, { saveIssue: null })
        report(e)
      }
    } finally {
      setSaving(false)
    }
  }
  function chooseDrive(next) {
    if (link) return notify('End the local edit before switching drives.', true)
    if (busy || next === drive || !next) return
    parked.current.set(drive, {
      tabs,
      active,
      path,
      screen,
      cache: cache.current,
    })
    const previous = parked.current.get(next)
    parked.current.delete(next)
    pendingRead.current?.abort()
    openId.current++
    listId.current++
    setReadPath('')
    setError('')
    setItems([])
    setLoading(false)
    setTask(null)
    setDrive(next)
    setPath(previous?.path || '/')
    setTabs(previous?.tabs || [])
    setActive(previous?.active || '')
    setScreen(previous?.screen ?? true)
    cache.current = previous?.cache || new Map()
  }
  async function receiveOffer() {
    if (!offer || busy || !online || paused) return
    const id = crypto.randomUUID()
    const name = offer.name
    const update = (patch) =>
      setQueue((q) => q.map((t) => (t.id === id ? { ...t, ...patch } : t)))
    setQueue((q) => [
      { id, path: '/' + name, up: false, bytes: 0, status: 'Active' },
      ...q,
    ])
    setExpanded(true)
    try {
      const blob = await offer.accept((bytes) => update({ bytes }))
      const saved = await localDownload(blob, name)
      update({ status: saved ? 'Completed' : 'Skipped' })
    } catch (e) {
      update({ status: 'Failed', reason: e.message })
      report(e)
    }
  }
  async function localDownload(blob, name) {
    const result = await window.relay.download(name, await blob.arrayBuffer())
    if (result.error) throw Error(result.error)
    return !result.cancelled
  }
  const currentPath = useRef(path)
  currentPath.current = path
  const currentTabs = useRef(tabs)
  currentTabs.current = tabs
  function transfer(file, up, dir = path, batch = null) {
    if (!canWrite || saving) return
    if (up && !validName(file.name)) return notify('Invalid filename.', true)
    const dest = up ? join(dir, file.name) : file.path
    if (up && tabs.some((t) => t.path === dest))
      return notify('Close ' + file.name + ' before replacing it.', true)
    const id = crypto.randomUUID()
    const update = (patch) =>
      setQueue((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      )
    setQueue((prev) => [
      { id, path: dest, up, bytes: 0, status: 'Queued' },
      ...prev,
    ])
    setExpanded(true)
    chain.current = chain.current.then(async () => {
      update({ status: 'Active' })
      let last = 0,
        received = 0
      const progress = (bytes) => {
        received = bytes
        const now = performance.now()
        if (now - last > 125) {
          update({ bytes })
          last = now
        }
      }
      try {
        if (up) {
          const exists = (await drive.list(dir)).find((t) => t.path === dest)
          if (currentTabs.current.some((t) => t.path === dest))
            throw Error('Close the file before replacing it.')
          if (exists?.dir) throw Error('Folder with this name already exists.')
          if (
            exists &&
            !confirm('Replace ' + dest + ' on ' + describe(target) + '?')
          )
            return update({ status: 'Skipped' })
          await drive.write(dest, file, progress)
          await refresh(drive, currentPath.current)
        } else {
          const blob = await drive.read(dest, progress)
          if (batch) {
            const result = await window.relay.batchFile(
              batch,
              file.name,
              await blob.arrayBuffer(),
            )
            if (result.error) throw Error(result.error)
          } else if (!(await localDownload(blob, file.name)))
            return update({ status: 'Skipped' })
        }
        update({ status: 'Completed', bytes: up ? file.size : received })
      } catch (e) {
        update({ status: 'Failed', reason: e.message })
        report(e)
      }
    })
  }
  useEffect(() => {
    setSelection(null)
  }, [drive, path, online, filter, hidden])
  const selected = selection
    ? files.filter((f) => !f.dir && selection.has(f.path))
    : []
  const pageFiles = files
    .slice(startRow, startRow + pageSize)
    .filter((f) => !f.dir)
  function markFile(file) {
    setSelection((previous) => {
      const next = new Set(previous)
      if (next.has(file.path)) next.delete(file.path)
      else if (next.size < 100) next.add(file.path)
      return next
    })
  }
  async function downloadMarked() {
    if (!canWrite || busy || !selected.length) return
    setPicking(true)
    try {
      const result = await window.relay.beginBatch(selected.map((f) => f.name))
      if (result.error) throw Error(result.error)
      if (!result.id) return
      if (drive.removed || !item.control.current?.visible) {
        await window.relay.endBatch(result.id)
        return
      }
      for (const f of selected) transfer(f, false, path, result.id)
      chain.current = chain.current
        .then(() => window.relay.endBatch(result.id))
        .catch(report)
      setSelection(null)
    } catch (e) {
      report(e)
    } finally {
      setPicking(false)
    }
  }
  function upload(files, dir = path) {
    for (const f of files) transfer(f, true, dir)
  }
  function pickUpload(dir) {
    uploadTo.current = { drive, path: dir }
    fileInput.current?.click()
  }
  function popup(e, entry = null) {
    if (e.target.closest('input,select,textarea')) return
    e.preventDefault()
    e.stopPropagation()
    const r = e.currentTarget.getBoundingClientRect()
    setMenu({
      x: e.type === 'click' ? r.left : e.clientX || r.left + 24,
      y: e.type === 'click' ? r.bottom : e.clientY || r.top + 18,
      entry,
      path,
    })
  }
  function action(key, file) {
    const dir = file?.dir ? file.path : path
    if (key === 'open' || key === 'edit') return open(file, key === 'edit')
    if (key === 'download') return transfer(file, false)
    if (key === 'upload') return pickUpload(dir)
    if (key === 'multi')
      return setSelection(file && !file.dir ? new Set([file.path]) : new Set())
    if (key === 'refresh') return refresh()
    if (key === 'search') return setFilter('')
    if (key === 'copyName')
      return copy(file.name)
        .then(() => notify('Name copied to this computer'))
        .catch(report)
    if (['delete', 'rename', 'duplicate'].includes(key) && file) {
      if (task && key !== 'duplicate')
        return notify(
          'Check or dismiss the current session action first.',
          true,
        )
      if (!canWrite || busy || readPath)
        return notify('Wait for the current operation to finish.', true)
      setSelectedItem({ file, drive, generation: generation.current })
      setDialog(key)
      return
    }
    if (key === 'copy')
      return copy(file?.path || path)
        .then(() => notify('Path copied to this computer'))
        .catch(report)
    setDestination(dir)
    setNewError('')
    setDialog(key === 'folder' ? 'folder' : 'new')
  }
  useEffect(() => setMenu(null), [path, visible, side, drive, dialog, online])
  function startItemAction(plan, data) {
    if (
      selectedItem.generation !== generation.current ||
      selectedItem.drive.removed ||
      !item.control.current?.visible
    )
      throw Error('Session changed. Reopen the menu.')
    if (data) {
      cache.current.delete(plan.to)
      setTabs((prev) => [
        ...prev,
        { ...data, path: plan.to, fresh: true, saved: '' },
      ])
      select(plan.to)
      close()
      notify('Draft ready. Save to create the copy.')
      return
    }
    setTask({ ...plan, drive })
    close()
    showSession()
  }
  async function checkFolder() {
    const g = generation.current
    const entries = await task.drive.list(task.parent, true)
    if (
      g !== generation.current ||
      task.drive.removed ||
      currentTask.current !== task
    )
      return false
    let message = 'Folder verified on the remote drive.'
    if (task.kind) message = checkResult(task, entries)
    else {
      const found = entries.find((f) => f.path === task.path)
      if (!found) return false
      if (!found.dir) throw Error('That name belongs to a file, not a folder.')
    }
    setFilter(null)
    setPath(task.parent)
    if (currentPath.current === task.parent) {
      listId.current++
      setLoading(false)
      setError('')
      setItems(entries.sort(byName))
    }
    setTask(null)
    setSide(true)
    notify(message)
    return true
  }
  const currentTask = useRef(task)
  currentTask.current = task
  const toggleWrap = () => {
    localStorage.wrap = String(!wrap)
    setWrap(!wrap)
  }
  function clipboard() {
    setDraft(remoteText)
    setDialog('clipboard')
  }
  function send() {
    try {
      session.current.send(draft)
      close()
      notify('Clipboard text sent')
    } catch (e) {
      report(e)
    }
  }
  const crumbs = path.split('/').filter(Boolean)
  function breadcrumb(bits, full = false) {
    return (
      <div className="crumbs">
        <Icon title="Root folder" onClick={() => setPath('/')}>
          <House />
        </Icon>
        {bits.map((s, i) => (
          <React.Fragment key={i}>
            {i < bits.length - (full ? 5 : 3) ? (
              i === 0 ? (
                <span>…</span>
              ) : null
            ) : (
              <>
                <ChevronRight size={13} />
                <button
                  title={s}
                  onClick={() => setPath('/' + bits.slice(0, i + 1).join('/'))}
                >
                  {s}
                </button>
              </>
            )}
          </React.Fragment>
        ))}
      </div>
    )
  }
  return (
    <div
      hidden={!visible}
      inert={!visible}
      onPointerDownCapture={() => {
        if (!focused) activate(item.id)
      }}
      onFocusCapture={() => {
        if (!focused) activate(item.id)
      }}
      className={
        'app' +
        (side ? '' : ' noSide') +
        (focused ? ' focused' : '') +
        (position === 1 ? ' rightPane' : '')
      }
      style={{ '--code-size': size + 'px' }}
      onDragOver={(e) => {
        e.preventDefault()
        if (canWrite && !dialog && e.dataTransfer.types.includes('Files'))
          setDrag(true)
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setDrag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        if (canWrite && !dialog) upload(e.dataTransfer.files)
      }}
    >
      {focused && (
        <header>
          <div className="brand">
            <Mark />
            <span>Relay</span>
          </div>
          <span className="badge">Restricted</span>
          <SessionStrip
            activeId={item.id}
            sessions={sessions}
            activate={activate}
            remove={removeSession}
            openPicker={() => setDialog('connect')}
          />
          <div className="divider" />
          <button
            className={side ? 'active' : ''}
            onClick={() => setSide(!side)}
            aria-pressed={side}
            title="Toggle file browser"
            aria-label="Remote files"
          >
            <PanelLeft />
            <span>Files</span>
          </button>
          <button onClick={clipboard} title="Open clipboard">
            <Clipboard />
            <span>Clipboard</span>
          </button>
          <div className="divider" />
          <Icon
            title={split ? 'Exit split view' : 'Split view'}
            active={split}
            onClick={() => {
              if (split) pairWith(null)
              else if (sessions.length === 2)
                pairWith(sessions.find((s) => s.id !== item.id).id)
              else setDialog(sessions.length > 1 ? 'tools' : 'pair')
            }}
          >
            <Columns2 />
          </Icon>
          <button
            aria-label="Session tools"
            title="Session tools"
            onClick={() => setDialog('tools')}
          >
            <PanelsTopLeft />
            <span>Tools</span>
          </button>
          <Icon title="Settings" onClick={() => setDialog('settings')}>
            <Settings />
          </Icon>
        </header>
      )}
      {split && (
        <div
          className="paneTitle"
          style={{ '--accent': item.color || 'var(--brand)' }}
        >
          <button onClick={() => activate(item.id)} title={describe(target)}>
            <i />
            {label(item)}
          </button>
          <small>
            {target.protocol?.toUpperCase()} · {status}
          </small>
          <div className="spacer" />
          <Icon
            title={'Toggle files for ' + label(item)}
            onClick={() => setSide(!side)}
          >
            <PanelLeft size={15} />
          </Icon>
        </div>
      )}
      {visible && link && (screen || link.path !== active) && (
        <div className="incoming">
          <CodeXml size={18} />
          <span>
            {link.editor} · {link.path}
          </span>
          <button className="btn" onClick={() => select(link.path)}>
            Review edit
          </button>
        </div>
      )}
      {visible && offer && (
        <div className="incoming" role="status">
          <Download size={17} />
          <span>
            <b>{target.name}</b> offers <strong>{offer.name}</strong>
          </span>
          <button onClick={offer.decline}>Decline</button>
          <button
            className="primary"
            disabled={busy || !online || paused}
            onClick={receiveOffer}
          >
            Save as…
          </button>
        </div>
      )}
      {visible && menu && !dialog && (
        <FileMenu
          at={menu}
          action={action}
          dismiss={() => setMenu(null)}
          busy={busy}
          linked={!!link}
          canWrite={canWrite}
        />
      )}
      {task && (
        <FolderTask
          key={JSON.stringify([task.kind, task.path, task.to])}
          task={task}
          protocol={protocol}
          check={checkFolder}
          send={async (text) => {
            if (task.kind) {
              const entries = await drive.list(task.parent, true)
              checkBefore(task, entries, currentTabs.current)
              if (
                task.kind === 'delete' &&
                task.dir &&
                (await drive.list(task.path, true)).length
              )
                throw Error('Folder is no longer empty.')
            }
            if (
              currentTask.current !== task ||
              drive.removed ||
              !item.control.current?.visible ||
              item.control.current?.busy
            )
              throw Error('Session changed. Check the active connection.')
            session.current.send(text)
          }}
          screen={screen}
          show={showSession}
          allowed={canWrite && !busy}
          finish={() => setTask(null)}
        />
      )}
      <main>
        {side && (
          <aside onContextMenu={(e) => popup(e)}>
            <div className="filesTitle">
              <Icon
                className="sideClose"
                title="Hide files"
                onClick={() => setSide(false)}
              >
                <ChevronLeft />
              </Icon>
              <h2>Remote files</h2>
              <div className="spacer" />
              <Icon
                title="Search files"
                active={filter !== null}
                onClick={() => setFilter(filter === null ? '' : null)}
              >
                <Search />
              </Icon>
              <Icon title="New file" onClick={newFile} disabled={!canWrite}>
                <FilePlus2 />
              </Icon>
              <Icon
                title="Refresh folder"
                disabled={!canWrite || loading}
                onClick={() => refresh()}
              >
                <RefreshCw className={loading ? 'spin' : ''} />
              </Icon>
              <Icon title="File actions" onClick={(e) => popup(e)}>
                <Ellipsis />
              </Icon>
            </div>
            {(drive || protocol === 'rdp') && (
              <div className="driveLine">
                <HardDrive size={17} />
                {drives.length > 1 ? (
                  <select
                    aria-label="Remote drive"
                    value={drives.indexOf(drive)}
                    title={
                      busy
                        ? 'Wait for saves and transfers to finish before switching drives.'
                        : drive?.name
                    }
                    disabled={busy}
                    onChange={(e) =>
                      chooseDrive(drives[Number(e.target.value)])
                    }
                  >
                    {drives.map((d, i) => (
                      <option key={i} value={i}>
                        {d.name}
                        {drives.filter((x) => x.name === d.name).length > 1
                          ? ' #' + (i + 1)
                          : ''}
                        {d.removed ? ' (offline)' : ''}
                        {(d === drive
                          ? tabs
                          : parked.current.get(d)?.tabs
                        )?.some(dirty)
                          ? ' •'
                          : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <strong title={drive?.name}>
                    {drive?.name ||
                      (driveDelay ? 'No shared drive' : 'Checking drives…')}
                  </strong>
                )}
                {protocol === 'rdp' && (
                  <Icon
                    title="RDP file access"
                    onClick={() => setDialog('rdpFiles')}
                  >
                    <CircleHelp />
                  </Icon>
                )}
              </div>
            )}
            {filter !== null ? (
              <div className="filter">
                <Search />
                <input
                  placeholder="Filter files…"
                  autoFocus
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  onKeyDown={(e) => e.key === 'Escape' && setFilter(null)}
                />
                <Icon title="Close search" onClick={() => setFilter(null)}>
                  <X />
                </Icon>
              </div>
            ) : (
              <div className="path">
                {breadcrumb(crumbs)}
                <Icon
                  title="Up one level"
                  disabled={path === '/'}
                  onClick={() => setPath(parent(path))}
                >
                  <ArrowUp />
                </Icon>
              </div>
            )}
            {drive && (
              <div className="fileTools">
                {selection ? (
                  <>
                    <button
                      disabled={!pageFiles.length}
                      onClick={() =>
                        setSelection(new Set(pageFiles.map((f) => f.path)))
                      }
                    >
                      Select page
                    </button>
                    <button
                      className="markedDownload"
                      disabled={!selected.length || busy || !canWrite}
                      onClick={downloadMarked}
                    >
                      <Download size={13} />
                      Download ({selected.length})
                    </button>
                    <Icon
                      title="Cancel selection"
                      onClick={() => setSelection(null)}
                    >
                      <X size={13} />
                    </Icon>
                  </>
                ) : (
                  <>
                    <button
                      disabled={!canWrite}
                      onClick={() => setDialog('bookmarks')}
                    >
                      <Bookmark size={14} />
                      Bookmarks
                    </button>
                    <button
                      disabled={!canWrite}
                      onClick={() => setSelection(new Set())}
                    >
                      <ListChecks size={15} />
                      Select files
                    </button>
                  </>
                )}
              </div>
            )}
            {online && files.length > pageSize && (
              <div className="pager">
                <Icon
                  title="Previous files"
                  disabled={page === 0}
                  onClick={() => setPageIndex(page - 1)}
                >
                  <ChevronLeft />
                </Icon>
                <span>
                  {startRow + 1}–{Math.min(startRow + pageSize, files.length)}{' '}
                  of {files.length}
                </span>
                <Icon
                  title="Next files"
                  disabled={startRow + pageSize >= files.length}
                  onClick={() => setPageIndex(page + 1)}
                >
                  <ChevronRight />
                </Icon>
              </div>
            )}
            {online && loading && (
              <div className="fileLoad" role="status">
                <LoaderCircle className="spin" />
                Loading folder…
              </div>
            )}
            {online && readPath && (
              <div className="fileLoad" role="status">
                <span title={readPath}>{nameOf(readPath)}</span>
                {fmt(readBytes)}
                <Icon
                  title="Cancel opening file"
                  onClick={() => {
                    pendingRead.current?.abort()
                    openId.current++
                    setReadPath('')
                  }}
                >
                  <X />
                </Icon>
              </div>
            )}
            <div
              className="fileList"
              key={JSON.stringify([path, page, filter])}
            >
              {error && <div className="message error">{error}</div>}
              {!screen && !online && status === 'Disconnected' && (
                <button
                  className="btn retry"
                  onClick={() => start(account, target)}
                >
                  <RotateCw />
                  Reconnect
                </button>
              )}
              {online &&
                !drive?.removed &&
                files.slice(startRow, startRow + pageSize).map((file) => (
                  <div
                    key={file.path}
                    onContextMenu={(e) => popup(e, file)}
                    className={
                      'fileRow ' + (file.path === active ? 'selected' : '')
                    }
                  >
                    {selection && !file.dir && (
                      <input
                        type="checkbox"
                        aria-label={'Select ' + file.name}
                        checked={selection.has(file.path)}
                        disabled={
                          selection.size >= 100 && !selection.has(file.path)
                        }
                        onChange={() => markFile(file)}
                      />
                    )}
                    <button
                      className="file"
                      disabled={file.path === readPath}
                      onClick={(e) => {
                        if (!file.dir && (selection || e.ctrlKey || e.metaKey))
                          markFile(file)
                        else open(file)
                      }}
                      aria-keyshortcuts="Delete F2"
                      onKeyDown={(e) => {
                        if (
                          !canWrite ||
                          dialog ||
                          e.repeat ||
                          e.altKey ||
                          e.ctrlKey ||
                          e.metaKey ||
                          e.shiftKey
                        )
                          return
                        if (e.key === 'Delete' || e.key === 'F2') {
                          e.preventDefault()
                          e.stopPropagation()
                          action(e.key === 'Delete' ? 'delete' : 'rename', file)
                        }
                      }}
                      title={file.path}
                    >
                      <FileIcon {...file} />
                      <span>{file.name}</span>
                    </button>
                    {file.path === readPath ? (
                      <LoaderCircle className="spin" />
                    ) : (
                      !selection &&
                      !file.dir && (
                        <>
                          <span className="bytes">{fmt(file.size)}</span>
                          {!link && (
                            <Icon
                              title={'Open in local editor · ' + file.name}
                              className="fileDownload fileCode"
                              disabled={busy}
                              onClick={() => open(file, true)}
                            >
                              <CodeXml />
                            </Icon>
                          )}
                          <Icon
                            title={'Download ' + file.name}
                            disabled={saving}
                            className="fileDownload"
                            onClick={() => transfer(file, false)}
                          >
                            <Download />
                          </Icon>
                        </>
                      )
                    )}
                  </div>
                ))}
              {drive?.removed && (
                <div className="message">
                  This drive is offline. Download your unsaved edits before
                  reconnecting.
                </div>
              )}
              {online &&
                !error &&
                !files.length &&
                !loading &&
                drive &&
                !drive.removed && (
                  <div className="message">
                    {filter ? 'No matching files' : 'This folder is empty'}
                  </div>
                )}
              {online && !drive && !error && (
                <div className="message">
                  {driveDelay ? (
                    protocol === 'rdp' ? (
                      <>
                        Guacamole hasn’t shared a drive for this desktop.
                        <button
                          className="driveHelp"
                          onClick={() => setDialog('rdpFiles')}
                        >
                          How to access RDP files
                        </button>
                      </>
                    ) : (
                      'No shared files. Your administrator can enable SFTP for this connection.'
                    )
                  ) : (
                    'Waiting for a filesystem…'
                  )}
                </div>
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                const dir = uploadTo.current
                if (dir && dir.drive === drive) upload(e.target.files, dir.path)
                uploadTo.current = null
                e.target.value = ''
              }}
            />
            <button
              className="drop"
              disabled={!canWrite || saving}
              onClick={() => pickUpload(path)}
            >
              <CloudUpload size={24} />
              <span>
                <strong>Upload files</strong>
                <small>or drag and drop here</small>
              </span>
            </button>
          </aside>
        )}
        <article>
          <div className="tabsBar">
            <button
              className={'remoteTab ' + (screen ? 'selected' : '')}
              aria-pressed={screen}
              onClick={showSession}
              title={remoteLabel}
            >
              {protocol === 'ssh' ? <Terminal /> : <Monitor />}
              {remoteLabel}
            </button>
            <div className="tabs">
              {tabs.map((t) => (
                <div
                  key={t.path}
                  className={'tab ' + (t === tab && !screen ? 'selected' : '')}
                >
                  <button onClick={() => select(t.path)} title={t.path}>
                    <FileIcon name={nameOf(t.path)} />
                    <span>{nameOf(t.path)}</span>
                    {dirty(t) && <span className="unsaved" />}
                  </button>
                  <Icon
                    title={'Close ' + nameOf(t.path)}
                    onClick={() => remove(t)}
                    disabled={saving}
                  >
                    <X />
                  </Icon>
                </div>
              ))}
            </div>
            <Icon title="Create file" disabled={!canWrite} onClick={newFile}>
              <Plus />
            </Icon>
            <div className="spacer" />
            {protocol === 'ssh' && (
              <Icon
                title="Command snippets"
                onClick={() => setDialog('snippets')}
              >
                <SquareTerminal size={16} />
              </Icon>
            )}
            <Icon title="Compare files" onClick={() => setDialog('compare')}>
              <FileDiff size={16} />
            </Icon>
            <Icon
              title="Reconnect session"
              disabled={busy}
              onClick={() => {
                if (
                  status === 'Disconnected' ||
                  confirm('End this connection and start a new session?')
                )
                  start(account, target)
              }}
            >
              <RotateCw />
            </Icon>
            <Icon
              title={side ? 'Expand workspace' : 'Restore panels'}
              className="maximize"
              onClick={() => {
                setSide(!side)
                setExpanded(false)
              }}
            >
              {side ? <Maximize /> : <Minimize />}
            </Icon>
          </div>
          {screen ? (
            status === 'Disconnected' ? (
              <div className="empty" role="alert">
                <CircleAlert size={34} />
                <h2>{remoteLabel} disconnected</h2>
                <p>{error || 'The remote connection ended.'}</p>
                <button className="btn" onClick={() => start(account, target)}>
                  <RotateCw />
                  Reconnect
                </button>
                <button onClick={() => setDialog('connect')}>
                  Connections
                </button>
              </div>
            ) : !visible ? null : session.current ? (
              <Screen
                key={generation.current}
                session={session.current}
                online={online}
                opened={status !== 'Connecting'}
                paused={paused}
                focused={focused}
                filter={
                  protocol === 'ssh' ? themes[item.theme || 'Original'] : 'none'
                }
                label={remoteLabel}
                terminal={protocol === 'ssh'}
                reconnect={() => start(account, target)}
              />
            ) : (
              <div className="empty">
                <LoaderCircle className="spin" />
                Opening {remoteLabel}…
              </div>
            )
          ) : tab && link?.path === tab.path ? (
            <CodePanel
              key={link.id}
              link={link}
              tab={tab}
              busy={busy}
              online={canWrite}
              location={describe(target) + ' · ' + drive.name}
              upload={uploadCode}
              end={finishCode}
            />
          ) : tab ? (
            <>
              <div className="editorBar">
                <div className="location">
                  <FolderOpen />
                  <span dir="rtl">
                    <bdi>{tab.path}</bdi>
                  </span>
                </div>
                <div className="spacer" />
                {tab.fresh ? (
                  <button
                    className="codeButton"
                    title="Change the folder or filename for this draft"
                    disabled={busy || !canWrite}
                    onClick={changeDraftFolder}
                  >
                    <FolderOpen size={16} />
                    Change destination
                  </button>
                ) : (
                  <button
                    className="codeButton"
                    title="Choose a local text editor"
                    disabled={busy || !!link}
                    onClick={() => launchCode(tab)}
                  >
                    <CodeXml size={16} />
                    Local editor
                  </button>
                )}
                <Icon
                  title="Find and replace"
                  onClick={() => openSearchPanel(editor.current)}
                >
                  <Search />
                </Icon>
                <Icon title="Word wrap" active={wrap} onClick={toggleWrap}>
                  <WrapText />
                </Icon>
                <Icon
                  title="Download file"
                  onClick={() =>
                    localDownload(
                      new Blob([tab.bom + tab.text.replaceAll('\n', tab.eol)]),
                      nameOf(active),
                    ).catch(report)
                  }
                >
                  <Download />
                </Icon>
                <div className="divider" />
                <button
                  className="primary save"
                  title="Save file (Ctrl or Cmd + S)"
                  disabled={!canWrite || saving || transferring}
                  onClick={() =>
                    dirty(tab) ? save() : notify('All changes saved')
                  }
                >
                  <Save />
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
              {tab.saveIssue && (
                <div role="alert" className="saveProblem">
                  <CircleAlert size={16} />
                  <span>{tab.saveIssue} Your edits are still open.</span>
                </div>
              )}
              <Editor
                key={drives.indexOf(drive)}
                tab={tab}
                wrap={wrap}
                editorRef={editor}
                cache={cache}
                callbacks={callbacks}
                onText={(text) => changeTab(active, { text })}
                onCursor={setCursor}
              />
            </>
          ) : (
            <div className="empty">
              <button className="btn" onClick={showSession}>
                Return to {remoteLabel}
              </button>
            </div>
          )}
        </article>
      </main>
      <section className={'transfers ' + (expanded ? 'expanded' : '')}>
        <div className="transferTop">
          <button
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
          >
            <ArrowUpDown />
            <h2>Transfers</h2>
            <span className="count">{queue.length}</span>
          </button>
          <div className="spacer" />
          {queue.some((t) => !['Active', 'Queued'].includes(t.status)) && (
            <button
              className="clear"
              onClick={() =>
                setQueue((q) =>
                  q.filter((t) => ['Active', 'Queued'].includes(t.status)),
                )
              }
            >
              Clear history
            </button>
          )}
          <Icon
            title={expanded ? 'Collapse transfers' : 'Show transfers'}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <ChevronDown /> : <ChevronUp />}
          </Icon>
        </div>
        {expanded && (
          <div className="transferList">
            {!queue.length && <div className="nothing">No transfers yet</div>}
            {queue.map((t) => (
              <div key={t.id} className="transfer">
                <span className={'direction ' + (t.up ? 'up' : 'down')}>
                  {t.up ? <ArrowUp /> : <ArrowDown />}
                </span>
                <span className="transferName" title={nameOf(t.path)}>
                  {nameOf(t.path)}
                </span>
                <span className="how">{t.up ? 'Upload' : 'Download'}</span>
                <span className="dest" title={t.path}>
                  {parent(t.path)}
                </span>
                <span className="bytes">{fmt(t.bytes)}</span>
                <span className={'result ' + t.status} title={t.reason}>
                  {t.status === 'Completed' ? (
                    <CheckCircle2 />
                  ) : t.status === 'Failed' ? (
                    <CircleAlert />
                  ) : t.status === 'Active' ? (
                    <LoaderCircle className="spin" />
                  ) : null}
                  {t.status}
                </span>
                <Icon
                  title={'Dismiss ' + nameOf(t.path)}
                  disabled={['Active', 'Queued'].includes(t.status)}
                  onClick={() =>
                    setQueue((q) => q.filter((f) => f.id !== t.id))
                  }
                >
                  <X />
                </Icon>
              </div>
            ))}
          </div>
        )}
      </section>
      <footer title={describe(target)}>
        <span className={'dot ' + (paused ? 'paused' : online ? '' : 'off')} />
        {paused ? 'Connection interrupted' : status}
        {online && !paused && screen && (
          <span className="screenHint">Click inside to use the keyboard</span>
        )}
        <i />
        <span className="proto">{target.protocol?.toUpperCase()}</span>
        {screen && target.folders?.length > 0 && (
          <span className="folderTrail">{target.folders.join(' / ')}</span>
        )}
        <div className="spacer" />
        {tab && !screen && (
          <>
            <span>
              Ln {cursor.line}, Col {cursor.col}
            </span>
            <i />
            <span>Spaces: 2</span>
            <i />
            UTF-8
            <i />
            {tab.eol === '\r\n' ? 'CRLF' : tab.eol === '\r' ? 'CR' : 'LF'}
            <i />
            {syntax(tab.path)[0]}
          </>
        )}
      </footer>
      {drag && (
        <div className="drag">
          <CloudUpload size={42} />
          Upload to {path}
        </div>
      )}
      {dialog === 'tools' && (
        <SessionTools
          item={item}
          others={sessions.filter((s) => s.id !== item.id)}
          split={split}
          pair={(other) => {
            close()
            pairWith(other)
          }}
          duplicate={() => {
            close()
            add(account, target)
          }}
          options={options}
          files={!!canWrite}
          show={setDialog}
          close={close}
        />
      )}
      {dialog === 'snippets' && (
        <Snippets
          target={target}
          close={close}
          allowed={online && !paused && focused}
          send={(text) => {
            session.current.send(text)
            close()
            showSession()
            notify('Sent to remote clipboard. Review before running.')
          }}
        />
      )}
      {dialog === 'bookmarks' && drive && (
        <Bookmarks
          scope={JSON.stringify([
            connectionKey(target),
            drive.name,
            drives
              .slice(0, drives.indexOf(drive))
              .filter((d) => d.name === drive.name).length,
          ])}
          path={path}
          drive={drive.name}
          close={close}
          open={(folder) => {
            close()
            setSide(true)
            setFilter(null)
            if (path === folder) refresh()
            else setPath(folder)
          }}
        />
      )}
      {dialog === 'compare' && (
        <Compare
          tabs={tabs.filter((t) => t.path !== link?.path)}
          active={active}
          close={close}
        />
      )}
      {(dialog === 'connect' || dialog === 'pair') && (
        <ConnectDialog
          onClose={close}
          account={account}
          sessions={sessions}
          onStart={(auth, c) => {
            close()
            add(auth, c, dialog === 'pair' ? item.id : null)
          }}
          onSignOut={signOut}
        />
      )}
      {dialog === 'rdpFiles' && (
        <Modal title="RDP file access" onClose={close}>
          <p>
            Relay lists the drives and SFTP locations shared by Guacamole for
            this connection.
          </p>
          <ol className="rdpGuide">
            <li>
              In the remote desktop, open <b>File Explorer → This PC</b> and
              look for the redirected Guacamole drive.
            </li>
            <li>
              Copy a file into that drive. In Relay, select the drive and click{' '}
              <b>Refresh folder</b> to edit or download it.
            </li>
            <li>
              To send a file to Windows, use <b>Upload files</b> in Relay. Copy
              it from the redirected drive to your destination in Windows.
            </li>
          </ol>
          <p>
            If no drive appears, ask IT to enable drive redirection or SFTP for
            this Guacamole connection. Remote Windows disks are not shared
            automatically.
          </p>
          <div className="actions">
            <button className="primary" onClick={close}>
              Got it
            </button>
          </div>
        </Modal>
      )}
      {selectedItem &&
        ['delete', 'rename', 'duplicate'].includes(dialog) &&
        selectedItem.drive === drive && (
          <ItemAction
            kind={dialog}
            file={selectedItem.file}
            target={describe(target)}
            protocol={protocol}
            drive={drive}
            tabs={currentTabs}
            close={close}
            ready={startItemAction}
            available={canWrite && !busy}
          />
        )}
      {(dialog === 'new' || dialog === 'folder' || dialog === 'moveDraft') &&
        drive && (
          <Modal
            title={
              dialog === 'folder'
                ? 'New folder'
                : dialog === 'moveDraft'
                  ? 'Change draft destination'
                  : 'New file'
            }
            onClose={close}
          >
            <form onSubmit={create}>
              <Destination
                drive={drive}
                dir={destination}
                current={path}
                entries={items}
                loaded={!loading && !error}
                ssh={protocol === 'ssh'}
                pick={(dir) => {
                  setDestination(dir)
                  setNewError('')
                }}
              />
              {dialog === 'moveDraft' && (
                <p>
                  Your text stays in Relay until you save. Choose a new filename
                  or a writable folder and then press Ctrl+S in the editor.
                </p>
              )}
              {dialog === 'folder' && (
                <p>
                  Guacamole cannot create a folder directly. Relay will guide
                  you through the remote session and check the result.
                </p>
              )}
              <label>
                {dialog === 'folder' ? 'Folder name' : 'Filename'}
                <input
                  name="name"
                  defaultValue={dialog === 'moveDraft' ? nameOf(tab.path) : ''}
                  required
                  autoFocus
                  maxLength={255}
                  placeholder={dialog === 'folder' ? 'New folder' : 'notes.txt'}
                />
              </label>
              {newError && <p className="error">{newError}</p>}
              <div className="actions">
                <button type="button" onClick={close}>
                  Cancel
                </button>
                <button className="primary">
                  {dialog === 'folder'
                    ? 'Continue in session'
                    : dialog === 'moveDraft'
                      ? 'Use destination'
                      : 'Open in editor'}
                </button>
              </div>
            </form>
          </Modal>
        )}
      {dialog === 'settings' && (
        <Modal title="Settings" onClose={close}>
          <label className="setting">
            Editor font size
            <select
              value={size}
              onChange={(e) => {
                setSize(+e.target.value)
                localStorage.fontSize = e.target.value
              }}
            >
              {[12, 13, 14, 15, 16, 18, 20, 22].map((n) => (
                <option key={n} value={n}>
                  {n} px
                </option>
              ))}
            </select>
          </label>
          <label className="setting">
            Wrap long lines
            <input type="checkbox" checked={wrap} onChange={toggleWrap} />
          </label>
          <label className="setting">
            Show hidden files
            <input
              type="checkbox"
              checked={!hidden}
              onChange={() => {
                localStorage.hidden = String(!hidden)
                setHidden(!hidden)
              }}
            />
          </label>
          <p>Signed in to {account.base}</p>
          <div className="actions">
            <button onClick={signOut}>
              {sessions.length > 1
                ? 'Disconnect all and sign out'
                : 'Disconnect and sign out'}
            </button>
            <button className="primary" onClick={() => setDialog('connect')}>
              Connections
            </button>
          </div>
        </Modal>
      )}
      {dialog === 'clipboard' && (
        <Modal title="Clipboard" onClose={close} wide>
          <p>
            Send text to the remote clipboard, then paste it in your session.
            Changes to your local clipboard require an explicit action.
          </p>
          <textarea
            spellCheck={false}
            value={draft}
            placeholder="Type or paste text here…"
            onChange={(e) => setDraft(e.target.value)}
            autoFocus
            aria-label="Clipboard text"
          />
          <div className="clipButtons">
            <button
              onClick={async () => {
                try {
                  setDraft(await paste())
                } catch {
                  alert(
                    'Clipboard access unavailable. Paste into the text box instead.',
                  )
                }
              }}
            >
              <ClipboardPaste />
              Paste local
            </button>
            <button onClick={() => setDraft(remoteText)} disabled={!remoteText}>
              Load remote
            </button>
            <div className="spacer" />
            <button
              className="btn"
              disabled={!draft}
              onClick={async () => {
                try {
                  await copy(draft)
                  close()
                  notify('Copied to this computer')
                } catch {
                  alert('Select the text and copy it manually.')
                }
              }}
            >
              <Copy />
              Copy local
            </button>
            <button
              className="primary"
              disabled={!online || !draft}
              onClick={send}
            >
              Send remote
              <ArrowRight />
            </button>
          </div>
        </Modal>
      )}
      {note && (
        <div role="status" className={'note ' + (note.bad ? 'error' : '')}>
          {note.bad ? <CircleAlert /> : <Check />}
          {note.text}
          <Icon title="Dismiss" onClick={() => setNote(null)}>
            <X />
          </Icon>
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
