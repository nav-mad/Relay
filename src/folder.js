// A Guacamole stream is a file, never a directory. Never send a "put"
// request to simulate mkdir. Only offer a literal command for simple paths.
export function folderPlan(protocol, drive, parent, name) {
  const parts = parent === '/' ? [] : parent.slice(1).split('/')
  if (
    !parent.startsWith('/') ||
    [...parts, name].some(
      (s) =>
        !s ||
        s === '.' ||
        s === '..' ||
        /[\/\\\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(s),
    )
  )
    throw Error('Use a folder name without slashes or control characters.')
  const path = (parent === '/' ? '' : parent) + '/' + name
  const simple = (s) => /^[a-zA-Z0-9 _.-]+$/.test(s) && s !== '.' && s !== '..'
  if (protocol === 'ssh' && drive.startsWith('/') && !drive.includes('//')) {
    const root = drive.replace(/\/$/, '')
    const absolute = root + path
    if (absolute.length <= 400 && absolute.slice(1).split('/').every(simple))
      return { path, name, parent, command: "mkdir -- '" + absolute + "'" }
  }
  return { path, name, parent, command: null }
}
