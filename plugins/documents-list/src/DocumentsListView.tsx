'use client'

import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowUpDown,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Edit2,
  Eye,
  File,
  FileText,
  FileType,
  Folder,
  Image,
  LayoutDashboard,
  LayoutGrid,
  List,
  MoreHorizontal,
  Move,
  Music,
  Network,
  Plus,
  Search,
  Table,
  Trash2,
  Video,
  X,
} from 'lucide-react'
import type { LeftExplorerRenderProps } from '@readergo/plugin-sdk'

type NoteLike = LeftExplorerRenderProps['notes'][number]
type SortOption = 'updated-desc' | 'updated-asc' | 'created-desc' | 'title-asc' | 'title-desc'
type GroupOption = 'type' | 'folder' | 'none'

const PREFS_KEY = 'readergo.documents-list.preferences'

const GROUP_OPTIONS: Array<{
  id: GroupOption
  label: string
  description: string
  icon: typeof FileText
}> = [
  { id: 'type', label: 'Type', description: 'Group by document type', icon: FileText },
  { id: 'folder', label: 'Folder', description: 'Group by folder path', icon: Folder },
  { id: 'none', label: 'Flat', description: 'One continuous list', icon: List },
]

const SORT_OPTIONS: Array<{ id: SortOption; label: string; description: string }> = [
  { id: 'updated-desc', label: 'Newest first', description: 'Recently updated documents first' },
  { id: 'updated-asc', label: 'Oldest first', description: 'Least recently updated first' },
  { id: 'created-desc', label: 'Recently created', description: 'Newest documents first' },
  { id: 'title-asc', label: 'Title A-Z', description: 'Alphabetical by title' },
  { id: 'title-desc', label: 'Title Z-A', description: 'Reverse alphabetical by title' },
]

const TYPE_ICONS: Record<string, typeof FileText> = {
  note: FileText,
  mp3: Music,
  audio: Music,
  video: Video,
  image: Image,
  pdf: FileType,
  epub: BookOpen,
  canvas: LayoutGrid,
  mindmap: Network,
  spreadsheet: Table,
  dashboard: LayoutDashboard,
  home: LayoutDashboard,
}

const TYPE_LABELS: Record<string, string> = {
  note: 'Notes',
  mp3: 'Audio',
  audio: 'Audio',
  video: 'Video',
  image: 'Images',
  pdf: 'PDF',
  epub: 'Books',
  canvas: 'Canvas',
  mindmap: 'Mindmaps',
  spreadsheet: 'Sheets',
  dashboard: 'Dashboard',
  home: 'Home',
}

function typeLabel(type: string): string {
  if (!type) return 'Documents'
  if (TYPE_LABELS[type]) return TYPE_LABELS[type]
  return type.charAt(0).toUpperCase() + type.slice(1)
}

function typeIcon(type: string) {
  return TYPE_ICONS[type] ?? File
}

function titleFor(note: NoteLike): string {
  const fileName = note.metadata?.fileName
  if (typeof fileName === 'string' && fileName.trim()) return fileName.trim()
  const title = typeof note.title === 'string' ? note.title.trim() : ''
  if (title) return title
  const content = typeof note.content === 'string' ? note.content : ''
  const firstLine = content
    .trim()
    .split('\n')[0]
    ?.replace(/^#+\s*/, '')
    .trim()
  return firstLine || `Untitled ${typeLabel(note.type)}`
}

function relativeTime(value: string): string {
  const time = new Date(value).getTime()
  if (!Number.isFinite(time)) return ''
  const diff = Math.max(0, Date.now() - time)
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  const weeks = Math.floor(days / 7)
  if (weeks < 4) return `${weeks}w ago`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months}mo ago`
  return `${Math.floor(days / 365)}y ago`
}

function loadPrefs(): { sortBy: SortOption; groupBy: GroupOption } {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      const sortBy = ['updated-desc', 'updated-asc', 'created-desc', 'title-asc', 'title-desc'].includes(
        String(parsed.sortBy),
      )
        ? (parsed.sortBy as SortOption)
        : 'updated-desc'
      const groupBy = ['type', 'folder', 'none'].includes(String(parsed.groupBy))
        ? (parsed.groupBy as GroupOption)
        : 'type'
      return { sortBy, groupBy }
    }
  } catch {
    // fall through
  }
  return { sortBy: 'updated-desc', groupBy: 'type' }
}

function savePrefs(prefs: { sortBy: SortOption; groupBy: GroupOption }): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // best-effort
  }
}

function sortNotes(notes: NoteLike[], sortBy: SortOption): NoteLike[] {
  return [...notes].sort((a, b) => {
    switch (sortBy) {
      case 'updated-asc':
        return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
      case 'created-desc':
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      case 'title-asc':
        return titleFor(a).localeCompare(titleFor(b))
      case 'title-desc':
        return titleFor(b).localeCompare(titleFor(a))
      case 'updated-desc':
      default:
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    }
  })
}

function docTime(note: NoteLike, field: 'updatedAt' | 'createdAt'): number {
  const time = new Date(note[field]).getTime()
  return Number.isFinite(time) ? time : 0
}

/**
 * Group order follows the same sort choice as rows:
 * title sorts use the group label; date sorts use the newest/oldest document
 * in the group. Folder groups keep Unfiled last.
 */
function sortSectionList<T extends { label: string; notes: NoteLike[] }>(
  sections: T[],
  sortBy: SortOption,
  keepUnfiledLast: boolean,
): T[] {
  return [...sections].sort((a, b) => {
    if (keepUnfiledLast) {
      if (a.label === 'Unfiled' && b.label !== 'Unfiled') return 1
      if (b.label === 'Unfiled' && a.label !== 'Unfiled') return -1
    }
    if (sortBy === 'title-asc') return a.label.localeCompare(b.label)
    if (sortBy === 'title-desc') return b.label.localeCompare(a.label)
    const timesA = a.notes.map((note) =>
      docTime(note, sortBy === 'created-desc' ? 'createdAt' : 'updatedAt'),
    )
    const timesB = b.notes.map((note) =>
      docTime(note, sortBy === 'created-desc' ? 'createdAt' : 'updatedAt'),
    )
    if (sortBy === 'updated-asc') {
      return Math.min(...timesA) - Math.min(...timesB)
    }
    return Math.max(...timesB) - Math.max(...timesA)
  })
}

export function DocumentsListView(props: LeftExplorerRenderProps) {
  const notes = props.notes ?? []
  const folders = props.folders ?? []
  const [prefs, setPrefs] = useState(loadPrefs)
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [menu, setMenu] = useState<{
    note: NoteLike
    top: number
    left: number
  } | null>(null)
  const [openControl, setOpenControl] = useState<'group' | 'sort' | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const controlsRef = useRef<HTMLDivElement>(null)
  const activeSpaceId = props.workspace?.activeSpace?.id ?? null

  useEffect(() => {
    setQuery('')
    setTypeFilter('all')
  }, [activeSpaceId])

  useEffect(() => {
    if (!menu) return
    const closeOnPointer = (event: PointerEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return
      setMenu(null)
    }
    const closeOnKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(null)
    }
    const closeOnViewport = () => setMenu(null)
    document.addEventListener('pointerdown', closeOnPointer)
    document.addEventListener('keydown', closeOnKey)
    window.addEventListener('resize', closeOnViewport)
    window.addEventListener('scroll', closeOnViewport, true)
    return () => {
      document.removeEventListener('pointerdown', closeOnPointer)
      document.removeEventListener('keydown', closeOnKey)
      window.removeEventListener('resize', closeOnViewport)
      window.removeEventListener('scroll', closeOnViewport, true)
    }
  }, [menu])

  useEffect(() => {
    if (!openControl) return
    const closeOnPointer = (event: PointerEvent) => {
      if (controlsRef.current?.contains(event.target as Node)) return
      setOpenControl(null)
    }
    const closeOnKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenControl(null)
    }
    document.addEventListener('pointerdown', closeOnPointer)
    document.addEventListener('keydown', closeOnKey)
    return () => {
      document.removeEventListener('pointerdown', closeOnPointer)
      document.removeEventListener('keydown', closeOnKey)
    }
  }, [openControl])

  const folderById = useMemo(
    () => new Map(folders.map((folder) => [folder.id, folder])),
    [folders],
  )

  const folderPathFor = useMemo(() => {
    const cache = new Map<string, string>()
    const resolve = (folderId?: string | null): string => {
      if (!folderId) return 'Unfiled'
      const cached = cache.get(folderId)
      if (cached) return cached
      const names: string[] = []
      const seen = new Set<string>()
      let current = folderById.get(folderId)
      while (current && !seen.has(current.id)) {
        seen.add(current.id)
        names.unshift(current.name)
        current =
          typeof current.parentId === 'string' && current.parentId
            ? folderById.get(current.parentId)
            : undefined
      }
      const path = names.join(' / ') || 'Unfiled'
      cache.set(folderId, path)
      return path
    }
    return (note: NoteLike) => resolve(note.folderId)
  }, [folderById])

  const queryFiltered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return notes
    return notes.filter((note) => {
      const haystack = [
        titleFor(note),
        note.type,
        typeLabel(note.type),
        folderPathFor(note),
        typeof note.content === 'string' ? note.content.slice(0, 600) : '',
        typeof note.metadata?.fileName === 'string' ? note.metadata.fileName : '',
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [notes, query, folderPathFor])

  const typeCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const note of queryFiltered) {
      counts.set(note.type, (counts.get(note.type) ?? 0) + 1)
    }
    return counts
  }, [queryFiltered])

  const availableTypes = useMemo(() => {
    const types = Array.from(typeCounts.keys())
    types.sort(
      (a, b) =>
        (typeCounts.get(b) ?? 0) - (typeCounts.get(a) ?? 0) ||
        typeLabel(a).localeCompare(typeLabel(b)),
    )
    if (typeFilter !== 'all' && !types.includes(typeFilter)) {
      types.push(typeFilter)
    }
    return types
  }, [typeCounts, typeFilter])

  const filtered = useMemo(
    () =>
      queryFiltered.filter(
        (note) => typeFilter === 'all' || note.type === typeFilter,
      ),
    [queryFiltered, typeFilter],
  )

  const sorted = useMemo(() => sortNotes(filtered, prefs.sortBy), [filtered, prefs.sortBy])

  const sections = useMemo(() => {
    if (prefs.groupBy === 'none') {
      return [{ key: 'all', label: '', notes: sorted }]
    }
    if (prefs.groupBy === 'type') {
      const groups = new Map<string, NoteLike[]>()
      for (const note of sorted) {
        const list = groups.get(note.type) ?? []
        list.push(note)
        groups.set(note.type, list)
      }
      return sortSectionList(
        Array.from(groups.entries()).map(([type, groupNotes]) => ({
          key: type,
          label: typeLabel(type),
          notes: groupNotes,
        })),
        prefs.sortBy,
        false,
      )
    }
    const groups = new Map<string, NoteLike[]>()
    for (const note of sorted) {
      const path = folderPathFor(note)
      const list = groups.get(path) ?? []
      list.push(note)
      groups.set(path, list)
    }
    return sortSectionList(
      Array.from(groups.entries()).map(([path, groupNotes]) => ({
        key: path,
        label: path,
        notes: groupNotes,
      })),
      prefs.sortBy,
      true,
    )
  }, [sorted, prefs.groupBy, prefs.sortBy, folderPathFor])

  const updatePrefs = (patch: Partial<{ sortBy: SortOption; groupBy: GroupOption }>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch }
      savePrefs(next)
      return next
    })
  }

  const openMenu = (event: ReactMouseEvent<HTMLButtonElement>, note: NoteLike) => {
    event.stopPropagation()
    const rect = event.currentTarget.getBoundingClientRect()
    const width = 176
    const height = 200
    setMenu({
      note,
      top: Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - height)),
      left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
    })
  }

  const runNoteAction = (action: () => void) => {
    setMenu(null)
    action()
  }

  const renderRow = (note: NoteLike) => {
    const Icon = typeIcon(note.type)
    const title = titleFor(note)
    const isSelected = props.selectedNoteId === note.id
    const folderPath = folderPathFor(note)
    const metaPrimary =
      prefs.groupBy === 'folder' ? typeLabel(note.type) : folderPath
    return (
      <div
        key={note.id}
        className={`group flex items-center gap-0.5 rounded-xl pr-1 transition-colors ${
          isSelected
            ? 'bg-primary/10 ring-1 ring-inset ring-primary/25'
            : 'hover:bg-muted/45'
        }`}
      >
        <button
          type="button"
          onClick={() => props.onNavigateToNote?.(note.id)}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 py-2 text-left"
          title={typeof note.content === 'string' && note.content.trim() ? note.content.trim().slice(0, 160) : title}
        >
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
              isSelected
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/60 text-muted-foreground group-hover:bg-background group-hover:text-foreground'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span
              className={`block whitespace-normal break-words text-xs font-semibold leading-snug ${
                isSelected ? 'text-primary' : 'text-foreground'
              }`}
              style={{ fontFamily: 'var(--font-space-grotesk)' }}
            >
              {title}
            </span>
            <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <span className="min-w-0 truncate">{metaPrimary}</span>
              <span aria-hidden="true">•</span>
              <span className="shrink-0">{relativeTime(note.updatedAt)}</span>
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={(event) => openMenu(event, note)}
          title="Document options"
          aria-label={`Options for ${title}`}
          className="rounded-lg p-1.5 text-muted-foreground opacity-50 transition hover:bg-muted hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
      </div>
    )
  }

  const currentGroup =
    GROUP_OPTIONS.find((option) => option.id === prefs.groupBy) ?? GROUP_OPTIONS[0]
  const currentSort =
    SORT_OPTIONS.find((option) => option.id === prefs.sortBy) ?? SORT_OPTIONS[0]
  const GroupIcon = currentGroup.icon

  return (
    <div className="min-h-full p-1.5" data-rg-no-select="true">
      <div className="sticky top-0 z-20 -mx-1.5 mb-1.5 space-y-2 border-b border-border/40 bg-card/95 px-2 pb-2 pt-2 backdrop-blur-md">
        <div className="flex items-center gap-1.5">
          <div className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg border border-border/60 bg-background/70 px-2.5 transition focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15">
            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setQuery('')
              }}
              placeholder="Search documents..."
              aria-label="Filter documents"
              className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-xs text-foreground outline-none placeholder:text-muted-foreground/80"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear filter"
                className="rounded p-0.5 text-muted-foreground transition hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {props.onCreateNote && (
            <button
              type="button"
              onClick={() => props.onCreateNote?.()}
              title="New document"
              aria-label="New document"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/70 text-muted-foreground transition hover:bg-muted/50 hover:text-foreground"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}
        </div>

        <div
          className="flex items-center gap-1 overflow-x-auto pb-0.5"
          style={{ scrollbarWidth: 'none' }}
        >
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`flex h-6 shrink-0 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition ${
              typeFilter === 'all'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            All
            <span className="text-[10px] opacity-70">{queryFiltered.length}</span>
          </button>
          {availableTypes.map((type) => {
            const active = typeFilter === type
            return (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(type)}
                className={`flex h-6 shrink-0 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition ${
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {typeLabel(type)}
                <span className="text-[10px] opacity-70">
                  {typeCounts.get(type) ?? 0}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-[10px] font-medium text-muted-foreground">
            {filtered.length === notes.length
              ? `${notes.length} doc${notes.length === 1 ? '' : 's'}`
              : `${filtered.length} of ${notes.length}`}
          </span>
          <div ref={controlsRef} className="flex shrink-0 items-center gap-1">
            <div className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={openControl === 'group'}
                title="Group documents"
                onClick={() =>
                  setOpenControl((prev) => (prev === 'group' ? null : 'group'))
                }
                className="flex h-7 items-center gap-1.5 rounded-lg border border-border/50 bg-background/60 px-2 text-[10px] font-medium text-muted-foreground transition hover:bg-muted/50 hover:text-foreground"
              >
                <GroupIcon className="h-3 w-3" />
                <span>{currentGroup.label}</span>
                <ChevronDown
                  className={`h-3 w-3 opacity-60 transition-transform ${
                    openControl === 'group' ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openControl === 'group' && (
                <div
                  role="menu"
                  className="absolute left-0 top-full z-40 mt-1 w-48 rounded-xl border border-border/60 bg-card p-1 text-popover-foreground shadow-2xl"
                >
                  {GROUP_OPTIONS.map((option) => {
                    const Icon = option.icon
                    const active = prefs.groupBy === option.id
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          updatePrefs({ groupBy: option.id })
                          setOpenControl(null)
                        }}
                        className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left transition ${
                          active
                            ? 'bg-primary/10 text-primary'
                            : 'text-foreground hover:bg-muted/50'
                        }`}
                      >
                        <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-medium">
                            {option.label}
                          </span>
                          <span className="block text-[10px] text-muted-foreground">
                            {option.description}
                          </span>
                        </span>
                        {active ? (
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={openControl === 'sort'}
                title="Sort documents and groups"
                onClick={() =>
                  setOpenControl((prev) => (prev === 'sort' ? null : 'sort'))
                }
                className="flex h-7 items-center gap-1.5 rounded-lg border border-border/50 bg-background/60 px-2 text-[10px] font-medium text-muted-foreground transition hover:bg-muted/50 hover:text-foreground"
              >
                <ArrowUpDown className="h-3 w-3" />
                <span>
                  {currentSort.id === 'updated-desc'
                    ? 'Newest'
                    : currentSort.id === 'updated-asc'
                      ? 'Oldest'
                      : currentSort.id === 'created-desc'
                        ? 'Created'
                        : currentSort.id === 'title-asc'
                          ? 'A-Z'
                          : 'Z-A'}
                </span>
                <ChevronDown
                  className={`h-3 w-3 opacity-60 transition-transform ${
                    openControl === 'sort' ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openControl === 'sort' && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-40 mt-1 w-52 rounded-xl border border-border/60 bg-card p-1 text-popover-foreground shadow-2xl"
                >
                  {SORT_OPTIONS.map((option) => {
                    const active = prefs.sortBy === option.id
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          updatePrefs({ sortBy: option.id })
                          setOpenControl(null)
                        }}
                        className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left transition ${
                          active
                            ? 'bg-primary/10 text-primary'
                            : 'text-foreground hover:bg-muted/50'
                        }`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-medium">
                            {option.label}
                          </span>
                          <span className="block text-[10px] text-muted-foreground">
                            {option.description}
                          </span>
                        </span>
                        {active ? (
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {sorted.length === 0 ? (
        <div className="mx-1 rounded-xl border border-dashed border-border/60 bg-muted/20 px-4 py-8 text-center">
          {notes.length === 0 ? (
            <>
              <List className="mx-auto mb-2 h-5 w-5 text-muted-foreground/70" />
              <p className="text-xs font-medium text-foreground">No documents yet</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Create a document to see it in this list.
              </p>
            </>
          ) : (
            <>
              <Search className="mx-auto mb-2 h-5 w-5 text-muted-foreground/70" />
              <p className="text-xs font-medium text-foreground">No matches</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Try another filter or clear the current one.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setTypeFilter('all')
                }}
                className="mt-3 rounded-lg border border-border/60 bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-muted/50"
              >
                Clear filters
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-2 pb-2">
          {sections.map((section) => {
            const SectionIcon =
              prefs.groupBy === 'folder'
                ? Folder
                : prefs.groupBy === 'type'
                  ? typeIcon(section.key)
                  : null
            return (
              <section key={section.key} aria-label={section.label || 'Documents'}>
                {section.label && (
                  <div className="mb-1 flex items-center gap-1.5 px-2 pb-1 pt-1.5 text-[11px] font-semibold text-muted-foreground">
                    {SectionIcon ? (
                      <SectionIcon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                    ) : null}
                    <span className="truncate">{section.label}</span>
                    <span className="ml-auto min-w-5 rounded-md bg-muted/50 px-1.5 py-0.5 text-right text-[10px] font-medium tabular-nums">
                      {section.notes.length}
                    </span>
                  </div>
                )}
                <div className="space-y-0.5">
                  {section.notes.map((note) => renderRow(note))}
                </div>
              </section>
            )
          })}
        </div>
      )}

      {menu &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            className="fixed z-[350] w-44 overflow-hidden rounded-xl border border-border/60 bg-card p-1 text-popover-foreground shadow-2xl"
            style={{ top: menu.top, left: menu.left }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() =>
                runNoteAction(() => props.onNavigateToNote?.(menu.note.id))
              }
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-foreground transition hover:bg-primary/10 hover:text-primary"
            >
              <Edit2 className="h-3.5 w-3.5" />
              Open
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() =>
                runNoteAction(() =>
                  props.onNavigateToNote?.(menu.note.id, { mode: 'preview' }),
                )
              }
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-foreground transition hover:bg-primary/10 hover:text-primary"
            >
              <Eye className="h-3.5 w-3.5" />
              Preview
            </button>
            {props.onDuplicateNote && (
              <button
                type="button"
                role="menuitem"
                onClick={() =>
                  runNoteAction(() =>
                    props.onDuplicateNote?.(menu.note.id, titleFor(menu.note)),
                  )
                }
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-foreground transition hover:bg-primary/10 hover:text-primary"
              >
                <Copy className="h-3.5 w-3.5" />
                Duplicate
              </button>
            )}
            {props.onMoveNote && (
              <button
                type="button"
                role="menuitem"
                onClick={() =>
                  runNoteAction(() =>
                    props.onMoveNote?.(menu.note.id, titleFor(menu.note)),
                  )
                }
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-foreground transition hover:bg-primary/10 hover:text-primary"
              >
                <Move className="h-3.5 w-3.5" />
                Move to folder
              </button>
            )}
            {props.onDeleteNote && (
              <>
                <div className="my-1 h-px bg-border/50" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runNoteAction(() =>
                      props.onDeleteNote?.(menu.note.id, titleFor(menu.note)),
                    )
                  }
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-destructive transition hover:bg-destructive/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </>
            )}
          </div>,
          document.body,
        )}
    </div>
  )
}
