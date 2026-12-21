import React, { useLayoutEffect, useRef } from 'react'
import {
  ListChecks,
  Trash2,
  Pencil,
  CopyPlus,
  TextCursorInput,
  FilePlus2,
  FolderPlus,
  FilePenLine,
  FolderOpen,
  Download,
  Upload,
  Copy,
  RefreshCw,
  SquareArrowOutUpRight,
  Search,
} from 'lucide-react'
export function FileMenu({ at, dismiss, action, canWrite, busy, linked }) {
  const box = useRef(null)
  useLayoutEffect(() => {
    const el = box.current,
      prev = document.activeElement
    const r = el.getBoundingClientRect()
    el.style.left = Math.max(6, Math.min(at.x, innerWidth - r.width - 6)) + 'px'
    el.style.top =
      Math.max(6, Math.min(at.y, innerHeight - r.height - 6)) + 'px'
    el.querySelector('button:enabled')?.focus({ preventScroll: true })
    const outside = (e) => {
      if (!el.contains(e.target)) dismiss()
    }
    const close = () => dismiss()
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('resize', close)
    window.addEventListener('blur', close)
    document.addEventListener('scroll', outside, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('blur', close)
      document.removeEventListener('scroll', outside, true)
      if (el.contains(document.activeElement))
        prev?.focus({ preventScroll: true })
    }
  }, [at])
  function keys(e) {
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault()
      dismiss()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const rows = [...box.current.querySelectorAll('button:enabled')]
    const i = rows.indexOf(document.activeElement)
    const n =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? rows.length - 1
          : (i + rows.length + (e.key === 'ArrowDown' ? 1 : -1)) % rows.length
    rows[n]?.focus()
  }
  const file = at.entry,
    folder = file?.dir
  const item = (name, Icon, key, disabled = false) => (
    <button
      role="menuitem"
      className={key === 'delete' ? 'removeItem' : ''}
      disabled={disabled}
      onClick={() => {
        dismiss()
        action(key, file)
      }}
    >
      <Icon size={16} />
      {name}
    </button>
  )
  return (
    <div
      ref={box}
      role="menu"
      className="fileMenu"
      aria-label="Remote file actions"
      onKeyDown={keys}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="menuName" title={file?.path || at.path}>
        {file?.name || at.path}
      </div>
      {file && (
        <>
          {item(
            folder ? 'Open folder' : 'Open in Relay',
            folder ? FolderOpen : FilePenLine,
            'open',
            !canWrite,
          )}
          {!folder && (
            <>
              {item(
                'Open in local editor…',
                SquareArrowOutUpRight,
                'edit',
                !canWrite || busy || linked,
              )}
              {item('Download…', Download, 'download', !canWrite || busy)}
            </>
          )}
          <hr />
        </>
      )}
      {item('New file…', FilePlus2, 'file', !canWrite || busy)}
      {item('New folder…', FolderPlus, 'folder', !canWrite || busy)}
      {item('Upload files…', Upload, 'upload', !canWrite || busy)}
      <hr />
      {file && (
        <>
          {!folder &&
            item(
              'Duplicate text file…',
              CopyPlus,
              'duplicate',
              !canWrite || busy,
            )}
          {item('Rename…', Pencil, 'rename', !canWrite || busy)}
          {item('Delete…', Trash2, 'delete', !canWrite || busy)}
          <hr />
          {item('Copy name', TextCursorInput, 'copyName')}
        </>
      )}
      {item('Select files…', ListChecks, 'multi', !canWrite)}
      {item('Copy path', Copy, 'copy')}
      {item('Search files', Search, 'search')}
      {item('Refresh folder', RefreshCw, 'refresh', !canWrite)}
    </div>
  )
}
