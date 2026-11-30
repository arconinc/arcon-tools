import { CopyButton } from '@/components/ui/CopyButton'
import { FieldInput } from '@/components/ui'
import { ACCOUNT_FIELDS, filledAccountFields } from '@/lib/customer/account-fields'

export function CustomerAccountFields({ customer, form, onChange, onToggle }: {
  customer: Record<string, unknown>
  /** The edit form while the record is being edited, otherwise null. */
  form: Record<string, unknown> | null
  onChange: (name: string, value: string) => void
  onToggle: (name: string, value: boolean) => void
}) {
  const fields = filledAccountFields(customer)
  if (!form && !fields.length) return null
  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-100">
        <h2 className="text-sm font-semibold text-slate-700">Account Details</h2>
      </div>
      {form ? (
        <div className="px-5 py-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          {ACCOUNT_FIELDS.map(({ key, label, type, options }) => {
            const value = (form[key] as string) ?? ''
            if (type === 'checkbox') {
              return (
                <label key={key} className="flex items-center gap-2 py-1.5 text-sm text-slate-700">
                  <input type="checkbox" checked={!!form[key]} onChange={(e) => onToggle(key, e.target.checked)} className="accent-purple-700" />
                  {label}
                </label>
              )
            }
            if (options) {
              return (
                <label key={key} className="block">
                  <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">{label}</span>
                  <select value={value} onChange={(e) => onChange(key, e.target.value)} className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white">
                    <option value="">None</option>
                    {options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
              )
            }
            return (
              <div key={key} className={type === 'textarea' ? 'md:col-span-4' : ''}>
                <FieldInput label={label} name={key} value={value} onChange={onChange} textarea={type === 'textarea'} />
              </div>
            )
          })}
        </div>
      ) : (
        <dl className="px-5 py-4 grid grid-cols-1 md:grid-cols-4 gap-x-6 gap-y-3">
          {fields.map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="text-xs text-slate-500">{f.label}</dt>
              <dd className="text-sm text-slate-800 whitespace-pre-wrap break-words">{f.value}{f.copy && <CopyButton value={f.value} />}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
