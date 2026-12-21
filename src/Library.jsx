import React, { createContext, useContext, useState } from 'react'
import {
  Star,
  Bookmark,
  Trash2,
  Plus,
  PenLine,
  Terminal,
  ArrowRight,
} from 'lucide-react'
import { Modal, IconButton } from './Controls'
import { describe } from './Connections'

export const Library = createContext()
export const connectionKey = (c) => JSON.stringify([c.source, c.identifier])
export function libraryState(account, setAccount) {
  const items = account?.library?.items
  function change(field, next) {
    const value = { ...items, [field]: next }
    setAccount((a) =>
      a?.token === account.token
        ? { ...a, library: { ...a.library, items: value } }
        : a,
    )
    window.relay
      .saveLibrary(value)
      .then((result) => {
        if (result?.error) throw Error(result.error)
      })
      .catch((e) => {
        setAccount((a) => (a?.library?.items === value ? account : a))
        alert(e.message)
      })
  }
  return {
    ...items,
    persistent: account?.library?.persistent,
    warning: account?.library?.warning,
    change,
  }
}
export function Favorites({ connection }) {
  const { favorites, change } = useContext(Library)
  const key = connectionKey(connection),
    starred = favorites.includes(key)
  return (
    <IconButton
      className="starToggle"
      title={(starred ? 'Unfavorite ' : 'Favorite ') + connection.name}
      aria-pressed={starred}
      onClick={() =>
        change(
          'favorites',
          starred ? favorites.filter((k) => k !== key) : [...favorites, key],
        )
      }
    >
      <Star size={16} fill={starred ? 'currentColor' : 'none'} />
    </IconButton>
  )
}
export function LibraryNote() {
  const { persistent, warning } = useContext(Library)
  return (
    <small className="storageNote">
      {warning ||
        (persistent
          ? 'Saved on this PC with Windows encryption.'
          : 'Memory only · saved items clear at sign-out.')}
    </small>
  )
}
export function Bookmarks({ scope, path, drive, open, close }) {
  const { bookmarks, change } = useContext(Library)
  const here = bookmarks.filter((b) => b.scope === scope)
  const has = here.some((b) => b.path === path)
  function remove(item) {
    change(
      'bookmarks',
      bookmarks.filter((b) => b !== item),
    )
  }
  return (
    <Modal title="Folder bookmarks" onClose={close}>
      <div className="itemLocation">
        <span>Current folder · {drive}</span>
        <bdi>{path}</bdi>
        <button
          className="btn"
          disabled={has}
          onClick={() => change('bookmarks', [...bookmarks, { scope, path }])}
        >
          <Bookmark size={15} />
          {has ? 'Bookmarked' : 'Bookmark this folder'}
        </button>
      </div>
      <div className="toolList">
        {here.map((b) => (
          <div key={b.path}>
            <button title={b.path} onClick={() => open(b.path)}>
              <Bookmark size={15} />
              <bdi>{b.path}</bdi>
            </button>
            <IconButton
              title={'Remove bookmark ' + b.path}
              onClick={() => remove(b)}
            >
              <Trash2 size={15} />
            </IconButton>
          </div>
        ))}
        {!here.length && (
          <p>Save a shortcut to a folder on this connection and drive.</p>
        )}
      </div>
      <LibraryNote />
    </Modal>
  )
}

export function Snippets({ target, close, send, allowed }) {
  const { snippets, change } = useContext(Library)
  const [index, setIndex] = useState(null)
  const [title, setTitle] = useState(''),
    [text, setText] = useState(''),
    [error, setError] = useState('')
  function edit(i) {
    setIndex(i)
    setTitle(snippets[i]?.title || '')
    setText(snippets[i]?.text || '')
    setError('')
  }
  const valid =
    text.trim() && !/[\x00-\x1f\x7f\u2028-\u202e\u2066-\u2069]/.test(text)
  function save(e) {
    e.preventDefault()
    if (!valid || !title.trim())
      return setError('Use a name and one line of plain text.')
    const next = snippets.slice()
    next[index < 0 ? next.length : index] = { title: title.trim(), text }
    change('snippets', next)
    edit(null)
  }
  return (
    <Modal title="Command snippets" onClose={close} wide>
      {index === null ? (
        <>
          <p>
            Review a command before sending it to the remote clipboard. Paste it
            yourself in the intended session. Keep passwords and tokens out of
            snippets.
          </p>
          <div className="toolList">
            {snippets.map((s, i) => (
              <div key={i}>
                <button onClick={() => edit(i)}>
                  <Terminal size={16} />
                  <bdi>{s.title}</bdi>
                  <PenLine size={14} />
                </button>
                <IconButton
                  title={'Delete snippet ' + s.title}
                  onClick={() => {
                    if (confirm('Remove this saved snippet?'))
                      change(
                        'snippets',
                        snippets.filter((_, j) => i !== j),
                      )
                  }}
                >
                  <Trash2 size={15} />
                </IconButton>
              </div>
            ))}
          </div>
          <div className="actions">
            <button
              className="primary"
              disabled={snippets.length >= 100}
              onClick={() => edit(-1)}
            >
              <Plus size={16} />
              New snippet
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={save}>
          <label>
            Snippet name
            <input
              autoFocus
              value={title}
              maxLength={80}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label>
            Command
            <textarea
              rows={4}
              value={text}
              maxLength={4096}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
            />
          </label>
          <p>
            Destination · {describe(target)}
            <br />
            One line only. Sending replaces the remote clipboard and does not
            press Enter.
          </p>
          {error && <p className="error">{error}</p>}
          <div className="actions">
            <button type="button" onClick={() => edit(null)}>
              Back
            </button>
            <button className="btn" disabled={!valid || !title.trim()}>
              Save snippet
            </button>
            <button
              type="button"
              className="primary"
              disabled={!allowed || !valid}
              onClick={() => {
                try {
                  send(text)
                } catch (e) {
                  setError(e.message)
                }
              }}
            >
              Send to remote clipboard
              <ArrowRight size={15} />
            </button>
          </div>
        </form>
      )}
      <LibraryNote />
    </Modal>
  )
}
