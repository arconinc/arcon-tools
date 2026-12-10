import { getEffectiveUser } from '@/lib/auth/get-effective-user'
import { redirect } from 'next/navigation'
import { getEvaluatedFlags } from '@/lib/flags'
import { getVendorAccess } from '@/lib/internal-vendors/access'
import AppShell from '@/components/layout/AppShell'
import { createAdminClient } from '@/lib/supabase/admin'
import { getDirectReportIds } from '@/lib/auth/manager-access'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const result = await getEffectiveUser()
  if (!result) redirect('/login')
  const flags = await getEvaluatedFlags()
  const vendorAccess = await getVendorAccess()
  const isManager = (await getDirectReportIds(createAdminClient(), result.effectiveUser.id)).length > 0

  return (
    <AppShell user={result.effectiveUser} isImpersonating={result.isImpersonating} impersonatedUserName={result.isImpersonating ? result.effectiveUser.display_name : undefined} evaluatedFlags={flags} hasInternalVendors={!!vendorAccess} isManager={isManager}>
      {children}
    </AppShell>
  )
}
