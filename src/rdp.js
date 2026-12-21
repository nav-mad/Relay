// Accept only a leaf name that is safe to suggest in a Windows save dialog.
export function safeOfferName(name) {
  return (
    typeof name === 'string' &&
    name.length > 0 &&
    name.length <= 255 &&
    !/[<>:"/\\|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(name) &&
    !/[. ]$/.test(name) &&
    !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)
  )
}

// Guacamole's RDP Download folder may send an independent file instruction.
// Keep the stream unacknowledged until the user explicitly accepts this offer.
export function incomingFiles(client, show, receive) {
  let pending,
    active = false,
    closed = false
  client.onfile = (stream, mime, name) => {
    if (closed || pending || active || !safeOfferName(name)) {
      stream.sendAck('Download unavailable', 0x0303)
      return
    }
    const clear = () => {
      clearTimeout(timer)
      pending = null
      show(null)
    }
    const offer = {
      name,
      decline() {
        if (pending !== offer) return
        clear()
        stream.sendAck('Declined', 0x0303)
      },
      async accept(progress) {
        if (pending !== offer || closed)
          throw Error('The download offer ended.')
        clear()
        active = true
        try {
          return await receive(stream, progress)
        } finally {
          active = false
        }
      },
    }
    pending = offer
    const timer = setTimeout(() => offer.decline(), 30000)
    // A peer sending data without waiting for permission cannot be saved.
    stream.onblob = stream.onend = () => offer.decline()
    show(offer)
  }
  return () => {
    closed = true
    pending?.decline()
  }
}
