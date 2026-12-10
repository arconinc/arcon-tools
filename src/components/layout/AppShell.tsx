'use client'

import { useState, useEffect, useRef, createContext, useContext } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { avatarThumbnailUrl } from '@/lib/format'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Store, CalendarCountdownEvent } from '@/types'
import { setGAUser, trackPageView } from '@/lib/analytics'
import * as Sentry from '@sentry/nextjs'
import { NotificationBell } from './NotificationBell'
import UniversalSearch from './UniversalSearch'
import { Toaster } from '@/components/ui/Toast'

// ── Module-level fetch cache ──────────────────────────────────────────────────
// Survives React remounts within the same page session; cleared on full refresh.

const CACHE_TTL = 5 * 60 * 1000 // 5 minutes

type NavTeam = { id: string; key: string; name: string; color: string }

const _fetchCache: {
  stores?: { data: Store[]; at: number }
  countdown?: { data: CalendarCountdownEvent[]; at: number }
  teams?: { data: NavTeam[]; at: number }
} = {}

// ── Types ─────────────────────────────────────────────────────────────────────

interface AppShellProps {
  children: React.ReactNode
  user: { id: string; email: string; display_name: string; is_admin: boolean; avatar_url?: string | null; roles?: string[] }
  isImpersonating?: boolean
  impersonatedUserName?: string
  evaluatedFlags?: Record<string, boolean>
  hasInternalVendors?: boolean
  isManager?: boolean
}

type NavBadge = { text: string; variant: 'purple' | 'green' | 'muted' }

type NavItemDef = {
  href: string
  label: string
  icon: React.FC<{ className?: string }>
  badge?: NavBadge
  soon?: boolean
  adminMatch?: boolean    // use pathname.startsWith instead of ===
  requiredRole?: string   // if set, hidden unless user has this role (or is admin)
  adminOnly?: boolean     // if set, hidden unless user is admin
  managerAccess?: boolean // if set, also shown to users who have direct reports
  featureFlag?: string    // if set, hidden unless the named flag is enabled
  dividerBefore?: boolean // if set, render a separator above this item
  groupLabel?: string     // if set, render a sub-header above this item (nests items under one section)
}

type NavSection = {
  label: string
  items: NavItemDef[]
  href?: string  // if set, header is a link and items are not rendered
}

// ── Contexts ──────────────────────────────────────────────────────────────────

interface StoreContextValue {
  selectedStore: Store | null
  setSelectedStore: (s: Store | null) => void
}

export const StoreContext = createContext<StoreContextValue>({
  selectedStore: null,
  setSelectedStore: () => {},
})

export function useStore() {
  return useContext(StoreContext)
}

interface UserContextValue {
  user: {
    id: string;
    email: string;
    display_name: string;
    is_admin: boolean;
    avatar_url?: string | null;
    roles?: string[];
  } | null
}

export const UserContext = createContext<UserContextValue>({ user: null })

export function useAppUser() {
  return useContext(UserContext)
}

export const FeatureFlagsContext = createContext<Record<string, boolean>>({})

export function useFeatureFlags() {
  return useContext(FeatureFlagsContext)
}


// ── Nav structure ─────────────────────────────────────────────────────────────

// Team keys mapped to the existing department section they belong under.
// dream_team, the_arc, and art are handled separately (see below).
const TEAM_KEY_TO_SECTION: Record<string, string> = {
  sales: 'CRM',
  marketing: 'Marketing',
  hr: 'HR',
  ecommerce: 'eCommerce',
  warehouse: 'Warehouse',
  az_warehouse: 'Warehouse',
  it: 'Technology',
  accounting: 'Finance',
}

// Warehouse has two teams sharing one section — disambiguate their Tasks labels.
const TEAM_KEY_TO_TASKS_LABEL: Record<string, string> = {
  warehouse: 'MN Tasks',
  az_warehouse: 'AZ Tasks',
}

function buildNavSections(isAdmin: boolean, roles: string[], featureFlags: Record<string, boolean> = {}, teams: NavTeam[] = [], hasInternalVendors = false, isManager = false): NavSection[] {
  const filter = (items: NavItemDef[]) =>
    items.filter(item => {
      if (item.adminOnly && !isAdmin) return false
      if (item.featureFlag && !featureFlags[item.featureFlag]) return false
      if (item.managerAccess && isManager) return true
      return isAdmin || !item.requiredRole || roles.includes(item.requiredRole)
    })
  const artTeam = teams.find(t => t.key === 'art')
  const sections: NavSection[] = [
    {
      label: 'Home',
      href: '/dashboard',
      items: [],
    },
    {
      label: 'Company',
      items: [
        { href: '/news', label: 'News & Announcements', icon: MegaphoneIcon, adminMatch: true },
        { href: '/employees', label: 'Employee Directory', icon: UsersIcon, adminMatch: true },
        { href: '/birthdays', label: 'Birthdays', icon: CakeIcon },
        { href: '/documents', label: 'Documents', icon: DocumentIcon, adminMatch: true },
        { href: '/access-requests/new', label: 'Request Access', icon: LockIcon },
        { href: '/profile', label: 'My Profile', icon: UserAdminIcon },
      ],
    },
    {
      label: 'My Tasks',
      href: '/my-tasks',
      items: [],
    },
    {
      label: 'Aturian ERP',
      items: [
        { href: 'https://arcon.erp.network/', label: 'Login', icon: LoginIcon },
        { href: '/aturian/customers/new', label: 'Add Customer', icon: CrmCustomersIcon, dividerBefore: true },
        { href: '/aturian/customers/queue', label: 'Customer Queue', icon: ClipboardListIcon },
        { href: '/aturian/suppliers/new', label: 'Add Supplier', icon: BuildingIcon },
        { href: '/aturian/suppliers/queue', label: 'Supplier Queue', icon: ClipboardListIcon },
      ],
    },
    {
      // dream_team and the_arc have no department section of their own, so
      // they stay here. Every other active team's task board link now lives
      // under its matching department section (see TEAM_KEY_TO_SECTION).
      label: 'Teams',
      items: teams
        .filter(team => team.key === 'dream_team' || team.key === 'the_arc')
        .map((team): NavItemDef => ({
          href: `/teams/${team.key}`,
          label: team.name,
          icon: UsersIcon,
        })),
    },
    {
      label: 'Art',
      items: [
        { href: 'https://www.dropbox.com/home', label: 'Dropbox', icon: BuildingIcon },
        { href: '/documents/art', label: 'Documents', icon: DocumentIcon, adminMatch: true },
        ...(artTeam ? [{ href: `/teams/${artTeam.key}`, label: 'Tasks', icon: TaskCheckIcon } as NavItemDef] : []),
      ],
    },
    {
      label: 'CRM',
      items: [
        { href: '/sales', label: 'Dashboard', icon: CrmDashIcon },
        { href: '/sales/opportunities', label: 'Opportunities', icon: CrmOppsIcon },
        { href: '/sales/customers', label: 'Customers', icon: CrmCustomersIcon },
        { href: '/sales/suppliers', label: 'Suppliers', icon: BuildingIcon },
        { href: '/sales/contacts', label: 'Contacts', icon: CrmContactsIcon },
        { href: '/documents/sales', label: 'Documents', icon: DocumentIcon, adminMatch: true },
      ],
    },
    {
      label: 'Marketing',
      items: [
        { href: '/marketing', label: 'Dashboard', icon: CrmDashIcon, adminMatch: true },
        { href: '/marketing/calendar', label: 'Calendar', icon: CalendarIcon, adminMatch: true },
        { href: '/marketing/specs', label: 'Spec Samples', icon: SpecSampleIcon, adminMatch: true },
        { href: '/marketing/mockups', label: 'Hat Concepts', icon: SpecSampleIcon, adminMatch: true },
        { href: '/admin/specs/ideas', label: 'Spec Ideas', icon: SpecSampleIcon, adminOnly: true, adminMatch: true },
        { href: '/marketing/vendor-relations', label: 'Vendor Relations', icon: BuildingIcon, adminMatch: true },
        { href: '/marketing/self-promo', label: 'Self-promo', icon: MegaphoneIcon, adminMatch: true },
        { href: '/documents/marketing', label: 'Documents', icon: DocumentIcon, adminMatch: true },
      ],
    },
    {
      label: 'eCommerce',
      items: [
        { href: '/stores', label: 'Stores', icon: StoreIcon, adminMatch: true },
        { href: '/documents/ecommerce', label: 'Documents', icon: DocumentIcon, adminMatch: true },
      ],
    },
    {
      label: 'HR',
      items: [
        { href: '/hr/pto', label: 'PTO Requests', icon: CalendarIcon, adminMatch: true },
        { href: '/hr/pto/requests', label: 'Review PTO', icon: TaskCheckIcon, adminMatch: true, requiredRole: 'access:hr_access', managerAccess: true },
        { href: '/hr/links', label: 'Employee Links', icon: LinkIcon, adminMatch: true },
        { href: '/documents/hr', label: 'Documents', icon: DocumentIcon, adminMatch: true },
      ],
    },
    {
      label: 'Finance',
      items: [
        { href: '/expense-reports', label: 'Expense Reports', icon: ClipboardListIcon, adminMatch: true, featureFlag: 'expense-reports' },
        { href: '/admin/expense-reports', label: 'Expense Report Approvals', icon: ClipboardListIcon, adminMatch: true, adminOnly: true, featureFlag: 'expense-reports' },
        ...(hasInternalVendors ? [{ href: '/accounting/internal-vendors', label: 'Internal Vendors', icon: LockIcon, adminMatch: true } as NavItemDef] : []),
        { href: '/documents/accounting', label: 'Documents', icon: DocumentIcon, adminMatch: true },
      ],
    },
    {
      label: 'Warehouse',
      items: [
        { href: '/documents/warehouse', label: 'Documents', icon: DocumentIcon, adminMatch: true },
      ],
    },
    {
      label: 'Technology',
      items: [
        { href: '/documents/technology', label: 'Documents', icon: DocumentIcon, adminMatch: true },
      ],
    },
  ]

  // Wire each remaining team's task board link into its department section.
  for (const team of teams) {
    if (team.key === 'dream_team' || team.key === 'the_arc' || team.key === 'art') continue
    const sectionLabel = TEAM_KEY_TO_SECTION[team.key]
    const section = sections.find(s => s.label === sectionLabel)
    if (!section) continue
    section.items.push({
      href: `/teams/${team.key}`,
      label: TEAM_KEY_TO_TASKS_LABEL[team.key] ?? 'Tasks',
      icon: TaskCheckIcon,
    })
  }

  if (isAdmin) {
    sections.push({
      label: 'Admin',
      items: [
        { href: '/admin/banner', label: 'Banner', icon: BannerIcon, adminMatch: true, groupLabel: 'Content' },
        { href: '/admin/banner-strip', label: 'Banner Strip', icon: TickerIcon, adminMatch: true },
        { href: '/admin/news', label: 'News', icon: MegaphoneIcon, adminMatch: true },
        { href: '/admin/forms', label: 'Forms', icon: DocumentIcon, adminMatch: true },

        { href: '/admin/marketing-goals', label: 'Sales Goals', icon: GoalIcon, adminMatch: true, groupLabel: 'Sales & Marketing' },
        { href: '/admin/marketing-tags', label: 'Marketing Tags', icon: TagIcon, adminMatch: true },
        { href: '/admin/marketing-import', label: 'Marketing Import', icon: UploadIcon, adminMatch: true },
        { href: '/admin/hat-catalog', label: 'Hat Catalog', icon: StoreIcon, adminMatch: true },

        { href: '/admin/users', label: 'Manage Users', icon: UserAdminIcon, adminMatch: true, groupLabel: 'People & Access' },
        { href: '/admin/groups', label: 'Access Control', icon: UsersIcon, adminMatch: true },
        { href: '/admin/teams', label: 'Teams', icon: UsersIcon, adminMatch: true },
        { href: '/admin/access-requests', label: 'Access Requests', icon: LockIcon, adminMatch: true },
        { href: '/admin/hr-links', label: 'Employee Links', icon: LinkIcon, adminMatch: true },

        { href: '/admin/stores', label: 'Stores', icon: StoreIcon, adminMatch: true, groupLabel: 'System' },
        { href: '/releases', label: 'Release Notes', icon: ReleaseIcon, adminMatch: true },
        { href: '/admin/audit-log', label: 'Audit Log', icon: LogIcon, adminMatch: true },
      ],
    })
  }

  // Filter each section's items by role, then drop sections that become empty (keep link-sections)
  return sections
    .map(s => ({ ...s, items: filter(s.items) }))
    .filter(s => s.href || s.items.length > 0)
}

// ── AppShell ──────────────────────────────────────────────────────────────────

export default function AppShell({ children, user, isImpersonating, impersonatedUserName, evaluatedFlags = {}, hasInternalVendors = false, isManager = false }: AppShellProps) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  const [selectedStore, setSelectedStore] = useState<Store | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [tooltip, setTooltip] = useState<{ label: string; y: number } | null>(null)
  const [countdownEvents, setCountdownEvents] = useState<CalendarCountdownEvent[]>([])
  const [countdownIdx, setCountdownIdx] = useState(0)
  const [countdownDisplay, setCountdownDisplay] = useState('')
  const [countdownFading, setCountdownFading] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set())

  useEffect(() => {
    try {
      const saved = localStorage.getItem('nav-expanded-sections')
      if (saved) setExpandedSections(new Set(JSON.parse(saved)))
    } catch {}
  }, [])
  const countdownEventsRef = useRef<CalendarCountdownEvent[]>([])
  const countdownIdxRef = useRef(0)
  const profileRef = useRef<HTMLDivElement | null>(null)

  function toggleSection(label: string) {
    setExpandedSections(prev => {
      const next = new Set(prev)
      next.has(label) ? next.delete(label) : next.add(label)
      try { localStorage.setItem('nav-expanded-sections', JSON.stringify([...next])) } catch {}
      return next
    })
  }

  useEffect(() => {
    if (!profileOpen) return
    function handleClickOutside(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [profileOpen])

  const [navTeams, setNavTeams] = useState<NavTeam[]>([])

  useEffect(() => {
    const cached = _fetchCache.teams
    if (cached && Date.now() - cached.at < CACHE_TTL) {
      setNavTeams(cached.data)
      return
    }
    fetch('/api/teams')
      .then(async (r) => {
        if (!r.ok) return
        const data = await r.json()
        if (Array.isArray(data)) {
          _fetchCache.teams = { data, at: Date.now() }
          setNavTeams(data)
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const cached = _fetchCache.stores
    if (cached && Date.now() - cached.at < CACHE_TTL) {
      const savedId = sessionStorage.getItem('selectedStoreId')
      if (savedId) {
        const found = cached.data.find((s: Store) => s.id === savedId)
        if (found) setSelectedStore(found)
      }
      return
    }
    fetch('/api/stores')
      .then(async (r) => {
        if (!r.ok) return
        const data = await r.json()
        if (Array.isArray(data)) {
          _fetchCache.stores = { data, at: Date.now() }
          const savedId = sessionStorage.getItem('selectedStoreId')
          if (savedId) {
            const found = data.find((s: Store) => s.id === savedId)
            if (found) setSelectedStore(found)
          }
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const cached = _fetchCache.countdown
    if (cached && Date.now() - cached.at < CACHE_TTL) {
      if (cached.data.length) {
        setCountdownEvents(cached.data)
        countdownEventsRef.current = cached.data
      }
      return
    }
    fetch('/api/countdown')
      .then(r => r.ok ? r.json() : null)
      .then((data: { events: CalendarCountdownEvent[] } | null) => {
        if (data?.events?.length) {
          _fetchCache.countdown = { data: data.events, at: Date.now() }
          setCountdownEvents(data.events)
          countdownEventsRef.current = data.events
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const tick = () => {
      const events = countdownEventsRef.current
      const event = events[countdownIdxRef.current]
      if (!event) return
      const diff = new Date(event.start).getTime() - Date.now()
      if (diff <= 0) { setCountdownDisplay('Now!'); return }
      const totalDays = Math.floor(diff / 86400000)
      const mo = Math.floor(totalDays / 30)
      const d = totalDays % 30
      const h = Math.floor((diff % 86400000) / 3600000)
      const m = Math.floor((diff % 3600000) / 60000)
      const s = Math.floor((diff % 60000) / 1000)
      setCountdownDisplay(mo > 0 ? `${mo}mo ${d}d ${h}h ${m}m ${s}s` : totalDays > 0 ? `${totalDays}d ${h}h ${m}m ${s}s` : `${h}h ${m}m ${s}s`)
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    countdownEventsRef.current = countdownEvents
  }, [countdownEvents])

  useEffect(() => {
    if (countdownEvents.length <= 1) return
    const id = setInterval(() => {
      setCountdownFading(true)
      setTimeout(() => {
        setCountdownIdx(i => {
          const next = (i + 1) % countdownEventsRef.current.length
          countdownIdxRef.current = next
          return next
        })
        setCountdownFading(false)
      }, 300)
    }, 5000)
    return () => clearInterval(id)
  }, [countdownEvents.length])


  // ── Analytics ──────────────────────────────────────────────────────────────
  useEffect(() => {
    setGAUser(user.email)
    Sentry.setUser({ id: user.id, email: user.email })
  }, [user.id, user.email])

  useEffect(() => {
    trackPageView(window.location.href, user.email)
  }, [pathname, user.email])


  function handleHamburger() {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setSidebarCollapsed(c => !c)
      setTooltip(null)
    } else {
      setSidebarOpen(o => !o)
    }
  }

  async function handleSignOut() {
    Sentry.setUser(null)
    await supabase.auth.signOut()
    sessionStorage.clear()
    router.push('/login')
  }

  const initials = user.display_name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)

  const navSections = buildNavSections(user.is_admin, user.roles ?? [], evaluatedFlags, navTeams, hasInternalVendors, isManager)
  const sidebarWidth = sidebarCollapsed ? 52 : 228

  return (
    <UserContext.Provider value={{ user }}>
      <FeatureFlagsContext.Provider value={evaluatedFlags}>
      <StoreContext.Provider value={{ selectedStore, setSelectedStore }}>
        <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: '#f5f5f5' }}>

          {/* Mobile overlay */}
          {sidebarOpen && (
            <div
              className="fixed inset-0 z-20 lg:hidden"
              style={{ background: 'rgba(0,0,0,0.4)' }}
              onClick={() => setSidebarOpen(false)}
            />
          )}

          {/* ── Sidebar ──────────────────────────────────────────────── */}
          <aside
            className={`fixed lg:static inset-y-0 left-0 z-30 flex flex-col transform transition-transform duration-200 ${
              sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
            }`}
            style={{
              width: sidebarWidth,
              minWidth: sidebarWidth,
              background: '#111111',
              height: '100vh',
              overflowY: 'auto',
              overflowX: 'hidden',
              transition: 'width 0.2s ease, min-width 0.2s ease',
            }}
          >
            {/* Logo */}
            <div style={{ padding: '18px 0 16px', borderBottom: '1px solid #222', flexShrink: 0, overflow: 'hidden' }}>
              {sidebarCollapsed ? (
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 36 }}>
                  <span style={{ color: '#6b1e98', fontSize: 22, fontWeight: 900, lineHeight: 1 }}>.</span>
                </div>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                  <Link href="/dashboard" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', background: 'transparent', border: '2px solid #fff', padding: '5px 15px', borderRadius: 2 }}>
                    <span style={{ color: '#fff', fontSize: 15, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                      The Arc
                    </span>
                    <span style={{ color: '#6b1e98', fontSize: 18, fontWeight: 900, lineHeight: 1, marginLeft: 1 }}>.</span>
                  </Link>
                </div>
              )}
            </div>

            {/* Nav */}
            <nav style={{ flex: 1, paddingBottom: 16 }}>
              {navSections.map((section, si) => {
                const isSectionCollapsed = !sidebarCollapsed && !expandedSections.has(section.label)
                const isLinkSection = !!section.href
                const isHomeActive = isLinkSection && pathname === section.href
                return (
                  <div key={si}>
                    {si > 0 && <div style={{ height: 1, background: '#2a2a2a', margin: '6px 0' }} />}
                    <div style={{ paddingTop: sidebarCollapsed ? 4 : 10, paddingBottom: 2 }}>
                      {!sidebarCollapsed && (
                        isLinkSection ? (
                          <Link
                            href={section.href!}
                            onClick={() => setSidebarOpen(false)}
                            style={{
                              width: '100%', display: 'flex', alignItems: 'center',
                              padding: '0 16px 6px', textDecoration: 'none',
                            }}
                          >
                            <span style={{ color: '#c084fc', fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                              {section.label}
                            </span>
                          </Link>
                        ) : (
                          <button
                            onClick={() => toggleSection(section.label)}
                            style={{
                              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                              padding: '0 16px 6px', background: 'none', border: 'none', cursor: 'pointer',
                            }}
                          >
                            <span style={{ color: '#c084fc', fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                              {section.label}
                            </span>
                            <svg
                              width="10" height="10" fill="none" stroke="#555" viewBox="0 0 24 24"
                              style={{ transition: 'transform 0.2s', transform: isSectionCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)', flexShrink: 0 }}
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                            </svg>
                          </button>
                        )
                      )}
                      {!isLinkSection && !isSectionCollapsed && (() => {
                        // Among adminMatch items, only the longest matching prefix wins.
                        const bestAdminMatchHref = section.items
                          .filter(i => i.adminMatch && i.href !== '#' && pathname.startsWith(i.href))
                          .sort((a, b) => b.href.length - a.href.length)[0]?.href ?? null
                        return section.items.map((item, ii) => {
                        const active = item.href !== '#' && (
                          item.adminMatch
                            ? item.href === bestAdminMatchHref
                            : pathname === item.href
                        )
                        return (
                          <div key={item.href + item.label}>
                            {item.dividerBefore && (
                              <div style={{ height: 1, background: '#2a2a2a', margin: sidebarCollapsed ? '4px 8px' : '4px 12px' }} />
                            )}
                            {item.groupLabel && (
                              sidebarCollapsed ? (
                                ii > 0 && <div style={{ height: 1, background: '#2a2a2a', margin: '4px 8px' }} />
                              ) : (
                                <div style={{
                                  padding: ii > 0 ? '10px 16px 4px' : '0 16px 4px',
                                  color: '#666', fontSize: 10, fontWeight: 700,
                                  letterSpacing: '0.08em', textTransform: 'uppercase',
                                }}>
                                  {item.groupLabel}
                                </div>
                              )
                            )}
                            <SidebarNavItem
                              item={item}
                              active={active}
                              onClick={() => setSidebarOpen(false)}
                              collapsed={sidebarCollapsed}
                              onHover={sidebarCollapsed ? (y) => setTooltip({ label: item.label, y }) : undefined}
                              onHoverEnd={sidebarCollapsed ? () => setTooltip(null) : undefined}
                            />
                          </div>
                        )
                      })
                        })()}
                    </div>
                  </div>
                )
              })}
            </nav>

            {/* User footer */}
            <div style={{
              padding: sidebarCollapsed ? '12px 0' : '12px 16px',
              borderTop: '1px solid #222',
              display: 'flex',
              alignItems: 'center',
              justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
              gap: 10,
              flexShrink: 0,
            }}>
              {user.avatar_url ? (
                <Image src={avatarThumbnailUrl(user.avatar_url, 60) ?? user.avatar_url} alt={user.display_name} width={30} height={30} referrerPolicy="no-referrer" style={{ borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
              ) : (
                <div style={{ width: 30, height: 30, background: '#6b1e98', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                  {initials}
                </div>
              )}
              {!sidebarCollapsed && (
                <>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ color: '#ddd', fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {user.display_name}
                    </div>
                    <div style={{ color: '#555', fontSize: 10 }}>
                      {user.is_admin ? 'Admin' : 'Team Member'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
                    <Link href="/settings" style={{ color: '#555', fontSize: 10, textDecoration: 'none' }}>
                      Settings
                    </Link>
                    <button
                      onClick={handleSignOut}
                      style={{ color: '#555', fontSize: 10, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                    >
                      Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          </aside>

          {/* ── Main ─────────────────────────────────────────────────── */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>

            {/* Purple stripe */}
            <div style={{ height: 3, background: 'linear-gradient(90deg, #6b1e98, #9333ea)', flexShrink: 0 }} />

            {/* Impersonation banner */}
            {isImpersonating && impersonatedUserName && (
              <div style={{ background: '#7c2d12', borderBottom: '2px solid #ea580c', padding: '7px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, gap: 12 }}>
                <span style={{ color: '#fef3c7', fontSize: 13, fontWeight: 500 }}>
                  Viewing as <strong style={{ color: '#fff' }}>{impersonatedUserName}</strong> — impersonation mode active
                </span>
                <form action="/api/admin/stop-impersonation" method="POST">
                  <button type="submit" style={{ background: '#ea580c', color: '#fff', border: 'none', borderRadius: 6, padding: '4px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                    Stop Impersonating
                  </button>
                </form>
              </div>
            )}

            {/* Topbar */}
            <header className="app-topbar" style={{ background: '#fff', borderBottom: '1px solid #e5e7eb', padding: '0 24px', height: 52, display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
              {/* Hamburger — always visible */}
              <button
                onClick={handleHamburger}
                style={{ width: 34, height: 34, borderRadius: 6, background: '#f5f5f5', border: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#777', flexShrink: 0 }}
              >
                <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>

              {/* Countdown pill */}
              {countdownEvents.length > 0 && countdownDisplay && (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  background: '#6b1e98',
                  color: '#fff',
                  borderRadius: 7,
                  padding: '5px 11px',
                  width: 350,
                  boxSizing: 'border-box',
                  fontSize: 12,
                  fontWeight: 600,
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                }}>
                  <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ opacity: 0.75, flexShrink: 0 }}>
                    <circle cx="12" cy="12" r="10" strokeWidth={2} />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6l4 2" />
                  </svg>
                  <span style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    minWidth: 0,
                    opacity: countdownFading ? 0 : 1,
                    transition: 'opacity 0.3s ease',
                  }}>
                    <span style={{ opacity: 0.8, fontSize: 10, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.05em', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {countdownEvents[countdownIdx]?.title}
                    </span>
                    <span style={{ fontVariantNumeric: 'tabular-nums', fontSize: 13, flexShrink: 0 }}>{countdownDisplay}</span>
                  </span>
                </div>
              )}

              {/* Universal site search */}
              <UniversalSearch />

              {/* Right side */}
              <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
                {/* Help */}
                <Link
                  href="/help"
                  title="Help"
                  aria-label="Help"
                  style={{ width: 34, height: 34, borderRadius: 6, background: '#f5f5f5', border: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#777', textDecoration: 'none', flexShrink: 0 }}
                  onMouseEnter={e => { e.currentTarget.style.background = '#faf5ff'; e.currentTarget.style.color = '#6b1e98'; e.currentTarget.style.borderColor = '#e9d5ff' }}
                  onMouseLeave={e => { e.currentTarget.style.background = '#f5f5f5'; e.currentTarget.style.color = '#777'; e.currentTarget.style.borderColor = '#e5e7eb' }}
                >
                  <HelpIcon className="w-4 h-4" />
                </Link>

                {/* Aturian */}
                <a
                  href="https://arcon.erp.network/"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Aturian"
                  aria-label="Aturian"
                  style={{ width: 34, height: 34, borderRadius: 6, background: '#f5f5f5', border: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', textDecoration: 'none', flexShrink: 0 }}
                  onMouseEnter={e => { e.currentTarget.style.background = '#faf5ff'; e.currentTarget.style.borderColor = '#e9d5ff' }}
                  onMouseLeave={e => { e.currentTarget.style.background = '#f5f5f5'; e.currentTarget.style.borderColor = '#e5e7eb' }}
                >
                  <Image src="/aturian_btn.png" alt="Aturian" width={18} height={18} style={{ objectFit: 'contain' }} />
                </a>

                {/* Gmail */}
                <a
                  href="https://mail.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Gmail"
                  style={{ width: 34, height: 34, borderRadius: 6, background: '#f5f5f5', border: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#777', textDecoration: 'none', flexShrink: 0 }}
                  onMouseEnter={e => { e.currentTarget.style.background = '#fef2f2'; e.currentTarget.style.color = '#dc2626' }}
                  onMouseLeave={e => { e.currentTarget.style.background = '#f5f5f5'; e.currentTarget.style.color = '#777' }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M20 4H4C2.9 4 2 4.9 2 6v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/>
                  </svg>
                </a>

                {/* Notifications */}
                <NotificationBell />

                {/* Avatar + profile dropdown */}
                <div ref={profileRef} style={{ position: 'relative' }}>
                  <button
                    onClick={() => setProfileOpen(o => !o)}
                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                    title={user.display_name}
                  >
                    {user.avatar_url ? (
                      <Image src={avatarThumbnailUrl(user.avatar_url, 64) ?? user.avatar_url} alt={user.display_name} width={32} height={32} referrerPolicy="no-referrer" style={{ borderRadius: '50%', objectFit: 'cover' }} />
                    ) : (
                      <div style={{ width: 32, height: 32, background: '#6b1e98', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 12, fontWeight: 700 }}>
                        {initials}
                      </div>
                    )}
                  </button>
                  {profileOpen && (
                    <div style={{
                      position: 'absolute', top: 40, right: 0, zIndex: 100,
                      background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8,
                      boxShadow: '0 4px 16px rgba(0,0,0,0.10)',
                      minWidth: 180, overflow: 'hidden',
                    }}>
                      <div style={{ padding: '10px 14px 8px', borderBottom: '1px solid #f0f0f0' }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#111', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.display_name}</div>
                        <div style={{ fontSize: 11, color: '#888', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.email}</div>
                      </div>
                      <Link
                        href="/profile"
                        onClick={() => setProfileOpen(false)}
                        style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 14px', fontSize: 13, color: '#333', textDecoration: 'none' }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#f5f5f5' }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
                      >
                        <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                        My Profile
                      </Link>
                      <button
                        onClick={() => { setProfileOpen(false); handleSignOut() }}
                        style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '9px 14px', fontSize: 13, color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', borderTop: '1px solid #f0f0f0' }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#fef2f2' }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
                      >
                        <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                        Sign out
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </header>

            {/* Page content */}
            <main style={{ flex: 1, overflowY: 'auto' }}>
              {children}
            </main>
          </div>

          {/* Tooltip for collapsed sidebar */}
          {sidebarCollapsed && tooltip && (
            <div
              style={{
                position: 'fixed',
                left: 60,
                top: tooltip.y,
                transform: 'translateY(-50%)',
                background: '#1e1e1e',
                color: '#e0e0e0',
                fontSize: 12,
                fontWeight: 500,
                padding: '5px 10px',
                borderRadius: 5,
                pointerEvents: 'none',
                whiteSpace: 'nowrap',
                zIndex: 200,
                border: '1px solid #333',
                boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
              }}
            >
              {tooltip.label}
            </div>
          )}

        </div>
      </StoreContext.Provider>
      </FeatureFlagsContext.Provider>
      <Toaster />
    </UserContext.Provider>
  )
}

// ── SidebarNavItem ────────────────────────────────────────────────────────────

function SidebarNavItem({
  item,
  active,
  onClick,
  collapsed,
  onHover,
  onHoverEnd,
}: {
  item: NavItemDef
  active: boolean
  onClick: () => void
  collapsed?: boolean
  onHover?: (y: number) => void
  onHoverEnd?: () => void
}) {
  const Icon = item.icon
  const isExternal = item.href.startsWith('http://') || item.href.startsWith('https://')

  if (collapsed) {
    const collapsedStyle: React.CSSProperties = {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: 36,
      height: 32,
      color: active ? '#fff' : '#888',
      borderRadius: 4,
      margin: '1px auto',
      textDecoration: 'none',
      background: active ? '#6b1e98' : 'transparent',
      cursor: item.soon ? 'default' : 'pointer',
      transition: 'background 0.1s, color 0.1s',
    }

    const handleMouseEnter = (e: React.MouseEvent<HTMLElement>) => {
      if (!active) {
        e.currentTarget.style.background = '#1e1e1e'
        e.currentTarget.style.color = '#ddd'
      }
      if (onHover) {
        const rect = e.currentTarget.getBoundingClientRect()
        onHover(rect.top + rect.height / 2)
      }
    }

    const handleMouseLeave = (e: React.MouseEvent<HTMLElement>) => {
      if (!active) {
        e.currentTarget.style.background = 'transparent'
        e.currentTarget.style.color = '#888'
      }
      if (onHoverEnd) onHoverEnd()
    }

    if (item.soon || item.href === '#') {
      return (
        <div style={collapsedStyle} onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
          <Icon className="w-[15px] h-[15px] flex-shrink-0" />
        </div>
      )
    }

    if (isExternal) {
      return (
        <a href={item.href} target="_blank" rel="noopener noreferrer" style={collapsedStyle} onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
          <Icon className="w-[15px] h-[15px] flex-shrink-0" />
        </a>
      )
    }

    return (
      <Link href={item.href} onClick={onClick} style={collapsedStyle} onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
        <Icon className="w-[15px] h-[15px] flex-shrink-0" />
      </Link>
    )
  }

  // ── Expanded mode ──────────────────────────────────────────────────────────

  const baseStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 9,
    padding: '7px 14px',
    color: active ? '#fff' : '#a5a5a5',
    fontSize: 13,
    borderRadius: 4,
    margin: '1px 8px',
    textDecoration: 'none',
    background: active ? '#6b1e98' : 'transparent',
    cursor: item.soon ? 'default' : 'pointer',
    transition: 'background 0.1s, color 0.1s',
  }

  const content = (
    <>
      <Icon className="w-[15px] h-[15px] flex-shrink-0" />
      <span style={{ flex: 1 }}>{item.label}</span>
      {item.badge && (
        <span style={{
          background: item.badge.variant === 'green' ? '#15803d' : item.badge.variant === 'muted' ? '#333' : '#6b1e98',
          color: item.badge.variant === 'muted' ? '#888' : '#fff',
          fontSize: item.badge.variant === 'muted' ? 9 : 10,
          fontWeight: 700,
          padding: '1px 6px',
          borderRadius: 10,
        }}>
          {item.badge.text}
        </span>
      )}
      {item.soon && (
        <span style={{ background: '#333', color: '#888', fontSize: 9, fontWeight: 700, padding: '1px 6px', borderRadius: 10 }}>
          Soon
        </span>
      )}
    </>
  )

  if (item.soon || item.href === '#') {
    return <div style={baseStyle}>{content}</div>
  }

  if (isExternal) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        style={baseStyle}
        onMouseEnter={(e) => { if (!active) { e.currentTarget.style.background = '#1e1e1e'; e.currentTarget.style.color = '#ddd' } }}
        onMouseLeave={(e) => { if (!active) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#888' } }}
      >
        {content}
      </a>
    )
  }

  return (
    <Link
      href={item.href}
      onClick={onClick}
      style={baseStyle}
      onMouseEnter={(e) => { if (!active) { e.currentTarget.style.background = '#1e1e1e'; e.currentTarget.style.color = '#ddd' } }}
      onMouseLeave={(e) => { if (!active) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#888' } }}
    >
      {content}
    </Link>
  )
}

// ── Icons ─────────────────────────────────────────────────────────────────────

function HomeIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l9-9 9 9M4 10v10h6v-6h4v6h6V10" /></svg>
}

function SearchIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8" strokeWidth={2} /><path strokeLinecap="round" strokeWidth={2} d="M21 21l-4.35-4.35" /></svg>
}

function HelpIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" strokeWidth={2} /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 9a2.25 2.25 0 114.22 1.08c-.72.47-1.22.91-1.22 1.92" /><path strokeLinecap="round" strokeWidth={2.5} d="M12 16h.01" /></svg>
}

function ClipboardListIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
}

function ChartBarIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
}

function TaskCheckIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
}

function BoardIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1" strokeWidth={2} /><rect x="14" y="3" width="7" height="7" rx="1" strokeWidth={2} /><rect x="3" y="14" width="7" height="7" rx="1" strokeWidth={2} /><rect x="14" y="14" width="7" height="7" rx="1" strokeWidth={2} /></svg>
}

function ArchiveIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8" /></svg>
}

function MegaphoneIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" /></svg>
}

function CakeIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 15.546c-.523 0-1.046.151-1.5.454a2.704 2.704 0 01-3 0 2.704 2.704 0 00-3 0 2.704 2.704 0 01-3 0 2.704 2.704 0 00-3 0 2.704 2.704 0 01-3 0 2.701 2.701 0 00-1.5-.454M9 6l3-3 3 3M9 6h6M9 6a3 3 0 01-3 3m12-3a3 3 0 01-3 3" /></svg>
}

function UsersIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
}

function DocumentIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
}

function ReleaseIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" /></svg>
}

function CalendarIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
}

function BuildingIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
}

function StoreIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
}

function UserAdminIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
}

function LogIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>
}

function BannerIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" strokeWidth={2} /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 15h4m-4-2h8" /></svg>
}

function TickerIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14M5 8h14M5 16h6" /></svg>
}


function CrmDashIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h10M4 18h6" /></svg>
}

function CrmCustomersIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0H5m14 0h2M5 21H3m4-10h2m-2 4h2m6-4h2m-2 4h2" /></svg>
}

function CrmContactsIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
}

function CrmOppsIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>
}

function GoalIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
}

function TagIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" /></svg>
}

function UploadIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
}

function LinkIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></svg>
}
function LoginIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7m0 0l-7 7m7-7H3" /></svg>
}
function LockIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2" ry="2" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
}

function SpecSampleIcon({ className }: { className?: string }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>
}
