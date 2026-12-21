import { ConnectionList } from './Connections'
import React, { useState, useRef, useEffect } from 'react'
import {
  X,
  File,
  FileText,
  Folder,
  Braces,
  FileCode2,
  FileImage,
  FileArchive,
  Settings2,
  ShieldCheck,
  ChevronRight,
  Terminal,
  Server,
  Download,
  GitBranch,
  Monitor,
  LoaderCircle,
} from 'lucide-react'

export function IconButton({
  title,
  children,
  active = false,
  className = '',
  ...rest
}) {
  return (
    <button
      className={'icon ' + (active ? 'active ' : '') + className}
      aria-label={title}
      title={title}
      {...rest}
    >
      {children}
    </button>
  )
}
export function Mark() {
  return (
    <svg
      className="mark"
      width="34"
      height="34"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
    >
      <path d="M3 12 13 2h11L14 12l10 10H13z" fill="#c1afff" />
      <path d="M33 24 23 34H12l10-10L12 14h11z" fill="#9875ff" />
    </svg>
  )
}
export function FileIcon({ name, dir }) {
  if (dir)
    return (
      <Folder
        className="folder"
        size={19}
        strokeWidth={1.5}
        fill="currentColor"
      />
    )
  const type = name.split('.').pop()
  if (['js', 'ts', 'mjs'].includes(type))
    return <span className={'js ' + type}>{type === 'ts' ? 'TS' : 'JS'}</span>
  if (type === 'json')
    return <Braces color="#f6be68" size={18} strokeWidth={2.2} />
  if (type === 'md')
    return (
      <svg className="md" viewBox="0 0 22 17" width="19" height="16">
        <rect width="20" height="14" x="1" y="1.5" rx="2" fill="#7bb2fc" />
        <path
          fill="#171920"
          d="M3 12V5h2l2 3 2-3h2v7H9V8l-2 3-2-3v4zM14 5h2v4h2l-3 3-3-3h2Z"
        />
      </svg>
    )
  if (['env', 'conf', 'ini'].includes(type))
    return <Settings2 color="#b89bfa" />
  if (type === 'gitignore') return <GitBranch color="#fa9379" />
  if (type === 'sh') return <Terminal color="#69d5ac" />
  if (['zip', 'tar', 'gz'].includes(type))
    return <FileArchive color="#d6ab67" />
  if (['png', 'jpg', 'svg', 'gif'].includes(type))
    return <FileImage color="#ce96f9" />
  if (['log', 'txt'].includes(type)) return <FileText color="#a3b1c6" />
  if (['html', 'py', 'css'].includes(type)) return <FileCode2 color="#81ccf8" />
  return <File />
}

export function Modal({ title, onClose, children, wide, locked }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        if (!locked) onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current && !locked) onClose()
      }}
    >
      <section>
        <div className="modalTitle">
          <h2>{title}</h2>
          <IconButton title="Close" disabled={locked} onClick={onClose}>
            <X />
          </IconButton>
        </div>
        {children}
      </section>
    </dialog>
  )
}
export function ConnectDialog({
  onClose,
  onStart,
  account,
  setAccount,
  onSignOut,
  sessions = [],
}) {
  const [state, setState] = useState(null),
    [edit, setEdit] = useState(false),
    [waiting, setWaiting] = useState(false),
    [error, setError] = useState(''),
    [totp, setTotp] = useState(false),
    [sso, setSSO] = useState(true)
  useEffect(() => {
    window.relay
      .settings()
      .then(setState)
      .catch(() => setError('Could not read your server settings.'))
  }, [])
  const config = state?.config
  const setup = state && (!config || edit)
  async function submit(e) {
    e.preventDefault()
    const fields = Object.fromEntries(new FormData(e.target))
    setWaiting(true)
    setError('')
    try {
      if (setup) {
        const result = await window.relay.configure({
          guacamole: fields.url,
          identityProviders: fields.providers.split(/\s+/).filter(Boolean),
          signInAssets: fields.assets.split(/\s+/).filter(Boolean),
        })
        if (result.error) throw Error(result.error)
        if (result.config) {
          setState({ config: result.config, managed: false })
          setEdit(false)
          setSSO(true)
          setTotp(false)
        }
      } else {
        const data = await window.relay.login(sso ? { method: 'sso' } : fields)
        if (data.error) throw Error(data.error)
        if (data.totp) {
          setTotp(true)
          if (fields.code) setError('Check your authentication code.')
          return
        }
        setAccount(data)
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setWaiting(false)
    }
  }
  const title = account
    ? 'Choose a connection'
    : setup
      ? 'Approved servers'
      : 'Connect to Guacamole'
  const body = account ? (
    <>
      <p>
        {account.username} · {new URL(account.base).host}
      </p>
      <ConnectionList account={account} sessions={sessions} onStart={onStart} />
      <div className="actions">
        <button onClick={onSignOut}>
          {sessions.length ? 'Sign out of all sessions' : 'Sign out'}
        </button>
      </div>
    </>
  ) : !state ? (
    <p>{error || 'Checking settings…'}</p>
  ) : (
    <form key={setup ? 'setup' : 'login'} onSubmit={submit} autoComplete="off">
      {setup ? (
        <>
          <p>
            Use addresses confirmed by IT. Relay saves this list on this
            computer. Saving it won’t sign you in.
          </p>
          <label>
            Guacamole web address
            <input
              name="url"
              required
              autoFocus
              type="url"
              spellCheck={false}
              placeholder="https://gateway.example.org/guacamole"
              defaultValue={config?.guacamole || ''}
            />
          </label>
          <label>
            Dex and other sign-in servers
            <textarea
              name="providers"
              spellCheck={false}
              defaultValue={config?.identityProviders.join('\n') || ''}
              placeholder="https://dex.example.org"
            />
          </label>
          <p className="hint">
            For https://dex.example.org/auth enter https://dex.example.org. Use
            one address per line. Include nonstandard ports. Omit paths and
            commas. Leave blank for same-site sign-in.
          </p>
          <label>
            Sign-in file servers
            <textarea
              name="assets"
              spellCheck={false}
              defaultValue={config?.signInAssets?.join('\n') || ''}
              placeholder="Optional · one HTTPS origin per line"
            />
          </label>
          <p className="hint">
            Only add hosts verified by IT. These servers can supply scripts that
            run on the login page.
          </p>
        </>
      ) : (
        <>
          <div className="addresses">
            <b>Guacamole</b>
            <div>{config.guacamole}</div>
            {!!config.identityProviders.length && (
              <>
                <b>Sign-in only</b>
                {config.identityProviders.map((site) => (
                  <div key={site}>{site}</div>
                ))}
              </>
            )}
            {!!config.signInAssets?.length && (
              <>
                <b>Sign-in files only</b>
                {config.signInAssets.map((site) => (
                  <div key={site}>{site}</div>
                ))}
              </>
            )}
            {state.managed ? (
              <small>Managed by IT</small>
            ) : (
              <button
                type="button"
                disabled={waiting}
                onClick={() => {
                  setEdit(true)
                  setError('')
                }}
              >
                Edit approved servers
              </button>
            )}
          </div>
          {sso ? (
            <p>
              Verify the address before signing in. If the window stays blank,
              close it to check for blocked sign-in files.
            </p>
          ) : (
            <>
              <label>
                Username
                <input name="username" required autoComplete="off" />
              </label>
              <label>
                Password
                <input type="password" name="password" autoComplete="off" />
              </label>
              {totp && (
                <label>
                  Authentication code
                  <input
                    name="code"
                    autoFocus
                    autoComplete="one-time-code"
                    required
                  />
                </label>
              )}
            </>
          )}
          <button
            className="authSwitch"
            disabled={waiting}
            type="button"
            onClick={() => {
              setSSO(!sso)
              setTotp(false)
              setError('')
            }}
          >
            {sso ? 'Use username and password' : 'Use Dex or single sign-on'}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="actions">
        {edit && (
          <button
            type="button"
            disabled={waiting}
            onClick={() => {
              setEdit(false)
              setError('')
            }}
          >
            Cancel
          </button>
        )}
        <button className="primary" disabled={waiting}>
          {waiting ? (
            <LoaderCircle className="spin" />
          ) : setup ? (
            <ShieldCheck />
          ) : (
            <Server />
          )}
          {waiting
            ? 'Please wait…'
            : setup
              ? 'Review servers'
              : sso
                ? 'Sign in with Dex'
                : 'Sign in'}
        </button>
      </div>
    </form>
  )
  if (onClose)
    return (
      <Modal title={title} wide={!!account} onClose={onClose}>
        {body}
      </Modal>
    )
  return (
    <div className="gate">
      <div className={account ? 'entry choose' : 'entry'}>
        <div className="brand">
          <Mark />
          Relay
          <span className="limited">
            <ShieldCheck />
            Restricted
          </span>
        </div>
        <h1>{title}</h1>
        {body}
      </div>
    </div>
  )
}
export function Screen({
  session,
  online,
  opened,
  paused,
  label,
  terminal,
  focused,
  filter,
  reconnect,
}) {
  const ref = useRef(null)
  const [sized, setSized] = useState(false)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const { display, element, client } = session
    const host = ref.current
    element.setAttribute('aria-label', label)
    element.setAttribute('role', 'application')
    host.appendChild(element)
    let timer,
      last = ''
    function fit() {
      const w = host.clientWidth,
        h = host.clientHeight
      const width = display.getWidth(),
        height = display.getHeight()
      if (w < 1 || h < 1 || width < 1 || height < 1) return
      display.scale(Math.min(w / width, h / height))
      setSized(true)
      // SSH supports resizing its terminal. Keep RDP at its negotiated
      // resolution so fitting a panel cannot trigger an RDP reconnect.
      if (terminal && online && w >= 320 && h >= 160 && last !== w + 'x' + h) {
        clearTimeout(timer)
        timer = setTimeout(() => {
          last = w + 'x' + h
          if (
            Math.abs(w - display.getWidth()) > 12 ||
            Math.abs(h - display.getHeight()) > 24
          )
            client.sendSize(w, h)
        }, 240)
      }
    }
    const observer = new ResizeObserver(fit)
    observer.observe(host)
    session.resize(fit)
    fit()

    return () => {
      clearTimeout(timer)
      session.resize(null)
      observer.disconnect()
      element.blur()
      element.remove()
    }
  }, [session, online, label, terminal])
  useEffect(() => {
    if (
      focused &&
      online &&
      !document.querySelector('dialog[open]') &&
      !document.activeElement?.closest('input,textarea,select,.cm-content')
    )
      session.element.focus({ preventScroll: true })
  }, [focused, online, session])
  useEffect(() => {
    if (online && sized) return
    const id = setTimeout(() => setSlow(true), 15000)
    return () => clearTimeout(id)
  }, [sized, online])
  return (
    <div className="displayPanel">
      <div
        className="screen"
        style={{ filter }}
        ref={ref}
        onMouseDown={() => session.element.focus({ preventScroll: true })}
      />
      {paused && (
        <div className="stall" role="status">
          <LoaderCircle className="spin" />
          <strong>Waiting for Guacamole</strong>
          <span>Remote input is paused until the connection recovers.</span>
        </div>
      )}
      {!paused && (!online || !sized) && (
        <div className="remoteWait" role="status">
          <LoaderCircle className="spin" />
          <h2>
            {opened ? 'Waiting for ' + label : 'Opening secure connection…'}
          </h2>
          {slow && (
            <>
              <p>
                {opened
                  ? 'The tunnel is open. Guacamole has not sent the display yet.'
                  : 'The secure tunnel is taking longer than usual to open.'}{' '}
                You can keep waiting or reconnect.
              </p>
              <button className="btn" onClick={reconnect}>
                Reconnect
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
