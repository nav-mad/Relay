import React from 'react'
import {
  Columns2,
  CopyPlus,
  PanelTop,
  SquareTerminal,
  FileDiff,
  Bookmark,
  Check,
} from 'lucide-react'
import { Modal } from './Controls'
import { describe } from './Connections'
const colors = {
  Default: '',
  Lavender: '#bb9aff',
  Sky: '#71c4ff',
  Mint: '#65dab6',
  Gold: '#edbc69',
  Rose: '#ff8798',
}
export const themes = {
  Original: 'none',
  Amber: 'grayscale(1) sepia(1) saturate(2.4)',
  'Green phosphor': 'grayscale(1) sepia(.9) hue-rotate(78deg) saturate(2)',
  Light: 'invert(1) hue-rotate(180deg)',
  'High contrast': 'contrast(1.45)',
}
export const label = (s) =>
  s.connection.name + (s.sequence > 1 ? ' #' + s.sequence : '')
export function SessionTools({
  item,
  others,
  split,
  pair,
  duplicate,
  options,
  show,
  close,
  files,
}) {
  return (
    <Modal title="Session tools" onClose={close} wide>
      <div className="sessionSummary">
        <span className="dot" />
        <strong>{label(item)}</strong>
        <small>{describe(item.connection)}</small>
      </div>
      <div className="toolGrid">
        <button onClick={duplicate}>
          <CopyPlus />
          Duplicate session
        </button>
        <button onClick={() => show('snippets')}>
          <SquareTerminal />
          Command snippets
        </button>
        <button disabled={!files} onClick={() => show('bookmarks')}>
          <Bookmark />
          Folder bookmarks
        </button>
        <button onClick={() => show('compare')}>
          <FileDiff />
          Compare files
        </button>
      </div>
      <div className="setting">
        Tab color
        <div className="swatches">
          {Object.entries(colors).map(([name, c]) => (
            <button
              key={name}
              style={{ '--swatch': c || '#494d61' }}
              title={name}
              aria-label={'Tab color ' + name}
              aria-pressed={(item.color || '') === c}
              onClick={() => options({ color: c })}
            >
              {(item.color || '') === c && <Check size={15} />}
            </button>
          ))}
        </div>
      </div>
      {item.connection.protocol?.toLowerCase() === 'ssh' && (
        <label className="setting">
          Terminal theme
          <select
            value={item.theme || 'Original'}
            onChange={(e) => options({ theme: e.target.value })}
          >
            {Object.keys(themes).map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      )}
      <h3 className="toolHeading">
        <Columns2 size={16} />
        Split with another session
      </h3>
      <div className="toolList">
        {split && (
          <div>
            <button onClick={() => pair(null)}>
              <PanelTop size={16} />
              Exit split view
            </button>
          </div>
        )}
        {others.map((s) => (
          <div key={s.id}>
            <button
              aria-label={'Split with ' + label(s)}
              title={describe(s.connection)}
              onClick={() => pair(s.id)}
            >
              <Columns2 size={16} />
              <bdi>{label(s)}</bdi>
              <small>
                {s.connection.protocol?.toUpperCase()} · {s.status}
              </small>
            </button>
          </div>
        ))}
        <div>
          <button onClick={() => show('pair')}>
            <CopyPlus size={16} />
            Open another connection beside this one
          </button>
        </div>
      </div>
    </Modal>
  )
}
