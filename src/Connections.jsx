import { Library, Favorites, connectionKey, LibraryNote } from './Library'
import React, { useMemo, useState, useLayoutEffect, useRef } from 'react'
import {
  Folder,
  Monitor,
  Terminal,
  ChevronRight,
  Search,
  Plus,
  X,
} from 'lucide-react'

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
})
const folderName = (folders) =>
  folders ? folders.join('  /  ') || 'Ungrouped' : 'Folder unavailable'
export const describe = (c) =>
  [folderName(c.folders), c.name, c.protocol?.toUpperCase(), c.source]
    .filter(Boolean)
    .join(' · ')

export function ConnectionList({ account, onStart, sessions }) {
  const { favorites } = React.useContext(Library)
  const [only, setOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [region, setRegion] = useState('')
  const { folders, groups } = useMemo(() => {
    const folders = new Map(),
      grouped = new Map()
    for (const c of account.connections) {
      const key = JSON.stringify([c.source, c.folders])
      if (!grouped.has(key))
        grouped.set(key, {
          key,
          path: folderName(c.folders),
          source: c.source,
          items: [],
        })
      grouped.get(key).items.push(c)
      if (c.folders?.length) {
        c.folders.forEach((_, i) => {
          const path = c.folders.slice(0, i + 1)
          folders.set(JSON.stringify(path), folderName(path))
        })
      } else
        folders.set(JSON.stringify(c.folders ?? null), folderName(c.folders))
    }
    return {
      folders: [...folders].sort((a, b) => collator.compare(a[1], b[1])),
      groups: [...grouped.values()].sort(
        (a, b) =>
          collator.compare(a.path, b.path) ||
          collator.compare(a.source, b.source),
      ),
    }
  }, [account])
  const chosen = region ? JSON.parse(region) : undefined
  const terms = search.toLowerCase().trim().split(/\s+/)
  const visible = groups
    .map((g) => ({
      ...g,
      items: g.items.filter((c) => {
        const inside =
          !region ||
          (chosen?.length
            ? chosen.every((v, i) => c.folders?.[i] === v)
            : JSON.stringify(c.folders ?? null) === region)
        const fields = describe(c).toLowerCase()
        return (
          inside &&
          (!only || favorites.includes(connectionKey(c))) &&
          terms.every((q) => fields.includes(q))
        )
      }),
    }))
    .filter((g) => g.items.length)
  const count = visible.reduce((n, g) => n + g.items.length, 0)
  return (
    <>
      <div className="pickerFilters">
        <div>
          <Search size={16} />
          <input
            type="search"
            aria-label="Search connections"
            autoFocus
            placeholder="Search connections"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          value={region}
          onChange={(e) => setRegion(e.target.value)}
          aria-label="Region or folder"
        >
          <option value="">All regions</option>
          {folders.map(([id, name]) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="filterBar">
        <button
          aria-pressed={only}
          className={only ? 'active' : ''}
          onClick={() => setOnly(!only)}
        >
          ★ Favorites
        </button>
        <div className="groupCount" aria-live="polite">
          {count} {count === 1 ? 'connection' : 'connections'} ·{' '}
          {visible.length} {visible.length === 1 ? 'folder' : 'folders'}
        </div>
      </div>
      <div className="targets" key={region + ':' + search}>
        {visible.map((g) => (
          <details key={g.key} open>
            <summary>
              <ChevronRight size={14} />
              <Folder size={16} />
              <strong>{g.path}</strong>
              <small>{g.items.length}</small>
            </summary>
            {g.items.map((c) => {
              const open = sessions.filter((s) => s.connection === c).length
              const Glyph =
                c.protocol?.toLowerCase() === 'ssh' ? Terminal : Monitor
              return (
                <div className="choiceRow" key={c.identifier}>
                  <Favorites connection={c} />
                  <button
                    onClick={() => onStart(account, c)}
                    title={'Open new session · ' + describe(c)}
                  >
                    <Glyph size={18} />
                    <span>
                      {c.name}
                      <small>
                        {c.source} · {c.protocol?.toUpperCase()}
                      </small>
                    </span>
                    {open > 0 && <em>{open} open</em>}
                    <ChevronRight size={16} />
                  </button>
                </div>
              )
            })}
          </details>
        ))}
        {!count && (
          <div className="noMatches">
            No matching connections.
            <button
              onClick={() => {
                setOnly(false)
                setRegion('')
                setSearch('')
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
      <LibraryNote />
    </>
  )
}

export function SessionStrip({
  sessions,
  activeId,
  activate,
  remove,
  openPicker,
}) {
  const list = useRef(null)
  useLayoutEffect(() => {
    list.current
      ?.querySelector('[aria-pressed="true"]')
      ?.parentElement.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeId, sessions.length])
  return (
    <>
      <nav
        className="sessionList"
        aria-label="Open sessions"
        ref={list}
        onWheel={(e) => {
          if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY
        }}
      >
        {sessions.map(
          ({ id, connection: c, status, sequence, changed, color }) => {
            const selected = activeId === id
            const name = c.name + (sequence > 1 ? ' #' + sequence : '')
            const info = describe(c) + ' · ' + status
            return (
              <div
                key={id}
                style={
                  color ? { boxShadow: 'inset 0 -3px ' + color } : undefined
                }
                className={'sessionTab' + (selected ? ' current' : '')}
              >
                <button
                  title={info}
                  onClick={() => activate(id)}
                  aria-label={'Switch to ' + name}
                  aria-pressed={selected}
                >
                  <i
                    aria-label={status}
                    className={
                      'dot ' +
                      (status === 'Connected'
                        ? ''
                        : status === 'Disconnected'
                          ? 'off'
                          : 'paused')
                    }
                  />
                  <strong>
                    {name}
                    {changed ? ' •' : ''}
                    <small>
                      {[
                        c.protocol?.toUpperCase(),
                        c.folders?.at(-1) || c.source,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </strong>
                </button>
                <button
                  className="dismissSession"
                  title={'Close session · ' + name}
                  aria-label={'Close session ' + name}
                  onClick={() => remove(id)}
                >
                  <X size={14} />
                </button>
              </div>
            )
          },
        )}
      </nav>
      <button
        className="connection newSession"
        title="Open another connection"
        aria-label="New session"
        onClick={openPicker}
      >
        <Plus size={17} />
        <span>New session</span>
      </button>
    </>
  )
}
