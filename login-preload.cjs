// Sandboxed observer for the sign-in window only. No page-facing API.
// CSP can block a resource before Electron's request filter sees it.
const { ipcRenderer } = require('electron')
const seen = new Set()
document.addEventListener(
  'securitypolicyviolation',
  (e) => {
    if (!e.isTrusted || e.disposition !== 'enforce' || seen.size >= 24) return
    const kind = {
      'script-src-elem': 'script',
      'script-src': 'script',
      'style-src': 'stylesheet',
      'style-src-elem': 'stylesheet',
      'font-src': 'font',
      'img-src': 'image',
      'frame-src': 'subFrame',
      'connect-src': 'xhr',
      'form-action': 'form',
    }[e.effectiveDirective]
    if (!kind) return
    try {
      const u = new URL(e.blockedURI)
      if (u.protocol !== 'https:' || u.username || u.password) return
      const key = kind + ' ' + u.origin
      if (seen.has(key)) return
      seen.add(key)
      ipcRenderer.send('relay-signin-block', kind, u.origin)
    } catch {}
  },
  true,
)

// Only report whether the page rendered. Never send page text or field values.
function visible(el) {
  return (
    el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
    el.getClientRects().length > 0
  )
}
function rendered() {
  if (!document.body) return false
  if (
    [
      ...document.querySelectorAll(
        'input:not([type=hidden]),button,iframe,select,textarea,[role=button],canvas',
      ),
    ].some(visible)
  )
    return true
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let n
  while ((n = walk.nextNode())) {
    if (n.length && n.parentElement && visible(n.parentElement)) {
      const rect = document.createRange()
      rect.selectNodeContents(n)
      const box = rect.getBoundingClientRect()
      if (box.width > 1 && box.height > 1) return true
    }
  }
  return false
}
window.addEventListener(
  'DOMContentLoaded',
  () => {
    for (const delay of [9000, 25000]) {
      setTimeout(() => {
        if (!rendered()) ipcRenderer.send('relay-signin-empty', delay)
      }, delay)
    }
  },
  { once: true },
)
