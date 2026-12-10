'use client'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

export function MonthDayPicker({ value, onChange, className }: { value: string; onChange: (v: string) => void; className?: string }) {
  const [mm, dd] = value ? value.split('-') : ['', '']
  const monthIdx = mm ? parseInt(mm, 10) - 1 : -1
  const maxDays = monthIdx >= 0 ? DAYS_IN_MONTH[monthIdx] : 31

  function emit(newMm: string, newDd: string) {
    if (!newMm && !newDd) { onChange(''); return }
    const d = parseInt(newDd, 10)
    const maxD = newMm ? DAYS_IN_MONTH[parseInt(newMm, 10) - 1] : 31
    const clampedDd = d > maxD ? String(maxD).padStart(2, '0') : newDd
    onChange(newMm && clampedDd ? `${newMm}-${clampedDd}` : '')
  }

  return (
    <div className={`flex gap-2 ${className ?? ''}`}>
      <select
        value={mm || ''}
        onChange={(e) => emit(e.target.value, dd || '')}
        className="flex-1 text-sm border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:border-purple-400 bg-white"
      >
        <option value="">Month</option>
        {MONTHS.map((m, i) => (
          <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>
        ))}
      </select>
      <select
        value={dd || ''}
        onChange={(e) => emit(mm || '', e.target.value)}
        className="w-20 text-sm border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:border-purple-400 bg-white"
      >
        <option value="">Day</option>
        {Array.from({ length: maxDays }, (_, i) => String(i + 1).padStart(2, '0')).map((d) => (
          <option key={d} value={d}>{parseInt(d, 10)}</option>
        ))}
      </select>
    </div>
  )
}
