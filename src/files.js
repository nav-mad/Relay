const collator = new Intl.Collator(undefined, { numeric: true })
export const byName = (a, b) =>
  Number(b.dir) - Number(a.dir) || collator.compare(a.name, b.name)
export const pageSize = 100
export function filterFiles(entries, hidden, term) {
  const q = term?.toLowerCase()
  if (!hidden && !q) return entries
  return entries.filter(
    (f) =>
      (!hidden || !f.name.startsWith('.')) &&
      (!q || f.name.toLowerCase().includes(q)),
  )
}
export function fromWire(data) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(data)
  const binary = atob(data)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}
export function toWire(bytes) {
  return bytes.toBase64 ? bytes.toBase64() : btoa(String.fromCharCode(...bytes))
}
