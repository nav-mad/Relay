// The numeric Guacamole status is more specific than the common SFTP message.
export function uploadError(status, path) {
  const detail = status.message || ''
  const open = /^sftp:\s*open failed\b/i.test(detail)
  const disabled = /^sftp:\s*upload disabled\b/i.test(detail)
  if (!open && !disabled && !status.isError()) return null
  const error = new Error(detail || 'Write denied.')
  if (!open && !disabled) return error
  const folder = path.slice(0, path.lastIndexOf('/')) || '/'
  const cause = disabled
    ? 'Uploads are disabled on this connection. Ask your Guacamole administrator.'
    : status.code === 0x0303
      ? 'Permission denied. Choose a folder where your SFTP account can create files.'
      : status.code === 0x0204
        ? 'The destination could not be found. Refresh the folder and check the path.'
        : status.code === 0x0202
          ? 'The SFTP connection timed out. Keep a copy of your draft before reconnecting.'
          : 'Check the filename, folder permissions and available space.'
  error.message = 'SFTP could not open ' + path + ' for writing. ' + cause
  error.sftp = { folder, cause, disabled }
  return error
}
