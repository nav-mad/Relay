import { folderPlan } from './folder.js'

export function folded(s) {
  return s.normalize('NFC').toLowerCase()
}

function validate(name) {
  if (
    !name?.trim() ||
    name.length > 255 ||
    name === '.' ||
    name === '..' ||
    /[\/\\\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/.test(
      name,
    )
  )
    throw Error('Use a single name without invisible characters or slashes.')
}

export function copyName(name) {
  const index = name.lastIndexOf('.')
  return index > 0
    ? name.slice(0, index) + ' copy' + name.slice(index)
    : name + ' copy'
}

export function planAction(kind, protocol, drive, file, newName = '') {
  if (!['rename', 'delete', 'duplicate'].includes(kind))
    throw Error('Unknown file action.')
  if (file.dir && kind === 'duplicate')
    throw Error('Choose an individual text file.')
  validate(file.name)
  const parent = file.path.slice(0, file.path.lastIndexOf('/')) || '/'
  if (parent !== '/') parent.slice(1).split('/').forEach(validate)
  const source = folderPlan(protocol, drive, parent, file.name)
  if (source.path !== file.path) throw Error('Invalid source path.')
  const next = kind !== 'delete'
  if (next) {
    validate(newName)
    if (newName.trim() !== newName)
      throw Error('Remove leading or trailing spaces.')
    if (folded(newName) === folded(file.name))
      throw Error('Choose a different name.')
    if (
      protocol === 'rdp' &&
      (/[<>:"|?*]/.test(newName) ||
        newName.endsWith('.') ||
        /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(newName))
    )
      throw Error('Choose a Windows-compatible name.')
  }
  const dest = next ? folderPlan(protocol, drive, parent, newName) : null
  let command = null
  // Only literal, single-line paths eligible for mkdir are eligible here.
  if (source.command && kind !== 'duplicate') {
    const absolute = drive.replace(/\/$/, '') + file.path
    if (kind === 'delete')
      command = (file.dir ? 'rmdir -- ' : 'rm -i -- ') + "'" + absolute + "'"
    else if (dest.command)
      command =
        "mv -nT -- '" +
        absolute +
        "' '" +
        drive.replace(/\/$/, '') +
        dest.path +
        "'"
  }
  return {
    kind,
    parent,
    path: file.path,
    name: file.name,
    dir: file.dir,
    to: dest?.path,
    newName,
    command,
  }
}

export function checkBefore(task, entries, tabs) {
  if (!entries.some((f) => f.path === task.path && f.dir === task.dir))
    throw Error('The selected item changed or disappeared. Refresh the folder.')
  if (task.to && entries.some((f) => folded(f.path) === folded(task.to)))
    throw Error('That name is already in use. Choose a different name.')
  for (const tab of tabs) {
    const p = folded(tab.path)
    if (
      task.kind !== 'duplicate' &&
      (p === folded(task.path) || p.startsWith(folded(task.path) + '/'))
    )
      throw Error(
        'Close the open file or files inside this folder before continuing.',
      )
    if (
      task.to &&
      (p === folded(task.to) || p.startsWith(folded(task.to) + '/'))
    )
      throw Error(
        'A tab already uses that destination. Choose a different name.',
      )
  }
}

export function checkResult(task, entries) {
  if (entries.some((f) => f.path === task.path))
    throw Error(
      'The original name is still listed. Check the session and try again.',
    )
  if (task.kind === 'rename') {
    if (!entries.some((f) => f.path === task.to && f.dir === task.dir))
      throw Error(
        'The new name is missing or has a different type. Check the remote folder.',
      )
    return 'The new name is listed and the original name is gone.'
  }
  return 'The item is no longer listed in its folder.'
}
