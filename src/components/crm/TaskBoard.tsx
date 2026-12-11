'use client'

import { useState, useEffect, useCallback, useMemo, useRef, Suspense } from 'react'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { useAppUser } from '@/components/layout/AppShell'
import { MultiSelect, type MultiSelectOption } from '@/components/ui/MultiSelect'
import { TaskKanbanView, PriorityIcon, type KanbanTask } from './TaskKanbanView'
import { TaskTableView, type TableRowAction, type TaskColumnFilters } from './TaskTableView'
import { TaskQuickEditPanel } from './TaskQuickEditPanel'
import QuickAddTask from './QuickAddTask'
import { CreateTaskModal } from './CreateTaskModal'
import { TaskCreatedToast } from './TaskCreatedToast'
import { TaskDetailModal } from './TaskDetailModal'
import { mergePolledList } from '@/lib/crm/task-poll'
import { ALL_CATEGORIES, getTaskCategoryLabel } from '@/lib/task-constants'
import { SavedFiltersMenu } from '@/components/ui/SavedFiltersMenu'

// ── Types ─────────────────────────────────────────────────────────────────────

type UserOption = {
  id: string
  display_name: string
  department: string[] | null
  avatar_url: string | null
  profile_image_url: string | null
}

type Team = { id: string; key: string; name: string; color: string }

type UserSelection = 'all' | Set<string>

const EMPTY_COLUMN_FILTERS: TaskColumnFilters = {
  title: '',
  assignment: '',
  priorities: [],
  statuses: [],
  dueFrom: '',
  dueTo: '',
  assignedTo: [],
  createdBy: [],
  linkedTypes: [],
  linkedSearch: '',
}

function csvParam(value: string | null) {
  return value ? value.split(',').map((item) => item.trim()).filter(Boolean) : []
}

function normalizeColumnFilters(value: unknown): TaskColumnFilters {
  const filters = typeof value === 'object' && value !== null ? value as Partial<TaskColumnFilters> : {}
  return {
    title: filters.title ?? '',
    assignment: filters.assignment ?? '',
    priorities: Array.isArray(filters.priorities) ? filters.priorities : [],
    statuses: Array.isArray(filters.statuses) ? filters.statuses : [],
    dueFrom: filters.dueFrom ?? '',
    dueTo: filters.dueTo ?? '',
    assignedTo: Array.isArray(filters.assignedTo) ? filters.assignedTo : [],
    createdBy: Array.isArray(filters.createdBy) ? filters.createdBy : [],
    linkedTypes: Array.isArray(filters.linkedTypes) ? filters.linkedTypes : [],
    linkedSearch: filters.linkedSearch ?? '',
  }
}

// ── TaskBoard (inner) ─────────────────────────────────────────────────────────

interface TaskBoardProps {
  defaultTeamKey?: string
  defaultAssignee?: 'me' | 'all'
}

const POLL_MS = 30_000

function TaskBoardInner({ defaultTeamKey, defaultAssignee = 'all' }: TaskBoardProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { user: currentUser } = useAppUser()

  // View: kanban | table — from URL param, falling back to localStorage preference
  const [view, setView] = useState<'kanban' | 'table'>(() => {
    if (searchParams.get('view') === 'table') return 'table'
    if (searchParams.get('view') === 'kanban') return 'kanban'
    try {
      const stored = localStorage.getItem('taskboard:view')
      if (stored === 'table' || stored === 'kanban') return stored
    } catch {}
    return 'kanban'
  })

  // Filters — initialized from URL params
  const [teamId, setTeamId] = useState<string>(() => searchParams.get('team') ?? '')
  const [teamIdInitialized, setTeamIdInitialized] = useState(false)
  const [category, setCategory] = useState(searchParams.get('category') ?? '')
  const [selectedUserIds, setSelectedUserIds] = useState<UserSelection>(() => {
    const p = searchParams.get('assignees')
    if (p === 'all') return 'all'
    if (p) return new Set(p.split(','))
    return 'all'
  })
  const [showDelegated, setShowDelegated] = useState(searchParams.get('delegated') === 'true')
  const [hideDelegated, setHideDelegated] = useState(searchParams.get('hide_delegated') === 'true')
  // "View tasks" from a customer, contact or opportunity page: that record's tasks only, history included.
  const recordType = searchParams.get('customer_id') ? 'customer' : searchParams.get('contact_id') ? 'contact' : searchParams.get('opportunity_id') ? 'opportunity' : null
  const recordId = recordType ? searchParams.get(`${recordType}_id`) : null
  const [hideCompleted, setHideCompleted] = useState(() => {
    const p = searchParams.get('hide_completed')
    return p ? p !== 'false' : !recordType
  })
  const [sortBy, setSortBy] = useState<'priority' | 'due_date'>(
    searchParams.get('sort') === 'due_date' ? 'due_date' : 'priority'
  )
  const [search, setSearch] = useState(searchParams.get('search') ?? '')
  const [columnFilters, setColumnFilters] = useState<TaskColumnFilters>(() => ({
    title: searchParams.get('title_filter') ?? '',
    assignment: searchParams.get('assignment_filter') ?? '',
    priorities: csvParam(searchParams.get('priority_filter')),
    statuses: csvParam(searchParams.get('status_filter')),
    dueFrom: searchParams.get('due_from') ?? '',
    dueTo: searchParams.get('due_to') ?? '',
    assignedTo: csvParam(searchParams.get('assigned_to_filter')),
    createdBy: csvParam(searchParams.get('created_by_filter')),
    linkedTypes: csvParam(searchParams.get('linked_type_filter')),
    linkedSearch: searchParams.get('linked_filter') ?? '',
  }))
  const [page, setPage] = useState(1)

  // State
  const [tasks, setTasksRaw] = useState<KanbanTask[]>([])
  // Any local edit (drag, quick edit, delete…) stamps this so a slower
  // in-flight poll can't overwrite it with older server data.
  const lastLocalEditAt = useRef(0)
  const setTasks: typeof setTasksRaw = (u) => { lastLocalEditAt.current = Date.now(); setTasksRaw(u) }
  const pollQueryRef = useRef<string | null>(null)
  const selectedTaskIdRef = useRef<string | null>(null)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [allUsers, setAllUsers] = useState<UserOption[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [initialized, setInitialized] = useState(false)
  const [createTaskOpen, setCreateTaskOpen] = useState(false)
  const [taskCreatedToastOpen, setTaskCreatedToastOpen] = useState(false)
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const pageKey = pathname.replace(/^\//, '') || 'task-board'
  const [activeFilterId, setActiveFilterId] = useState<string | null>(() => {
    try { return localStorage.getItem(`taskboard:activeFilter:${pageKey}`) ?? null } catch { return null }
  })

  // Persist activeFilterId to localStorage whenever it changes
  useEffect(() => {
    try {
      if (activeFilterId) {
        localStorage.setItem(`taskboard:activeFilter:${pageKey}`, activeFilterId)
      } else {
        localStorage.removeItem(`taskboard:activeFilter:${pageKey}`)
      }
    } catch {}
  }, [activeFilterId, pageKey])

  // (team and assignee dropdowns managed by MultiSelect component)

  // Context menu
  const [contextMenu, setContextMenu] = useState<{ taskId: string; position: { x: number; y: number } } | null>(null)

  const isTeamLocked = !!defaultTeamKey
  // "My Tasks" mode (defaultAssignee="me"): the board also folds in unclaimed
  // tasks assigned to any of the user's own teams, so long as the assignee
  // filter is still at its default (a manual assignee pick is treated as an
  // intentional override of that behavior).
  const myTasksMode = defaultAssignee === 'me'

  // Sync URL params on filter changes
  const syncUrl = useCallback((updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString())
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === '') params.delete(k)
      else params.set(k, v)
    }
    router.replace(`${pathname}?${params.toString()}`, { scroll: false })
  }, [pathname, router, searchParams])



  // Load all users
  useEffect(() => {
    fetch('/api/marketing/users')
      .then((r) => r.json())
      .then((data: UserOption[]) => setAllUsers(Array.isArray(data) ? data : []))
      .catch(() => {})
  }, [])

  // Load teams
  useEffect(() => {
    fetch('/api/teams')
      .then((r) => r.json())
      .then((data: Team[]) => setTeams(Array.isArray(data) ? data : []))
      .catch(() => {})
  }, [])

  // Resolve defaultTeamKey to a team id once teams have loaded (locked boards only)
  useEffect(() => {
    if (teamIdInitialized || teams.length === 0) return
    if (defaultTeamKey && !searchParams.get('team')) {
      const match = teams.find((t) => t.key === defaultTeamKey)
      if (match) setTeamId(match.id)
    }
    setTeamIdInitialized(true)
  }, [teams, defaultTeamKey, teamIdInitialized, searchParams])

  // Set initial filter from props once user is loaded
  useEffect(() => {
    if (currentUser && !initialized) {
      const assigneesParam = searchParams.get('assignees')
      if (!assigneesParam) {
        if (defaultAssignee === 'me') {
          setSelectedUserIds(new Set([currentUser.id]))
        }
      }
      setInitialized(true)
    }
  }, [currentUser, initialized, defaultAssignee, searchParams])

  // Stable keys for effect deps
  const usersKey = selectedUserIds === 'all' ? 'all' : [...(selectedUserIds as Set<string>)].sort().join(',')
  const columnFiltersKey = JSON.stringify(columnFilters)

  // Fetch tasks
  useEffect(() => {
    if (!initialized) return
    if (isTeamLocked && !teamIdInitialized) return

    const params = new URLSearchParams()

    const isMeOnlySelected = selectedUserIds !== 'all' &&
      (selectedUserIds as Set<string>).size === 1 &&
      (selectedUserIds as Set<string>).has(currentUser?.id ?? '')

    if (myTasksMode && isMeOnlySelected) {
      // Default My Tasks view: mine + unclaimed tasks on my teams + delegated by me.
      // "Hide Delegated" suppresses the delegated union.
      params.set('my_teams', 'true')
      if (!hideDelegated) params.set('delegated_by_me', 'true')
    } else if (showDelegated) {
      params.set('delegated_by_me', 'true')
      // Also apply assigned_to filter when delegated is true
      if (selectedUserIds !== 'all') {
        params.set('assigned_to', [...(selectedUserIds as Set<string>)].join(','))
      } else {
        params.set('assigned_to', 'all')
      }
    } else if (selectedUserIds !== 'all') {
      params.set('assigned_to', [...(selectedUserIds as Set<string>)].join(','))
    } else {
      params.set('assigned_to', 'all')
    }

    if (hideCompleted) params.set('hide_completed', 'true')
    if (teamId) params.set('team_id', teamId)
    if (category) params.set('category', category)
    if (view === 'table') {
      if (columnFilters.title) params.set('title_search', columnFilters.title)
      if (columnFilters.assignment) params.set('assignment_search', columnFilters.assignment)
      if (columnFilters.priorities.length) params.set('priority', columnFilters.priorities.join(','))
      if (columnFilters.statuses.length) params.set('column_status', columnFilters.statuses.join(','))
      if (columnFilters.dueFrom) params.set('due_from', columnFilters.dueFrom)
      if (columnFilters.dueTo) params.set('due_to', columnFilters.dueTo)
      if (columnFilters.assignedTo.length) params.set('column_assigned_to', columnFilters.assignedTo.join(','))
      if (columnFilters.createdBy.length) params.set('created_by', columnFilters.createdBy.join(','))
      if (columnFilters.linkedTypes.length) params.set('linked_type', columnFilters.linkedTypes.join(','))
      if (columnFilters.linkedSearch) params.set('linked_search', columnFilters.linkedSearch)
      params.set('page', String(page))
      params.set('limit', '50')
    } else {
      params.set('limit', '200')
    }

    // The record view ignores assignee, team and column filters, so nothing linked is left out.
    const query = recordId
      ? new URLSearchParams({ [`${recordType}_id`]: recordId, assigned_to: 'all', limit: '200', ...(hideCompleted ? { hide_completed: 'true' } : {}) })
      : params

    pollQueryRef.current = query.toString()
    setLoading(true)
    fetch(`/api/marketing/tasks?${query}`)
      .then((r) => { if (!r.ok) throw new Error('Failed'); return r.json() })
      .then((data) => {
        setTasksRaw(Array.isArray(data.tasks) ? data.tasks : [])
        setTotal(typeof data.total === 'number' ? data.total : 0)
      })
      .catch(() => setTasksRaw([]))
      .finally(() => setLoading(false))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usersKey, teamId, category, showDelegated, hideDelegated, hideCompleted, initialized, view, page, refreshKey, columnFiltersKey, isTeamLocked, teamIdInitialized, myTasksMode, currentUser?.id, recordId])

  // Background refresh so changes from others (new messages, reassignments)
  // show up without a page reload. Uses the last filter query; skipped when
  // the tab is hidden or the user edited the list while the request was out.
  selectedTaskIdRef.current = selectedTaskId
  useEffect(() => {
    const id = setInterval(async () => {
      const query = pollQueryRef.current
      if (!query || document.hidden) return
      const startedAt = Date.now()
      try {
        const res = await fetch(`/api/marketing/tasks?${query}`)
        if (!res.ok) return
        const data = await res.json()
        if (pollQueryRef.current !== query || lastLocalEditAt.current > startedAt) return
        if (!Array.isArray(data.tasks)) return
        setTasksRaw((prev) => mergePolledList(prev, data.tasks as KanbanTask[], selectedTaskIdRef.current))
        if (typeof data.total === 'number') setTotal(data.total)
      } catch {}
    }, POLL_MS)
    return () => clearInterval(id)
  }, [])

  // ── Filter helpers ─────────────────────────────────────────────────────────

  const isMeOnly = selectedUserIds !== 'all' &&
    (selectedUserIds as Set<string>).size === 1 &&
    (selectedUserIds as Set<string>).has(currentUser?.id ?? '')

  const pageTitle = defaultTeamKey
    ? `${teams.find((t) => t.key === defaultTeamKey)?.name ?? 'Team'} Tasks`
    : isMeOnly
    ? 'My Tasks'
    : 'Task Board'

  const userPhotoMap = Object.fromEntries(
    allUsers.map((u) => [u.id, u.profile_image_url ?? u.avatar_url])
  )

  const userFilterOptions = useMemo(() => allUsers.map((u): MultiSelectOption => ({
    value: u.id,
    label: u.display_name,
    chipLabel: u.display_name.split(' ')[0],
    meta: u.department?.join(', ') || undefined,
  })), [allUsers])

  // ── Filter setters (sync to URL) ───────────────────────────────────────────

  function handleTeamChange(id: string) {
    setTeamId(id)
    setCategory('')
    setPage(1)
    syncUrl({ team: id || null, category: null })
  }

  function handleCategoryChange(c: string) {
    setCategory(c)
    setPage(1)
    syncUrl({ category: c || null })
  }

  function handleToggleUser(userId: string) {
    const next = selectedUserIds === 'all' ? new Set([userId]) : new Set(selectedUserIds as Set<string>)
    if (selectedUserIds !== 'all' && (selectedUserIds as Set<string>).has(userId)) {
      next.delete(userId)
      const result = next.size === 0 ? 'all' : next
      setSelectedUserIds(result)
      syncUrl({ assignees: result === 'all' ? 'all' : [...next].join(',') })
    } else {
      next.add(userId)
      setSelectedUserIds(next)
      syncUrl({ assignees: [...next].join(',') })
    }
    setPage(1)
  }

  function handleSelectMe() {
    if (!currentUser) return
    const next = new Set([currentUser.id])
    setSelectedUserIds(next)
    syncUrl({ assignees: currentUser.id })
    setPage(1)
  }

  function handleSelectAllAssignees() {
    setSelectedUserIds('all')
    syncUrl({ assignees: null })
    setPage(1)
  }

  function handleToggleDelegated() {
    const next = !showDelegated
    setShowDelegated(next)
    if (next) {
      // In My Tasks mode, leave the assignee filter at "me" so the fetch
      // still unions in mine + my teams alongside what I delegated — only
      // reset it to "all" on generic boards, where there's no such base view.
      if (!myTasksMode) setSelectedUserIds('all')
      syncUrl({ delegated: 'true', assignees: null })
    } else {
      syncUrl({ delegated: null })
    }
    setPage(1)
  }

  function handleHideCompleted(h: boolean) {
    setHideCompleted(h)
    syncUrl({ hide_completed: h ? null : 'false' })
  }

  function handleHideDelegated(h: boolean) {
    setHideDelegated(h)
    syncUrl({ hide_delegated: h ? 'true' : null })
  }

  function handleSortChange(s: 'priority' | 'due_date') {
    setSortBy(s)
    syncUrl({ sort: s === 'priority' ? null : s })
  }

  function handleSearchChange(s: string) {
    setSearch(s)
    syncUrl({ search: s || null })
  }

  function handleColumnFiltersChange(next: TaskColumnFilters) {
    setColumnFilters(next)
    setPage(1)
    syncUrl({
      title_filter: next.title || null,
      assignment_filter: next.assignment || null,
      priority_filter: next.priorities.length ? next.priorities.join(',') : null,
      status_filter: next.statuses.length ? next.statuses.join(',') : null,
      due_from: next.dueFrom || null,
      due_to: next.dueTo || null,
      assigned_to_filter: next.assignedTo.length ? next.assignedTo.join(',') : null,
      created_by_filter: next.createdBy.length ? next.createdBy.join(',') : null,
      linked_type_filter: next.linkedTypes.length ? next.linkedTypes.join(',') : null,
      linked_filter: next.linkedSearch || null,
    })
  }

  function handleViewChange(v: 'kanban' | 'table') {
    setView(v)
    setPage(1)
    syncUrl({ view: v === 'kanban' ? null : v })
    try { localStorage.setItem('taskboard:view', v) } catch {}
  }

  // ── Saved filter helpers ───────────────────────────────────────────────────

  function getCurrentFilterConfig(): Record<string, unknown> {
    return {
      view,
      team: teamId || null,
      category: category || null,
      assignees: selectedUserIds === 'all' ? 'all' : [...(selectedUserIds as Set<string>)],
      showDelegated,
      hideDelegated,
      hideCompleted,
      sortBy,
      search: search || null,
      columnFilters,
    }
  }

  function handleLoadFilter(config: Record<string, unknown>) {
    const newView = (config.view as 'kanban' | 'table') ?? 'kanban'
    const newTeamId = (config.team as string | null) ?? ''
    const newCategory = (config.category as string | null) ?? ''
    const newAssignees = config.assignees
    const newShowDelegated = config.showDelegated === true
    const newHideDelegated = config.hideDelegated === true
    const newHideCompleted = config.hideCompleted !== false
    const newSortBy = (config.sortBy as 'priority' | 'due_date') ?? 'priority'
    const newSearch = (config.search as string | null) ?? ''
    const newColumnFilters = normalizeColumnFilters(config.columnFilters)

    let newSelectedUserIds: UserSelection = 'all'
    if (newAssignees === 'all' || !newAssignees) {
      newSelectedUserIds = 'all'
    } else if (Array.isArray(newAssignees)) {
      newSelectedUserIds = new Set(newAssignees as string[])
    }

    setView(newView)
    setTeamId(newTeamId)
    setCategory(newCategory)
    setSelectedUserIds(newSelectedUserIds)
    setShowDelegated(newShowDelegated)
    setHideDelegated(newHideDelegated)
    setHideCompleted(newHideCompleted)
    setSortBy(newSortBy)
    setSearch(newSearch)
    setColumnFilters(newColumnFilters)
    setPage(1)

    // Sync to URL
    const assigneesStr = newSelectedUserIds === 'all' ? null : [...(newSelectedUserIds as Set<string>)].join(',')
    syncUrl({
      view: newView === 'kanban' ? null : newView,
      team: newTeamId || null,
      category: newCategory || null,
      assignees: assigneesStr,
      delegated: newShowDelegated ? 'true' : null,
      hide_delegated: newHideDelegated ? 'true' : null,
      hide_completed: newHideCompleted ? null : 'false',
      sort: newSortBy === 'priority' ? null : newSortBy,
      search: newSearch || null,
      title_filter: newColumnFilters.title || null,
      assignment_filter: newColumnFilters.assignment || null,
      priority_filter: newColumnFilters.priorities.length ? newColumnFilters.priorities.join(',') : null,
      status_filter: newColumnFilters.statuses.length ? newColumnFilters.statuses.join(',') : null,
      due_from: newColumnFilters.dueFrom || null,
      due_to: newColumnFilters.dueTo || null,
      assigned_to_filter: newColumnFilters.assignedTo.length ? newColumnFilters.assignedTo.join(',') : null,
      created_by_filter: newColumnFilters.createdBy.length ? newColumnFilters.createdBy.join(',') : null,
      linked_type_filter: newColumnFilters.linkedTypes.length ? newColumnFilters.linkedTypes.join(',') : null,
      linked_filter: newColumnFilters.linkedSearch || null,
    })
  }

  // ── Kanban reorder ─────────────────────────────────────────────────────────

  async function handleReorder(updates: { id: string; sort_order: number; status?: string }[]) {
    // A cross-column drop includes a status change for the dragged card, mixed
    // in with pure sort_order updates for the rest of the affected columns.
    const statusChange = updates.find((u) => u.status)
    const prevTask = statusChange ? tasks.find((t) => t.id === statusChange.id) : undefined

    // Optimistically update local tasks
    setTasks((prev) => prev.map((t) => {
      const u = updates.find((u) => u.id === t.id)
      if (!u) return t
      return { ...t, sort_order: u.sort_order, ...(u.status ? { status: u.status as KanbanTask['status'] } : {}) }
    }))

    const sortOnlyUpdates = updates.map(({ id, sort_order }) => ({ id, sort_order }))
    const reorderPromise = fetch('/api/marketing/tasks/reorder', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ updates: sortOnlyUpdates }),
    })

    if (!statusChange) {
      await reorderPromise
      return
    }

    // Route the status change through the single-task PATCH endpoint so a
    // cross-column drag gets the exact same transition validation and
    // notifications as the status action buttons —
    // the reorder endpoint itself just moves sort_order, no business logic.
    const [, statusRes] = await Promise.all([
      reorderPromise,
      fetch(`/api/marketing/tasks/${statusChange.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: statusChange.status }),
      }),
    ])

    if (!statusRes.ok) {
      // Guided workflow rejected the move (e.g. an illegal transition) — revert.
      if (prevTask) setTasks((prev) => prev.map((t) => t.id === statusChange.id ? prevTask : t))
      return
    }
    // Merge everything except sort_order — that's owned by the concurrent
    // reorder call, and taking it here risks a stale overwrite if these two
    // requests resolve out of order.
    const { sort_order: _droppedSortOrder, ...workflowFields } = await statusRes.json()
    setTasks((prev) => prev.map((t) => t.id === statusChange.id ? { ...t, ...workflowFields } : t))
  }

  // ── Assign to me ──────────────────────────────────────────────────────────

  async function handleDeleteTask(taskId: string) {
    const response = await fetch(`/api/marketing/tasks/${taskId}`, { method: 'DELETE' })
    if (!response.ok) throw new Error('Failed to delete task')
    setTasks((prev) => prev.filter((t) => t.id !== taskId))
    setTotal((prev) => prev - 1)
    setContextMenu(null)
  }

  async function handleAssignToMe(taskId: string) {
    if (!currentUser) return
    setTasks((prev) => prev.map((t) => t.id === taskId ? { ...t, assigned_to: currentUser.id, assigned_user_name: currentUser.display_name } : t))
    await fetch(`/api/marketing/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assigned_to: currentUser.id }),
    })
  }

  // ── Row actions (table view) ───────────────────────────────────────────────

  // The action is the target status; status changes never reassign the task.
  async function handleRowAction(taskId: string, action: TableRowAction) {
    const task = tasks.find((t) => t.id === taskId)
    if (!task) return

    const patch = { status: action }

    // Optimistic update
    setTasks((prev) => prev.map((t) => t.id === taskId ? { ...t, ...patch } : t))

    const res = await fetch(`/api/marketing/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })

    if (!res.ok) {
      // Roll back on error
      setTasks((prev) => prev.map((t) => t.id === taskId ? task : t))
      throw new Error('Failed to update task')
    }

    const updated = await res.json()
    setTasks((prev) => prev.map((t) => t.id === taskId ? { ...t, ...updated } : t))
  }

  // ── Context menu ──────────────────────────────────────────────────────────

  function handleTaskContextMenu(e: React.MouseEvent, taskId: string) {
    e.preventDefault()
    e.stopPropagation()
    setContextMenu({ taskId, position: { x: e.clientX, y: e.clientY } })
  }

  async function handleQuickUpdate(field: string, value: unknown) {
    if (!contextMenu) return
    const taskId = contextMenu.taskId
    const patch = value && typeof value === 'object'
      ? value as Record<string, unknown>
      : { [field]: value }

    setTasks((prev) => prev.map((t) => t.id === taskId ? { ...t, ...patch } : t))
    const response = await fetch(`/api/marketing/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    if (!response.ok) throw new Error('Failed to update task')
    const updated = await response.json()
    setTasks((prev) => prev.map((t) => t.id === taskId ? { ...t, ...updated } : t))
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  const totalOpen = tasks.filter((t) => t.status !== 'completed').length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <style>{`
        .tb-sort-btn { display:flex;align-items:center;gap:5px;padding:5px 11px;border-radius:7px;font-size:12px;font-weight:600;cursor:pointer;border:none;background:transparent;color:#666;transition:background 0.15s,color 0.15s,box-shadow 0.15s; }
        .tb-sort-btn.active { background:#fff;color:#111;box-shadow:0 1px 3px rgba(0,0,0,0.10); }
        .tb-sort-btn:not(.active):hover { color:#333; }
        .tb-action-btn { display:flex;align-items:center;gap:7px;padding:8px 16px;background:#6b1e98;color:#fff;border:none;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;transition:background 0.15s,transform 0.15s; }
        .tb-action-btn:hover { background:#5b21b6; }
        .tb-action-btn:active { transform:translateY(1px); }
        .tb-focusable:focus-visible,.tb-sort-btn:focus-visible,.tb-dd-opt:focus-visible,.tb-action-btn:focus-visible,.tb-chip-rm:focus-visible,.tb-switch:focus-visible { outline:2px solid #a855f7;outline-offset:2px; }
        .tb-select-box { display:flex;align-items:center;min-height:36px;background:#fff;border:1.5px solid #e5e7eb;border-radius:8px;cursor:pointer;transition:border-color 0.15s,box-shadow 0.15s;position:relative;user-select:none; }
        .tb-select-box:hover,.tb-select-box.open { border-color:#9333ea; }
        .tb-chips { flex:1;display:flex;flex-wrap:wrap;gap:5px;padding:5px 8px;min-width:0; }
        .tb-chip { display:inline-flex;align-items:center;gap:4px;padding:2px 6px 2px 4px;background:#ede9fe;color:#5b21b6;border-radius:20px;font-size:11px;font-weight:600;white-space:nowrap;max-width:130px; }
        .tb-chip-rm { display:flex;align-items:center;justify-content:center;width:14px;height:14px;border-radius:50%;border:none;background:transparent;color:#7c3aed;cursor:pointer;padding:0;flex-shrink:0;font-size:13px;line-height:1; }
        .tb-chip-rm:hover { background:#c4b5fd; }
        .tb-chevron { display:flex;align-items:center;justify-content:center;padding:0 10px;color:#9ca3af;border-left:1px solid #f3f4f6;height:100%;align-self:stretch;flex-shrink:0; }
        .tb-dropdown { position:absolute;top:calc(100% + 6px);left:0;min-width:100%;width:max-content;max-width:320px;background:#fff;border:1.5px solid #e5e7eb;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,0.12);z-index:50;overflow:hidden; }
        .tb-dd-label { font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.07em;color:#9ca3af;padding:10px 12px 4px; }
        .tb-dd-opt { display:flex;align-items:center;gap:9px;padding:7px 12px;cursor:pointer;font-size:13px;font-weight:500;color:#222;transition:background 0.08s;border:none;background:transparent;width:100%;text-align:left; }
        .tb-dd-opt:hover { background:#f5f3ff; }
        .tb-dd-opt.sel { color:#6b21a8; }
        .tb-check { width:16px;height:16px;border-radius:4px;border:1.5px solid #d1d5db;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:background 0.1s,border-color 0.1s; }
        .tb-check.on { background:#6b1e98;border-color:#6b1e98; }
        .tb-divider { height:1px;background:#f3f4f6;margin:4px 0; }
        .tb-scroll { max-height:240px;overflow-y:auto;overscroll-behavior:contain; }
        @media (prefers-reduced-motion: reduce) {
          .tb-sort-btn,.tb-action-btn,.tb-select-box,.tb-check,.tb-chip-rm { transition:none !important; }
        }
      `}</style>

      {/* Header */}
      <div style={{ padding: '20px 24px 0', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, color: '#111', margin: 0 }}>{pageTitle}</h1>
            <p style={{ fontSize: 13, color: '#888', margin: '3px 0 0' }}>
              {loading ? 'Loading…' : `${totalOpen} open · ${tasks.length} total`}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {/* View toggle */}
            <div style={{ display: 'flex', background: '#f0f0f0', borderRadius: 8, padding: 3, gap: 2 }}>
              <button
                className={`tb-sort-btn${view === 'kanban' ? ' active' : ''}`}
                onClick={() => handleViewChange('kanban')}
                title="Kanban view"
              >
                <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <rect x="3" y="3" width="5" height="18" rx="1" strokeWidth={2} />
                  <rect x="10" y="3" width="5" height="12" rx="1" strokeWidth={2} />
                  <rect x="17" y="3" width="5" height="15" rx="1" strokeWidth={2} />
                </svg>
                Board
              </button>
              <button
                className={`tb-sort-btn${view === 'table' ? ' active' : ''}`}
                onClick={() => handleViewChange('table')}
                title="List view"
              >
                <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
                List
              </button>
            </div>
            <button
              onClick={() => setCreateTaskOpen(true)}
              className="tb-action-btn"
            >
              <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
              </svg>
              New Task
            </button>
          </div>
        </div>

        {/* Filter row 1: Team + Category */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
          {/* Saved filter views */}
          <SavedFiltersMenu
            pageKey={pageKey}
            currentConfig={getCurrentFilterConfig()}
            onLoad={handleLoadFilter}
            activeFilterId={activeFilterId}
            onActiveFilterIdChange={setActiveFilterId}
            defaultActiveFilterId={activeFilterId}
          />

          {/* Team dropdown */}
          {!isTeamLocked && (
            <MultiSelect
              single
              options={teams.map((t): MultiSelectOption => ({
                value: t.id,
                label: t.name,
              }))}
              value={teamId ? [teamId] : []}
              onChange={([id]) => handleTeamChange(id ?? '')}
              placeholder="All teams"
              label="Filter by team"
              dropdownWidth={220}
            />
          )}

          {/* Category dropdown (independent of team) */}
          <select
            value={category}
            onChange={(e) => handleCategoryChange(e.target.value)}
            className="h-9 cursor-pointer rounded-lg border border-gray-200 bg-white px-3 text-[13px] text-gray-700 outline-none transition-colors focus:border-purple-500 focus:ring-2 focus:ring-purple-300"
          >
            <option value="">All categories</option>
            {ALL_CATEGORIES.map((c) => (
              <option key={c} value={c}>{getTaskCategoryLabel(c)}</option>
            ))}
          </select>

          {/* Delegated tasks toggle — only shown on non-myTasksMode boards */}
          {!myTasksMode && (
            <button
              onClick={handleToggleDelegated}
              className="tb-focusable"
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '0 12px', height: 36,
                border: `1.5px solid ${showDelegated ? '#9333ea' : '#e5e7eb'}`,
                borderRadius: 8, fontSize: 12, fontWeight: 600,
                background: showDelegated ? '#f3e8ff' : '#fff',
                color: showDelegated ? '#6b1e98' : '#666',
                cursor: 'pointer',
              }}
            >
              <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
                Show Delegated Tasks
            </button>
          )}
        </div>

        {/* Filter row 2: Assignee dropdown + search + sort + hide completed */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>

          {/* Assignee dropdown */}
          <MultiSelect
            options={userFilterOptions}
            value={selectedUserIds === 'all' ? [] : [...(selectedUserIds as Set<string>)]}
            onChange={(ids) => {
              if (ids.length === 0) {
                handleSelectAllAssignees()
              } else {
                const next = new Set(ids)
                setSelectedUserIds(next)
                syncUrl({ assignees: ids.join(',') })
                setPage(1)
              }
            }}
            placeholder="All Assigned To"
            label="Filter by Assigned To"
            dropdownWidth={300}
            topActions={currentUser ? (close) => (
              <button
                className={`ms-opt${isMeOnly ? ' ms-sel' : ''}`}
                onClick={(e) => { e.stopPropagation(); handleSelectMe(); close() }}
              >
                <span className={`ms-check${isMeOnly ? ' ms-on' : ''}`}>
                  {isMeOnly && <svg width="10" height="10" fill="none" stroke="#fff" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
                </span>
                Me ({currentUser.display_name})
              </button>
            ) : undefined}
            className="flex-none"
          />

          {/* Search */}
          <div style={{ position: 'relative', flex: '1', minWidth: 160, maxWidth: 280 }}>
            <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24"
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#aaa', pointerEvents: 'none' }}>
              <circle cx="11" cy="11" r="8" strokeWidth={2} />
              <path strokeLinecap="round" strokeWidth={2} d="M21 21l-4.35-4.35" />
            </svg>
            <input
              type="search"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search tasks…"
              className="tb-focusable"
              style={{ width: '100%', boxSizing: 'border-box', paddingLeft: 32, paddingRight: 12, paddingTop: 7, paddingBottom: 7, border: '1.5px solid #e5e7eb', borderRadius: 8, fontSize: 13, color: '#333', background: '#fff', outline: 'none' }}
              onFocus={e => { e.currentTarget.style.borderColor = '#9333ea' }}
              onBlur={e => { e.currentTarget.style.borderColor = '#e5e7eb' }}
            />
          </div>

          {/* Sort */}
          {view === 'kanban' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 2, background: '#f0f0f0', borderRadius: 8, padding: '3px' }}>
              <span style={{ fontSize: 11, color: '#999', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', padding: '0 6px' }}>Sort</span>
              <button className={`tb-sort-btn${sortBy === 'priority' ? ' active' : ''}`} onClick={() => handleSortChange('priority')}>
                <PriorityIcon priority="high" /> Priority
              </button>
              <button className={`tb-sort-btn${sortBy === 'due_date' ? ' active' : ''}`} onClick={() => handleSortChange('due_date')}>
                <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3M5 11h14M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                Due Date
              </button>
            </div>
          )}

          {/* Hide completed */}
          <button
            type="button"
            role="switch"
            aria-checked={hideCompleted}
            onClick={() => handleHideCompleted(!hideCompleted)}
            className="tb-switch"
            style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer', userSelect: 'none', border: 'none', background: 'transparent', padding: '8px 2px', minHeight: 36 }}
          >
            <div style={{ width: 36, height: 20, borderRadius: 10, background: hideCompleted ? '#6b1e98' : '#d1d5db', position: 'relative', transition: 'background 0.2s', flexShrink: 0 }}>
              <div style={{ position: 'absolute', top: 2, left: hideCompleted ? 18 : 2, width: 16, height: 16, borderRadius: '50%', background: '#fff', transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
            </div>
            <span style={{ fontSize: 12, color: '#666', fontWeight: 500 }}>Hide completed</span>
          </button>

          {/* Hide delegated — only on My Tasks, where delegated is shown by default */}
          {myTasksMode && (
            <button
              type="button"
              role="switch"
              aria-checked={hideDelegated}
              onClick={() => handleHideDelegated(!hideDelegated)}
              className="tb-switch"
              style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer', userSelect: 'none', border: 'none', background: 'transparent', padding: '8px 2px', minHeight: 36 }}
            >
              <div style={{ width: 36, height: 20, borderRadius: 10, background: hideDelegated ? '#6b1e98' : '#d1d5db', position: 'relative', transition: 'background 0.2s', flexShrink: 0 }}>
                <div style={{ position: 'absolute', top: 2, left: hideDelegated ? 18 : 2, width: 16, height: 16, borderRadius: '50%', background: '#fff', transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
              </div>
              <span style={{ fontSize: 12, color: '#666', fontWeight: 500 }}>Hide delegated</span>
            </button>
          )}
        </div>

        {/* Quick-add */}
        <div style={{ marginBottom: 12 }}>
          <QuickAddTask
            defaultTeamId={teamId || undefined}
            onTaskCreated={(created) => {
              const createdTeam = created.team_id ? teams.find((t) => t.id === created.team_id) : undefined
              setTasks((prev) => [...prev, {
                id: created.id,
                title: created.title,
                team_id: created.team_id ?? null,
                team_name: createdTeam?.name ?? null,
                team_color: createdTeam?.color ?? null,
                category: created.category,
                priority: created.priority as KanbanTask['priority'],
                status: created.status as KanbanTask['status'],
                due_date: created.due_date,
                progress: created.progress ?? 0,
                sort_order: created.sort_order ?? 0,
                assigned_to: created.team_id ? null : (currentUser?.id ?? null),
                assigned_user_name: created.team_id ? null : (currentUser?.display_name ?? null),
                linked_to_name: null,
                linked_to_type: null,
                opportunity_id: null,
                customer_id: null,
                vendor_id: null,
                contact_id: null,
                created_by: currentUser?.id ?? null,
                created_by_name: currentUser?.display_name ?? null,
                delegators: [],
                attachment_count: 0,
              }])
              setTotal((t) => t + 1)
            }}
          />
        </div>
      </div>

      {recordId && (
        <div style={{ marginBottom: 12, fontSize: 13, color: '#555' }}>
          Showing tasks linked to this {recordType}.{' '}
          <button onClick={() => { setHideCompleted(true); router.replace(pathname) }} style={{ color: '#6b1e98', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>Show all tasks</button>
        </div>
      )}

      {/* Board / Table */}
      {view === 'kanban' ? (
        <TaskKanbanView
          tasks={tasks}
          loading={loading}
          hideCompleted={hideCompleted}
          sortBy={sortBy}
          search={search}
          showAssignee
          showAssignToMe={!!defaultTeamKey}
          userPhotoMap={userPhotoMap}
          onCardClick={(id) => setSelectedTaskId(id)}
          onCardContextMenu={handleTaskContextMenu}
          onReorder={handleReorder}
          onAssignToMe={handleAssignToMe}
          onCardAction={handleRowAction}
        />
      ) : (
        <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
          <TaskTableView
            tasks={tasks}
            loading={loading}
            total={total}
            page={page}
            search={search}
            onPageChange={setPage}
            onRowClick={(id) => setSelectedTaskId(id)}
            onRowContextMenu={handleTaskContextMenu}
            columnFilters={columnFilters}
            filterUsers={allUsers}
            onColumnFiltersChange={handleColumnFiltersChange}
            onRowAction={handleRowAction}
          />
        </div>
      )}

      {/* Context menu */}
      {contextMenu && (() => {
        const task = tasks.find((t) => t.id === contextMenu.taskId)
        return task ? (
          <TaskQuickEditPanel
            task={task}
            position={contextMenu.position}
            onClose={() => setContextMenu(null)}
            onUpdate={handleQuickUpdate}
            onDelete={handleDeleteTask}
            allUsers={allUsers}
            teams={teams}
          />
        ) : null
      })()}
      <CreateTaskModal
        open={createTaskOpen}
        onClose={() => setCreateTaskOpen(false)}
        defaultTeamId={teamId || undefined}
        onCreated={() => {
          setRefreshKey((key) => key + 1)
          setTaskCreatedToastOpen(true)
        }}
      />
      <TaskCreatedToast
        show={taskCreatedToastOpen}
        onClose={() => setTaskCreatedToastOpen(false)}
      />
      <TaskDetailModal
        taskId={selectedTaskId}
        onClose={() => setSelectedTaskId(null)}
        onOpened={(id) => setTasks((prev) => prev.map((task) => task.id === id ? { ...task, unread_comment_count: 0 } : task))}
        onTaskUpdated={(updated) => {
          setTasks((prev) => prev.map((task) => task.id === updated.id ? {
            ...task,
            title: updated.title,
            team_id: updated.team_id,
            team_name: updated.team?.name ?? null,
            team_color: updated.team?.color ?? null,
            category: updated.category,
            priority: updated.priority as KanbanTask['priority'],
            status: updated.status as KanbanTask['status'],
            due_date: updated.due_date,
            progress: updated.progress,
            assigned_to: updated.assigned_to,
            assigned_user_name: updated.assigned_user?.display_name ?? null,
          } : task))
        }}
        onTaskDeleted={() => {
          setTasks((prev) => prev.filter((task) => task.id !== selectedTaskId))
          setSelectedTaskId(null)
        }}
      />
    </div>
  )
}

// ── Public export (wraps in Suspense for useSearchParams) ─────────────────────

export function TaskBoard(props: TaskBoardProps) {
  return (
    <Suspense fallback={<div />}>
      <TaskBoardInner {...props} />
    </Suspense>
  )
}
