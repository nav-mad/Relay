// Compare line content only. Bound the alignment table, including on repeated lines.
export function compareLines(before, after) {
  const a = before.split('\n'),
    b = after.split('\n')
  if (a.length + b.length > 100000)
    throw Error('Compare up to 100,000 lines combined.')
  const rows = [],
    changes = []
  let i = 0,
    j = 0,
    endA = a.length,
    endB = b.length
  const same = () => rows.push([i++, j++, false])
  function change(x, y) {
    if (x === i && y === j) return
    changes.push(rows.length)
    while (i < x || j < y)
      rows.push([i < x ? i++ : null, j < y ? j++ : null, true])
  }
  while (i < endA && j < endB && a[i] === b[j]) same()
  while (i < endA && j < endB && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }
  const n = endA - i,
    m = endB - j
  let coarse = false
  if (n && m && n * m <= 3000000) {
    const w = m + 1,
      dp = new Uint32Array((n + 1) * w)
    for (let x = n - 1; x >= 0; x--)
      for (let y = m - 1; y >= 0; y--) {
        const k = x * w + y
        dp[k] =
          a[x + i] === b[y + j]
            ? 1 + dp[k + w + 1]
            : Math.max(dp[k + 1], dp[k + w])
      }
    let x = i,
      y = j
    const start = i,
      base = j
    while (x < endA && y < endB) {
      const k = (x - start) * w + y - base
      if (a[x] === b[y]) {
        change(x, y)
        same()
        x++
        y++
      } else if (dp[k + w] >= dp[k + 1]) x++
      else y++
    }
  } else if (n && m) {
    coarse = true
    const index = new Map()
    for (let k = j; k < endB; k++) index.set(b[k], index.has(b[k]) ? -1 : k)
    for (let x = i; x < endA; x++) {
      const y = index.get(a[x])
      if (y >= j) {
        change(x, y)
        same()
        while (i < endA && j < endB && a[i] === b[j]) same()
        x = i - 1
      }
    }
  }
  change(endA, endB)
  while (i < a.length) same()
  return { a, b, rows, changes, coarse }
}

// Work from exact UTF-8 text, keeping formatting changes separate from line edits.
function version(raw) {
  const bom = raw.startsWith('\uFEFF')
  const body = raw.slice(bom ? 1 : 0)
  const endings = new Set()
  const text = body.replace(/\r\n|\r|\n/g, (m) => {
    endings.add(m === '\r\n' ? 'CRLF' : m === '\r' ? 'CR' : 'LF')
    return '\n'
  })
  return {
    text,
    format: [
      endings.size > 1
        ? 'Mixed line endings'
        : [...endings][0] || 'No line breaks',
      bom ? 'BOM' : '',
    ]
      .filter(Boolean)
      .join(' · '),
  }
}
export function reviewChanges(before, after) {
  const left = version(before),
    right = version(after)
  const result = compareLines(left.text, right.text)
  let removed = 0,
    added = 0
  for (const [a, b, d] of result.rows)
    if (d) {
      if (a !== null) removed++
      if (b !== null) added++
    }
  return { ...result, removed, added, formats: [left.format, right.format] }
}
export function changedSpan(left, right) {
  if (left.length + right.length > 20000)
    return [
      ['', left, ''],
      ['', right, ''],
    ]
  const a = Array.from(left),
    b = Array.from(right)
  let start = 0,
    end = 0
  const n = Math.min(a.length, b.length)
  while (start < n && a[start] === b[start]) start++
  while (end < n - start && a[a.length - 1 - end] === b[b.length - 1 - end])
    end++
  return [a, b].map((s) => [
    s.slice(0, start).join(''),
    s.slice(start, s.length - end).join(''),
    s.slice(s.length - end).join(''),
  ])
}
