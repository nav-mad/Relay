import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { reviewChanges, changedSpan } from './diff'
const size = 120
export function Review({ before, after }) {
  const result = useMemo(() => {
    try {
      return reviewChanges(before, after)
    } catch (e) {
      return { error: e.message }
    }
  }, [before, after])
  const [block, setBlock] = useState(0)
  const [page, setPage] = useState(() =>
    Math.floor((result.changes?.[0] || 0) / size),
  )
  const view = useRef(null)
  useLayoutEffect(() => {
    const el = view.current
    if (el)
      el.scrollTop = Math.max(
        0,
        (el.querySelector('.here')?.offsetTop || 0) - 55,
      )
  }, [block, page])
  if (result.error)
    return (
      <p className="error">
        Highlighting unavailable. {result.error} Review the entire file in your
        editor before saving.
      </p>
    )
  const { a, b, removed, added, formats, changes, rows, coarse } = result
  const pages = Math.ceil(rows.length / size)
  function jump(delta) {
    const next = (block + delta + changes.length) % changes.length
    setPage(Math.floor(changes[next] / size))
    setBlock(next)
  }
  return (
    <div className="editReview">
      <div className="reviewTools">
        <strong className="removed">−{removed} lines</strong>
        <strong className="added">+{added} lines</strong>
        {changes.length > 0 && (
          <>
            <div className="spacer" />
            <button
              aria-label="Previous change"
              disabled={
                changes.length === 1 &&
                page === Math.floor(changes[block] / size)
              }
              onClick={() => jump(-1)}
            >
              ↑
            </button>
            <span>
              Change {block + 1} of {changes.length}
            </span>
            <button
              aria-label="Next change"
              disabled={
                changes.length === 1 &&
                page === Math.floor(changes[block] / size)
              }
              onClick={() => jump(1)}
            >
              ↓
            </button>
          </>
        )}
      </div>
      {coarse && <p>Large edits are grouped around matching lines.</p>}
      {!changes.length && (
        <p>Only the line endings or UTF-8 byte order mark changed.</p>
      )}
      <div className="reviewLabels">
        <div>
          Last verified VM copy <small>{formats[0]}</small>
        </div>
        <div>
          Local save <small>{formats[1]}</small>
        </div>
      </div>
      <div className="diffView" ref={view}>
        {rows.slice(page * size, (page + 1) * size).map(([x, y, d], i) => {
          const parts =
            d && x !== null && y !== null ? changedSpan(a[x], b[y]) : null
          return (
            <div
              key={i}
              className={
                (d ? 'changed ' : '') +
                (i + page * size === changes[block] ? 'here' : '')
              }
            >
              {[x, y].map((line, k) => (
                <div key={k}>
                  <span>
                    {line !== null && (
                      <>
                        {d ? (k ? '+' : '−') : ''}
                        {line + 1}
                      </>
                    )}
                  </span>
                  <code>
                    {line === null ? (
                      ''
                    ) : parts ? (
                      <>
                        {parts[k][0]}
                        <mark>{parts[k][1]}</mark>
                        {parts[k][2]}
                      </>
                    ) : (
                      (k ? b : a)[line]
                    )}
                  </code>
                </div>
              ))}
            </div>
          )
        })}
      </div>
      {pages > 1 && (
        <div className="reviewTools">
          <button disabled={!page} onClick={() => setPage(page - 1)}>
            Previous page
          </button>{' '}
          {page + 1} / {pages}{' '}
          <button
            disabled={page + 1 >= pages}
            onClick={() => setPage(page + 1)}
          >
            Next page
          </button>
        </div>
      )}
    </div>
  )
}
