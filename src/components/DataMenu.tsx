import { useRef, useState } from 'react'
import { useStore } from '../state/useStore'
import { exportState, importState } from '../lib/storage'

/** Export, import and reset. Everything lives in this browser, so give a way out. */
export function DataMenu() {
  const { state, dispatch } = useStore()
  const fileRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)

  function download() {
    const blob = new Blob([exportState(state)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `macro-planner-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const next = importState(await file.text())
    if (!next) {
      setMessage('That file is not a planner export.')
      return
    }
    if (window.confirm('Replace everything currently in the planner with this file?')) {
      dispatch({ type: 'state/replace', state: next })
      setMessage('Imported.')
    }
  }

  return (
    <div className="inline">
      <button type="button" className="btn btn-sm btn-ghost" onClick={download}>
        Export
      </button>
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => fileRef.current?.click()}>
        Import
      </button>
      <button
        type="button"
        className="btn btn-sm btn-ghost btn-danger"
        onClick={() => {
          if (
            window.confirm(
              'Reset to the starter pantry? Every profile, plan and weigh-in in this browser will be lost.',
            )
          ) {
            dispatch({ type: 'state/reset' })
          }
        }}
      >
        Reset
      </button>
      <input ref={fileRef} type="file" accept="application/json" onChange={upload} className="sr-only" />
      {message && <span className="row-meta">{message}</span>}
    </div>
  )
}
