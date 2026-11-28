'use client'

import { useEffect, useState } from 'react'
import { recommendTaxForms, US_STATES } from '@/lib/forms-utils'
import type { CrmForm, CrmVendor } from '@/types'

type TaxVendor = Pick<CrmVendor, 'id' | 'name' | 'billing_address1' | 'billing_city' | 'billing_state' | 'billing_zip' | 'billing_country'>

export function SupplierTaxForms({ vendor }: { vendor: TaxVendor }) {
  const [taxForms, setTaxForms] = useState<CrmForm[]>([])
  const [taxState, setTaxState] = useState(vendor.billing_state ?? '')
  const [taxLogging, setTaxLogging] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/forms').then(r => r.json()).then(d => setTaxForms(d.forms ?? [])).catch(() => {})
  }, [])

  async function downloadFilledForm(form: CrmForm) {
    if (!vendor) return
    setTaxLogging(form.id)
    try {
      const { PDFDocument, PDFName, PDFString, PDFBool } = await import('pdf-lib')
      const pdfRes = await fetch(form.file_url)
      const pdfBytes = await pdfRes.arrayBuffer()
      const pdfDoc = await PDFDocument.load(pdfBytes)

      const addr = [vendor.billing_address1, vendor.billing_city, vendor.billing_state, vendor.billing_zip].filter(Boolean).join(', ')
      const fieldMap: Record<string, string> = {
        // SSTGB Form F0003
        'Item.NameofSeller': vendor.name ?? '',
        'Item.SellersAddress': vendor.billing_address1 ?? '',
        'Item.SellersCity': vendor.billing_city ?? '',
        'Item.SellersStateCountry': vendor.billing_state ?? '',
        'Item.SellerCountry': vendor.billing_country ?? '',
        'Item.SellersPostalCode': vendor.billing_zip ?? '',
        // Uniform Sales & Use Tax Resale Certificate — Multijurisdiction
        'Issued to Seller': vendor.name ?? '',
        'Address': addr,
      }

      // This PDF uses flat widget annotations as fields (no parent hierarchy).
      // pdf-lib's AcroForm API doesn't write /V to these — set it directly on each annotation.
      for (const page of pdfDoc.getPages()) {
        const annotRefs = page.node.get(PDFName.of('Annots'))
        if (!annotRefs) continue
        const annots = pdfDoc.context.lookup(annotRefs) as { asArray?: () => unknown[] }
        if (!annots?.asArray) continue
        for (const ref of annots.asArray()) {
          const annot = pdfDoc.context.lookup(ref as Parameters<typeof pdfDoc.context.lookup>[0]) as { get?: (k: unknown) => { decodeText?: () => string; value?: string } | undefined; set?: (k: unknown, v: unknown) => void } | null
          if (!annot?.get || !annot?.set) continue
          const t = annot.get(PDFName.of('T'))
          if (!t) continue
          const name = t.decodeText ? t.decodeText() : (t.value ?? '')
          if (name in fieldMap) {
            annot.set(PDFName.of('V'), PDFString.of(fieldMap[name]))
          }
        }
      }

      // Tell viewers to regenerate appearance streams from /V values
      const acroFormRef = pdfDoc.catalog.get(PDFName.of('AcroForm'))
      if (acroFormRef) {
        const af = pdfDoc.context.lookup(acroFormRef) as { set?: (k: unknown, v: unknown) => void } | null
        af?.set?.(PDFName.of('NeedAppearances'), PDFBool.True)
      }

      const filled = await pdfDoc.save()
      const blob = new Blob([filled.buffer as ArrayBuffer], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const safeName = (s: string) => s.replace(/[^a-z0-9]/gi, '-').toLowerCase().replace(/-+/g, '-').replace(/^-|-$/g, '')
      a.download = `${safeName(vendor.name)}-${safeName(form.name)}.pdf`
      a.click()
      URL.revokeObjectURL(url)

      await fetch(`/api/admin/forms/${form.id}/delivery-log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vendor_id: vendor.id, delivery_method: 'download' }),
      })
    } finally {
      setTaxLogging(null)
    }
  }

  return (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
                <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <h2 className="text-sm font-semibold text-slate-700">Tax Exempt Forms</h2>
              </div>
              <div className="p-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Supplier State</label>
                  <select
                    value={taxState}
                    onChange={e => setTaxState(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white"
                  >
                    <option value="">Select a state…</option>
                    {Object.entries(US_STATES).map(([abbr, name]) => (
                      <option key={abbr} value={abbr}>{name}</option>
                    ))}
                  </select>
                </div>
                {taxState && (() => {
                  const recommended = recommendTaxForms(taxState, taxForms)

                  if (recommended.length === 0) return (
                    <p className="text-xs text-slate-400 italic">No vendor forms found for {taxState}.</p>
                  )

                  return (
                    <div className="space-y-2">
                      {recommended.map((form, i) => (
                        <div key={form.id} className="rounded-lg border border-slate-200 p-2.5">
                          <div className="flex items-start gap-2">
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-slate-700 leading-snug">{form.name}</p>
                              {form.description && (
                                <p className="text-xs text-slate-400 mt-0.5">{form.description}</p>
                              )}
                              {i === 0 && recommended.length > 1 && (
                                <p className="text-xs text-purple-600 mt-0.5">Preferred</p>
                              )}
                              {i > 0 && (
                                <p className="text-xs text-slate-400 mt-0.5">Alternative</p>
                              )}
                            </div>
                          </div>
                          <button
                            onClick={() => downloadFilledForm(form)}
                            disabled={taxLogging === form.id}
                            className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-purple-700 hover:text-purple-900 disabled:opacity-50"
                          >
                            {taxLogging === form.id ? 'Preparing…' : '↓ Download'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )
                })()}
              </div>
            </div>
  )
}
