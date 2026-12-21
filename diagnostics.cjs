const { assetOrigin, allowLogin } = require('./policy.cjs')
function diagnostics(config) {
  const files = new Set(),
    other = new Set(),
    known = new Set()
  function record(kind, raw) {
    const origin = assetOrigin(raw)
    if (!origin) return
    const isFile = ['script', 'stylesheet', 'font', 'image'].includes(kind)
    if (!isFile && !['xhr', 'form', 'subFrame'].includes(kind)) return
    const group =
      allowLogin(config, origin) ||
      (isFile && config.signInAssets.includes(origin))
        ? known
        : isFile
          ? files
          : other
    if (group.size < 8) group.add(origin)
  }
  function report() {
    const lines = []
    if (files.size)
      lines.push(
        'Blocked sign-in files',
        ...files,
        'Ask IT to verify the required hosts. Add only verified ones under Sign-in file servers.',
      )
    if (other.size)
      lines.push(
        'Other blocked sign-in requests',
        ...other,
        'Ask IT which sign-in servers are needed.',
      )
    if (known.size)
      lines.push(
        'An approved server’s page policy blocked content. Ask IT to check the sign-in configuration.',
      )
    return lines.join('\n')
  }
  return { record, report }
}
module.exports = { diagnostics }
