import React, { useState } from 'react'
import { Modal } from './Controls'
import { copyName, planAction, checkBefore } from './operations'
import { decode, MAX_EDIT } from './remote'

export function ItemAction({
  kind,
  file,
  protocol,
  drive,
  target,
  tabs,
  close,
  available,
  ready,
}) {
  const removing = kind === 'delete',
    duplicate = kind === 'duplicate'
  const [name, setName] = useState(
    duplicate ? copyName(file.name) : removing ? '' : file.name,
  )
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const title = removing
    ? 'Delete'
    : duplicate
      ? 'Duplicate text file'
      : 'Rename'
  const type = file.dir ? 'folder' : 'file'
  async function review(e) {
    e.preventDefault()
    if (!available || working) return
    setWorking(true)
    setError('')
    try {
      const task = planAction(kind, protocol, drive.name, file, name)
      const entries = await drive.list(task.parent, true)
      checkBefore(task, entries, tabs.current)
      if (removing && file.dir && (await drive.list(task.path, true)).length)
        throw Error(
          'This folder contains items. Only empty folders can be deleted here.',
        )
      if (duplicate) {
        const data = await decode(
          await drive.read(task.path, undefined, MAX_EDIT),
        )
        ready(task, data)
      } else ready(task)
    } catch (e) {
      setError(e.message)
    } finally {
      setWorking(false)
    }
  }
  return (
    <Modal
      onClose={close}
      locked={working}
      title={duplicate ? title : title + ' ' + type}
    >
      <form onSubmit={review}>
        <div className="itemLocation">
          <span>{target}</span>
          <bdi>
            {drive.name === '/' ? file.path : drive.name + ' · ' + file.path}
          </bdi>
        </div>
        {removing ? (
          <p>
            Deletion can be permanent. Check the connection and full path before
            deleting this {type} in the remote session.{' '}
            {file.dir ? 'Only empty folders are supported.' : ''}
          </p>
        ) : (
          <>
            <label>
              {duplicate ? 'Copy name' : 'New name'}
              <input
                name="newName"
                autoFocus
                required
                maxLength={255}
                value={name}
                disabled={working}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  setName(e.target.value)
                  setError('')
                }}
              />
            </label>
            <p>
              {duplicate
                ? 'Open the saved remote version as a new draft. Press Ctrl+S to write the copy. UTF-8 text files up to 2 MiB.'
                : 'Finish the rename in the remote session, then check the result here.'}
            </p>
          </>
        )}
        {!duplicate && (
          <p className="actionHint">
            Relay checks the folder first. Nothing runs automatically.
          </p>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="actions">
          <button
            type="button"
            autoFocus={removing}
            disabled={working}
            onClick={close}
          >
            Cancel
          </button>
          <button
            className={removing ? 'reviewDelete' : 'primary'}
            disabled={working || !available}
          >
            {working
              ? 'Checking…'
              : duplicate
                ? 'Open copy'
                : 'Continue in session'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
