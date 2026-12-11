import type { createAdminClient } from '@/lib/supabase/admin'

type Admin = ReturnType<typeof createAdminClient>

// Consumer mailbox domains never identify a customer.
const FREE_MAIL = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'aol.com', 'msn.com', 'me.com', 'proton.me', 'protonmail.com'])

export interface SenderMatch {
  contact: { id: string; name: string } | null
  customer: { id: string; name: string } | null
  matchedBy: 'contact' | 'domain' | null
}

/** Domain to store in a new customer's email_domains, or null for consumer mailboxes / bad input. */
export function customerDomainFor(email: string | null | undefined): string | null {
  const domain = (email ?? '').trim().toLowerCase().split('@')[1]
  return domain && !FREE_MAIL.has(domain) ? domain : null
}

/** True when `domain` is one of the entries in a comma/space separated email_domains string. */
export function domainListHas(list: string | null | undefined, domain: string): boolean {
  return (list ?? '').toLowerCase().split(/[\s,;]+/).map((d) => d.replace(/^@/, '')).includes(domain)
}

export async function findSenderMatch(admin: Admin, email: string): Promise<SenderMatch> {
  // 1. Exact contact email → contact + its customer
  const { data: contact } = await admin
    .from('crm_contacts')
    .select('id, first_name, last_name, customer_id, crm_customers(id, name, deleted_at)')
    .ilike('email', email)
    .is('deleted_at', null)
    .not('customer_id', 'is', null)
    .limit(1)
    .maybeSingle()

  if (contact) {
    const cust = (contact as any).crm_customers
    return {
      contact: { id: contact.id, name: [contact.first_name, contact.last_name].filter(Boolean).join(' ') },
      customer: cust && !cust.deleted_at ? { id: cust.id, name: cust.name } : null,
      matchedBy: 'contact',
    }
  }

  // 2. Domain → customer
  const domain = email.split('@')[1]
  if (!domain || FREE_MAIL.has(domain)) return { contact: null, customer: null, matchedBy: null }

  const { data: custs } = await admin
    .from('crm_customers')
    .select('id, name, email_domains')
    .is('deleted_at', null)
    .ilike('email_domains', `%${domain}%`)
    .limit(20)

  const hit = (custs ?? []).find((c: any) => domainListHas(c.email_domains, domain))
  return hit
    ? { contact: null, customer: { id: hit.id, name: hit.name }, matchedBy: 'domain' }
    : { contact: null, customer: null, matchedBy: null }
}
