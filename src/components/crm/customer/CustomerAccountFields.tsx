import { filledAccountFields } from '@/lib/customer/account-fields'

export function CustomerAccountFields({ customer }: { customer: Record<string, unknown> }) {
  const fields = filledAccountFields(customer)
  if (!fields.length) return null
  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-100">
        <h2 className="text-sm font-semibold text-slate-700">Account Details</h2>
      </div>
      <dl className="px-5 py-4 grid grid-cols-1 md:grid-cols-4 gap-x-6 gap-y-3">
        {fields.map((f) => (
          <div key={f.label} className="min-w-0">
            <dt className="text-xs text-slate-500">{f.label}</dt>
            <dd className="text-sm text-slate-800 whitespace-pre-wrap break-words">{f.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
