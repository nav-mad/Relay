import { Review } from './Review'
import React, { useState, useEffect } from 'react'
import { CodeXml, Upload, CheckCircle2 } from 'lucide-react'

export function CodePanel({ link, tab, location, upload, end, busy, online }) {
  const [local, setLocal] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let stop = false,
      timer
    let current = link.hash
    async function check() {
      try {
        const data = await window.relay.readCode(link.id, current)
        if (stop) return
        setError(data.error || '')
        if (data.hash) {
          current = data.hash
          setLocal(data)
          setNotice('')
        }
      } catch {
        if (!stop) setError('Cannot check the local copy.')
      }
      if (!stop) timer = setTimeout(check, 1200)
    }
    check()
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [link.id])
  const changed = local && local.hash !== link.hash
  async function send() {
    if (!changed || busy || !online || error) return
    if (
      !confirm(
        'Write the reviewed local changes to ' +
          location +
          '?\n' +
          tab.path +
          '\nThis will replace the remote file.',
      )
    )
      return
    try {
      await upload(local)
      setNotice('Saved and verified on the VM.')
    } catch (e) {
      setNotice(e.message)
    }
  }
  return (
    <div className="codePanel">
      <div className="codeHeading">
        <CodeXml />
        <strong>Local editor · {link.editor}</strong>
        <div className="spacer" />
        <button className="btn" disabled={busy} onClick={end}>
          End edit
        </button>
      </div>
      <h2>{tab.path}</h2>
      <p>{location}</p>
      <div className="codeStatus" role="status">
        {error ||
          notice ||
          (busy
            ? 'Checking the file…'
            : changed
              ? 'Local changes ready for review'
              : 'Save in your editor to see your changes here.')}
      </div>
      {changed && (
        <Review key={local.hash} before={tab.original} after={local.text} />
      )}
      <div className="codeActions">
        <p>
          Only approved changes are sent back. Close your editor before ending
          this edit.
        </p>
        <button
          className="primary"
          disabled={busy || !online || !changed || !!error}
          onClick={send}
        >
          <Upload size={16} />
          Save to VM
        </button>
      </div>
    </div>
  )
}
