import React, { useState } from 'react'
import { FolderPlus, Trash2, Pencil, X } from 'lucide-react'
export function FolderTask({
  task,
  protocol,
  finish,
  check,
  send,
  show,
  screen,
  allowed,
}) {
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const explorer = protocol === 'rdp' && !task.drive.name.startsWith('/')
  const remove = task.kind === 'delete',
    rename = task.kind === 'rename'
  const label = remove ? 'Delete' : rename ? 'Rename' : 'New folder'
  const TaskIcon = remove ? Trash2 : rename ? Pencil : FolderPlus
  async function verify() {
    setBusy('check')
    try {
      if (!(await check()))
        setMessage('Folder not found yet. Confirm the location and try again.')
    } catch (e) {
      setMessage(e.message)
    } finally {
      setBusy('')
    }
  }
  async function copy() {
    setBusy('copy')
    try {
      await send(task.command || (rename ? task.newName : task.name))
      setMessage(
        task.command
          ? 'Paste at an empty SSH prompt with Ctrl+Shift+V. Review the pasted text before pressing Enter.'
          : 'Paste the name in Explorer, then press Enter.',
      )
    } catch (e) {
      setMessage(e.message)
    } finally {
      setBusy('')
    }
  }
  return (
    <section className="folderTask">
      <div className="folderHeading">
        <TaskIcon size={16} />
        <strong>{label}</strong>
        <span title={task.path}>
          <bdi>
            {task.drive.name === '/'
              ? task.path
              : task.drive.name + ' · ' + task.path}
          </bdi>{' '}
          {rename && (
            <>
              {' '}
              → <bdi>{task.newName}</bdi>
            </>
          )}
        </span>
        <button aria-label={'Dismiss ' + label.toLowerCase()} onClick={finish}>
          <X size={16} />
        </button>
      </div>
      {task.command ? (
        <>
          <p>
            Verify the SSH host and path, then run this at an empty Linux shell
            prompt.
            {remove &&
              (task.dir
                ? ' This removes an empty folder.'
                : ' Confirm only if you intend to permanently delete the file.')}
            {rename && ' Requires GNU mv. An existing destination is skipped.'}
          </p>
          <code>{task.command}</code>
        </>
      ) : explorer ? (
        <p>
          In remote File Explorer, open the matching folder on the shared drive.
          {remove ? (
            <>
              {' '}
              Select <bdi>{task.name}</bdi>, verify{' '}
              {task.dir ? 'it is empty and ' : ''}the path and press Delete.
              This may be permanent.
            </>
          ) : rename ? (
            <>
              {' '}
              Select <bdi>{task.name}</bdi>, press F2 and enter{' '}
              <bdi>{task.newName}</bdi> as the full name, including any
              extension.
            </>
          ) : (
            <>
              {' '}
              Press Ctrl+Shift+N, enter <bdi>{task.name}</bdi> and press Enter.
            </>
          )}
        </p>
      ) : (
        <p>
          Confirm the path on the remote host, then{' '}
          {remove
            ? 'delete the selected item'
            : rename
              ? 'rename the selected item'
              : 'create the folder'}{' '}
          manually. Guacamole only exposes file transfers here.
        </p>
      )}
      <div className="folderButtons">
        {!screen && (
          <button className="btn" onClick={show}>
            Show session
          </button>
        )}
        {(task.command || (explorer && !remove)) && (
          <button className="btn" disabled={!!busy || !allowed} onClick={copy}>
            {busy === 'copy'
              ? 'Checking…'
              : task.command
                ? 'Send command to remote clipboard'
                : 'Send name to remote clipboard'}
          </button>
        )}
        <button
          className="primary"
          disabled={!!busy || !allowed}
          onClick={verify}
        >
          {busy === 'check'
            ? 'Checking…'
            : remove
              ? 'Check deletion'
              : rename
                ? 'Check rename'
                : 'Check folder'}
        </button>
      </div>
      {message && <small role="status">{message}</small>}
    </section>
  )
}
