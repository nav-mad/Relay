import React, { useEffect, useState } from 'react'
import { ArrowUp, Folder, FolderOpen } from 'lucide-react'
import { parent } from './remote'
import { byName } from './files'

export function Destination({
  drive,
  dir,
  pick,
  ssh,
  current,
  entries,
  loaded,
}) {
  const [browse, setBrowse] = useState(false)
  const [listing, setListing] = useState(null)
  const [query, setQuery] = useState('')
  useEffect(() => {
    if (!browse) return
    let ignore = false
    setListing(null)
    setQuery('')
    const request =
      dir === current && loaded ? Promise.resolve(entries) : drive.list(dir)
    request
      .then((files) => {
        if (!ignore)
          setListing({ dir, dirs: files.filter((f) => f.dir).sort(byName) })
      })
      .catch(() => {
        if (!ignore)
          setListing({
            dir,
            error: 'Cannot list this folder. Choose another location.',
          })
      })
    return () => {
      ignore = true
    }
  }, [browse, dir, drive, current, loaded, entries])
  const visible = listing?.dir === dir ? listing : null
  const filtered = visible?.dirs?.filter((f) =>
    f.name.toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <div className="targetPicker">
      <div className="targetLabel">
        <FolderOpen size={16} />
        <bdi>{drive.name === '/' ? dir : drive.name + ' · ' + dir}</bdi>
        <button
          type="button"
          className="btn"
          onClick={() => setBrowse(!browse)}
        >
          {browse ? 'Done' : 'Change folder'}
        </button>
      </div>
      {browse && (
        <>
          <div className="targetNav">
            <button
              type="button"
              aria-label="Parent folder"
              title="Parent folder"
              disabled={dir === '/'}
              onClick={() => pick(parent(dir))}
            >
              <ArrowUp size={16} />
            </button>
            <input
              type="search"
              placeholder="Filter folders…"
              aria-label="Filter folders"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault()
              }}
            />
          </div>
          <div className="targetList" key={dir}>
            {!visible ? (
              <p>Loading folders…</p>
            ) : visible.error ? (
              <p className="error">{visible.error}</p>
            ) : !filtered.length ? (
              <p>{query ? 'No matches' : 'No subfolders'}</p>
            ) : (
              <>
                {filtered.slice(0, 100).map((f) => (
                  <button
                    type="button"
                    key={f.path}
                    onClick={() => pick(f.path)}
                  >
                    <Folder size={15} />
                    <bdi>{f.name}</bdi>
                  </button>
                ))}
                {filtered.length > 100 && <p>Filter to see more folders.</p>}
              </>
            )}
          </div>
        </>
      )}
      {ssh && dir === '/' && (
        <p className="rootTip">
          The top level may be read-only. Choose your home folder or another
          writable folder on this drive.
        </p>
      )}
    </div>
  )
}
