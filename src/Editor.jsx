import React, { useLayoutEffect, useRef } from 'react'
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  highlightSpecialChars,
} from '@codemirror/view'
import { EditorState, Compartment } from '@codemirror/state'
import {
  indentWithTab,
  history,
  defaultKeymap,
  historyKeymap,
} from '@codemirror/commands'
import {
  searchKeymap,
  highlightSelectionMatches,
  search,
} from '@codemirror/search'
import {
  syntaxHighlighting,
  HighlightStyle,
  StreamLanguage,
  bracketMatching,
  indentOnInput,
  foldGutter,
  foldKeymap,
} from '@codemirror/language'
import { tags as t } from '@lezer/highlight'
import { javascript } from '@codemirror/lang-javascript'
import { json } from '@codemirror/lang-json'
import { yaml } from '@codemirror/lang-yaml'
import { python } from '@codemirror/lang-python'
import { markdown } from '@codemirror/lang-markdown'
import { shell } from '@codemirror/legacy-modes/mode/shell'
import { properties } from '@codemirror/legacy-modes/mode/properties'
import { nginx } from '@codemirror/legacy-modes/mode/nginx'
const langs = {
  js: ['JavaScript', javascript()],
  ts: ['TypeScript', javascript({ typescript: true })],
  jsx: ['JSX', javascript({ jsx: true })],
  json: ['JSON', json()],
  md: ['Markdown', markdown()],
  py: ['Python', python()],
  sh: ['Shell', StreamLanguage.define(shell)],
  env: ['Environment', StreamLanguage.define(properties)],
  conf: ['Configuration', StreamLanguage.define(nginx)],
  yaml: ['YAML', yaml()],
}
langs.yml = langs.yaml
langs.mjs = langs.js
export const syntax = (p) => langs[p.split('.').pop()] || ['Plain text', []]
const colors = HighlightStyle.define([
  {
    tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.moduleKeyword],
    color: '#c099ff',
  },
  { tag: [t.variableName, t.definition(t.variableName)], color: '#d6dbea' },
  { tag: t.string, color: '#a6db9b' },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName)],
    color: '#86b8ff',
  },
  {
    tag: [t.className, t.typeName, t.constant(t.variableName)],
    color: '#ffc887',
  },
  { tag: [t.bool, t.number, t.null], color: '#ffb886' },
  { tag: [t.propertyName, t.attributeName], color: '#83d6dc' },
  { tag: [t.operator, t.regexp], color: '#f197af' },
  { tag: t.comment, color: '#868fa3', fontStyle: 'italic' },
  { tag: t.heading, color: '#ad9aff', fontWeight: 'bold' },
])
const theme = EditorView.theme(
  {
    '&': { height: '100%', color: '#d8dce9', backgroundColor: 'transparent' },
    '&.cm-focused': { outline: 'none' },
    '.cm-content': { padding: '14px 0', caretColor: '#c0a9ff' },
    '.cm-line': { padding: '0 18px 0 14px' },
    '.cm-scroller': {
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 'var(--code-size)',
      lineHeight: '1.68',
      overflow: 'auto',
    },
    '.cm-gutters': {
      backgroundColor: 'transparent',
      border: 'none',
      paddingLeft: '12px',
      color: '#72798d',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 9px 0 10px',
      minWidth: '40px',
    },
    '.cm-foldGutter .cm-gutterElement': { width: '14px', fontSize: '12px' },
    '.cm-activeLine,.cm-activeLineGutter': { backgroundColor: '#ffffff08' },
    '.cm-activeLineGutter': { color: '#ebe9ff' },
    '.cm-cursor': { borderLeftColor: '#bea6ff' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': {
      backgroundColor: '#544679',
    },
    '.cm-panels': { backgroundColor: '#22252e', color: 'white' },
    '.cm-searchMatch': { backgroundColor: '#7a592b' },
    '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: '#6c5493' },
  },
  { dark: true },
)
const wrapSetting = new Compartment()
export function Editor({
  tab,
  editorRef,
  wrap,
  onText,
  onCursor,
  cache,
  callbacks,
}) {
  const host = useRef(null)

  callbacks.current = { onText, onCursor }
  useLayoutEffect(() => {
    let view
    const ext = wrap ? EditorView.lineWrapping : []
    function cursor(state) {
      const pos = state.selection.main.head,
        line = state.doc.lineAt(pos)
      callbacks.current.onCursor({
        line: line.number,
        col: pos - line.from + 1,
      })
    }
    const store = cache.current
    const prev = store.get(tab.path)
    const state =
      prev?.state ||
      EditorState.create({
        doc: tab.text,
        extensions: [
          lineNumbers(),
          foldGutter(),
          history(),
          highlightSpecialChars(),
          drawSelection(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          highlightSelectionMatches(),
          bracketMatching(),
          indentOnInput(),
          syntaxHighlighting(colors),
          syntax(tab.path)[1],
          theme,
          search({ top: true }),
          EditorState.tabSize.of(2),
          wrapSetting.of(ext),
          EditorView.contentAttributes.of({
            'aria-label': 'Text editor',
            spellcheck: 'false',
          }),
          keymap.of([
            indentWithTab,
            ...defaultKeymap,
            ...historyKeymap,
            ...searchKeymap,
            ...foldKeymap,
          ]),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) callbacks.current.onText(u.state.doc.toString())
            if (u.selectionSet || u.docChanged) cursor(u.state)
          }),
        ],
      })
    view = new EditorView({
      state,
      parent: host.current,
      scrollTo: prev?.scroll,
    })
    cursor(state)
    editorRef.current = view
    return () => {
      store.set(tab.path, { state: view.state, scroll: view.scrollSnapshot() })
      view.destroy()
      editorRef.current = null
    }
  }, [tab.path])
  useLayoutEffect(() => {
    editorRef.current?.dispatch({
      effects: wrapSetting.reconfigure(wrap ? EditorView.lineWrapping : []),
    })
  }, [wrap, tab.path])
  return <div ref={host} className="editor" />
}
