import React, { useMemo, useRef, useState, useLayoutEffect } from 'react'
import { ArrowUp, ArrowDown, ArrowLeftRight } from 'lucide-react'
import { Modal, IconButton } from './Controls'
import { compareLines } from './diff'
export function Compare({ tabs, active, close }) {
  const choices = tabs.flatMap((t) => [
    { path: t.path, text: t.text },
    ...(!t.fresh && t.saved !== t.text
      ? [{ path: t.path + ' (saved)', text: t.saved }]
      : []),
  ])
  const [left, setLeft] = useState(
    Math.max(
      0,
      choices.findIndex((t) => t.path === active),
    ),
  )
  const [right, setRight] = useState(left === 0 ? 1 : 0)
  const [page, setPage] = useState(0),
    [index, setIndex] = useState(0)
  const first = choices[left]?.text,
    second = choices[right]?.text
  const result = useMemo(() => {
    if (first === undefined || second === undefined) return null
    try {
      return compareLines(first, second)
    } catch (e) {
      return { error: e.message }
    }
  }, [first, second])
  const view = useRef()
  const size = 150
  const changes = result?.changes || []
  const count = Math.ceil((result?.rows?.length || 0) / size)
  function jump(i) {
    let next = (i + changes.length) % changes.length
    setIndex(next)
    setPage(Math.floor(changes[next] / size))
  }
  useLayoutEffect(() => {
    const el = view.current
    if (!el) return
    const target = el.querySelector('.here')
    el.scrollTop = target ? target.offsetTop - el.clientHeight / 3 : 0
  }, [index, page, result])
  function select(value, change) {
    change(+value)
    setIndex(0)
    setPage(0)
  }
  const chooser = (name, current, change) => (
    <select
      aria-label={name}
      value={current}
      onChange={(e) => select(e.target.value, change)}
    >
      {choices.map((t, i) => (
        <option key={i} value={i}>
          {t.path}
        </option>
      ))}
    </select>
  )
  return (
    <Modal title="Compare files" wide onClose={close}>
      <div className="comparison">
        {choices.length < 2 ? (
          <p>
            Open two text files in this session on the same drive, or edit an
            existing file to compare it with the saved version. End any linked
            local edit first.
          </p>
        ) : (
          <>
            <div className="compareNames">
              {chooser('Left file', left, setLeft)}
              <IconButton
                title="Swap files"
                onClick={() => {
                  select(right, setLeft)
                  setRight(left)
                }}
              >
                <ArrowLeftRight size={16} />
              </IconButton>
              {chooser('Right file', right, setRight)}
            </div>
            {result?.error ? (
              <p className="error">{result.error}</p>
            ) : (
              result && (
                <>
                  <div className="compareBar">
                    <strong>
                      {changes.length
                        ? changes.length +
                          ' changed ' +
                          (changes.length === 1 ? 'block' : 'blocks')
                        : 'Identical text'}
                    </strong>
                    <IconButton
                      disabled={!changes.length}
                      title="Previous change"
                      onClick={() => jump(index - 1)}
                    >
                      <ArrowUp size={15} />
                    </IconButton>
                    <IconButton
                      disabled={!changes.length}
                      title="Next change"
                      onClick={() => jump(index + 1)}
                    >
                      <ArrowDown size={15} />
                    </IconButton>
                    <div className="spacer" />
                    {count > 1 && (
                      <>
                        <button
                          disabled={!page}
                          onClick={() => setPage(page - 1)}
                        >
                          Previous
                        </button>{' '}
                        {page + 1} / {count}{' '}
                        <button
                          disabled={page + 1 >= count}
                          onClick={() => setPage(page + 1)}
                        >
                          Next
                        </button>
                      </>
                    )}
                  </div>
                  <div className="diffView" ref={view}>
                    {result.rows
                      .slice(page * size, (page + 1) * size)
                      .map(([x, y, d], k) => (
                        <div
                          className={
                            (d ? 'changed ' : '') +
                            (changes[index] === k + page * size ? 'here' : '')
                          }
                          key={k}
                        >
                          <div>
                            <span>{x === null ? '' : x + 1}</span>
                            <code>{x === null ? '' : result.a[x]}</code>
                          </div>
                          <div>
                            <span>{y === null ? '' : y + 1}</span>
                            <code>{y === null ? '' : result.b[y]}</code>
                          </div>
                        </div>
                      ))}
                  </div>
                  <p>
                    Read-only · includes your open drafts. Line endings and
                    UTF-8 markers are ignored.{' '}
                    {result.coarse
                      ? 'Large sections are grouped around unique matching lines.'
                      : ''}
                  </p>
                </>
              )
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
