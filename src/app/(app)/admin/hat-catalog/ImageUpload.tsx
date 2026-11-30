'use client'

import { useState } from 'react'

type Result = { file: File; ok: boolean; text: string; colors?: { id: string; name: string }[] }

async function save(file: File, colorId?: string): Promise<Result> {
  const body = new FormData()
  body.set('file', file)
  if (colorId) body.set('color_id', colorId)
  try {
    const res = await fetch('/api/admin/hat-catalog/images', { method: 'POST', body })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) return { file, ok: false, text: data.error ?? `Upload failed (${res.status})` }
    if (!data.matched) return { file, ok: false, text: 'Pick the color for this image', colors: data.colors }
    return { file, ok: true, text: `Saved as ${data.color}` }
  } catch (e) {
    return { file, ok: false, text: (e as Error).message }
  }
}

export function ImageUpload() {
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState<Result[]>([])

  // One request per file, so a big batch never hits the request size limit.
  async function upload(files: File[]) {
    setBusy(true)
    setResults([])
    for (const file of files) {
      const result = await save(file)
      setResults((r) => [...r, result])
    }
    setBusy(false)
  }

  async function pick(index: number, colorId: string) {
    setBusy(true)
    const { colors } = results[index]
    const result = await save(results[index].file, colorId)
    setResults((r) => r.map((old, i) => (i === index ? { ...result, colors: result.ok ? undefined : colors } : old)))
    setBusy(false)
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
      <label className="block text-sm font-semibold text-slate-800">
        Hat images
        <span className="block text-xs font-normal text-slate-500">
          Richardson FINAL images with their original filenames. You can choose several at once.
        </span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={busy}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            if (files.length) upload(files)
          }}
          className="mt-2 block w-full text-sm font-normal file:mr-3 file:rounded-lg file:border-0 file:bg-purple-700 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white"
        />
      </label>
      {busy && <p className="text-xs text-slate-500">Uploading…</p>}
      <ul role="status" className="space-y-1">
        {results.map((r, i) => (
          <li key={i} className={`flex flex-wrap items-center gap-2 text-xs rounded-lg px-3 py-2 ${r.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>
            <span className="font-semibold">{r.file.name}</span>
            <span>{r.text}</span>
            {r.colors && (
              <select
                aria-label={`Color for ${r.file.name}`}
                defaultValue=""
                disabled={busy}
                onChange={(e) => pick(i, e.target.value)}
                className="border border-slate-200 rounded px-2 py-1 bg-white text-slate-800"
              >
                <option value="" disabled>Choose a color</option>
                {r.colors.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
