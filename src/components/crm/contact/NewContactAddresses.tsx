'use client'

import { useState } from 'react'
import { ADDRESS_TYPE_LABELS } from '@/lib/crm/contact-address'

const SLOTS = ['mailing', 'other'] as const
const inputCls = 'w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white'

/** Optional address blocks (up to two) for the add-contact forms. */
export function NewContactAddresses({ values, onChange }: {
  values: Record<string, string>
  onChange: (key: string, value: string) => void
}) {
  const [count, setCount] = useState(0)

  function field(key: string, placeholder: string, className = '') {
    return (
      <input aria-label={placeholder} placeholder={placeholder} value={values[key] ?? ''}
        onChange={(e) => onChange(key, e.target.value)} className={`${inputCls} ${className}`} />
    )
  }

  return (
    <div className="space-y-3">
      {SLOTS.slice(0, count).map((slot, i) => (
        <fieldset key={slot} className="grid grid-cols-2 gap-2">
          <legend className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Address {i + 1}</legend>
          <select aria-label="Address type" value={values[`${slot}_address_type`] ?? ''}
            onChange={(e) => onChange(`${slot}_address_type`, e.target.value)} className={`${inputCls} col-span-2`}>
            <option value="">— Select type —</option>
            {Object.entries(ADDRESS_TYPE_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
          {field(`${slot}_address1`, 'Address 1', 'col-span-2')}
          {field(`${slot}_address2`, 'Address 2', 'col-span-2')}
          {field(`${slot}_city`, 'City')}
          {field(`${slot}_state`, 'State')}
          {field(`${slot}_zip`, 'ZIP')}
          {field(`${slot}_country`, 'Country')}
        </fieldset>
      ))}
      {count < SLOTS.length && (
        <button type="button" onClick={() => setCount(count + 1)} className="text-xs font-semibold text-purple-700 hover:text-purple-900">
          + Add address
        </button>
      )}
    </div>
  )
}
