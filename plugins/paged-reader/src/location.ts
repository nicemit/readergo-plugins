import type { PluginContext } from '@readergo/plugin-sdk'
import type { PagedFit, PagedLocation } from './types'

export const LOCATION_NS = 'document-location'
export const USER_STATE_CAPABILITY_ID = 'user-state'

type UserStateCapability = {
  get(namespace: string, key: string): Promise<unknown | null>
  set(namespace: string, key: string, value: unknown): Promise<void>
}

export type PagedLocationNote = {
  id?: string | null
  spaceId?: string | null
}

export function locationKey(note: PagedLocationNote | null | undefined): string | null {
  if (!note?.id) return null
  return `${note.spaceId || 'space'}:${note.id}`
}

export async function readLocation(
  context: PluginContext | null,
  note: PagedLocationNote | null | undefined,
): Promise<PagedLocation> {
  const key = locationKey(note)
  if (!key || !context) return { page: 0 }
  const store = await context.getCapability<UserStateCapability>(USER_STATE_CAPABILITY_ID)
  const saved = (await store?.get(LOCATION_NS, key)) as PagedLocation | null
  const page = saved?.page
  const fit = saved?.fit === 'page' || saved?.fit === 'width' ? saved.fit : undefined
  return { page: typeof page === 'number' && page >= 0 ? page : 0, fit }
}

export async function writeLocation(
  context: PluginContext | null,
  note: PagedLocationNote | null | undefined,
  page: number,
  fit?: PagedFit,
): Promise<void> {
  const key = locationKey(note)
  if (!key || !context) return
  const store = await context.getCapability<UserStateCapability>(USER_STATE_CAPABILITY_ID)
  const next: PagedLocation = { page }
  if (fit) next.fit = fit
  await store?.set(LOCATION_NS, key, next)
}
