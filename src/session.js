// Never display raw WebSocket close reasons. They may contain URLs or tokens.
function failure(status, source, live, opened) {
  const code = status?.code
  const suffix =
    Number.isInteger(code) && code > 0 && code <= 65535
      ? ' (0x' + code.toString(16).padStart(4, '0').toUpperCase() + ')'
      : ''
  let message
  if (code === 0x0301 || code === 0x020a)
    message =
      'Guacamole needs a new sign-in. Sign out in Settings, then sign in again.'
  else if (code === 0x0303)
    message =
      'Guacamole denied access. Check your permission for this connection.'
  else if (code === 0x0201 || code === 0x031d)
    message =
      'Guacamole is busy or at its connection limit. Wait before reconnecting.'
  else if (source === 'client' && status?.message) message = status.message
  else if (code === 0x0202)
    message =
      'No response from Guacamole for 30 seconds. Check your network or VPN.'
  else if (live)
    message =
      'The connection to Guacamole ended. Reconnect to start a new session.'
  else if (opened)
    message =
      'The tunnel closed before the display was ready. Try this connection in Guacamole.'
  else
    message =
      'The secure WebSocket tunnel did not open. Check your VPN and try this connection in Guacamole.'
  return message + suffix
}

// Observe both layers. A normal WebSocket close does not fire tunnel.onerror
// or necessarily cause a Guacamole client state change.
export function watchSession(G, tunnel, client, events, releaseInput) {
  const display = client.getDisplay()
  let opened = false,
    synced = false,
    ready = false,
    closed = false,
    paused = false
  let onResize
  function finish(message) {
    if (closed) return
    closed = true
    releaseInput()
    if (message) events.error(message)
    client.disconnect()
  }
  function fail(status, source) {
    finish(failure(status, source, ready, opened))
  }
  function checkReady() {
    if (
      closed ||
      ready ||
      !synced ||
      !display.getWidth() ||
      !display.getHeight()
    )
      return
    ready = true
    events.ready()
  }
  display.onresize = () => {
    checkReady()
    onResize?.()
  }
  tunnel.receiveTimeout = 30000
  tunnel.unstableThreshold = 5000
  tunnel.onerror = (status) => fail(status, 'tunnel')
  client.onerror = (status) => fail(status, 'client')
  tunnel.onstatechange = (state) => {
    if (closed) return
    if (state === G.Tunnel.State.CLOSED) return fail()
    if (state === G.Tunnel.State.OPEN) {
      if (!opened) events.opened()
      opened = true
      if (paused) {
        releaseInput()
        paused = false
        events.paused(false)
      }
    } else if (state === G.Tunnel.State.UNSTABLE && opened && !paused) {
      releaseInput()
      paused = true
      events.paused(true)
    }
  }
  client.onstatechange = (state) => {
    if (closed) return
    if (state === G.Client.State.CONNECTED) {
      synced = true
      checkReady()
    } else if (state === G.Client.State.DISCONNECTED) fail()
  }
  client.onrequired = () =>
    finish(
      'This connection requires additional sign-in details. Open it in your usual Guacamole browser tab to complete the prompt.',
    )
  return {
    get closed() {
      return closed
    },
    get interactive() {
      return ready && !closed && !paused
    },
    resize(callback) {
      onResize = callback
    },
    close() {
      finish()
    },
  }
}
