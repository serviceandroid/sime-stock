import type { EntityDraft } from './adminEntities'
import type { DocumentBrand } from './documentBrand'
import { validateProforma, type ProformaDraft } from './proforma'

export const statuses = ['Brouillon', 'Envoyée', 'En attente', 'Acceptée', 'Refusée', 'Annulée'] as const
export type ProformaStatus = typeof statuses[number]
export interface SavedProforma {
  id: string
  entity: EntityDraft
  brand?: DocumentBrand
  draft: ProformaDraft
  status: ProformaStatus
  total: number
  updatedAt: string
}
export function saveSnapshot(records: SavedProforma[], entity: EntityDraft, brand: DocumentBrand | undefined, draft: ProformaDraft, status: ProformaStatus, editingId: string | null): SavedProforma {
  const { total } = validateProforma(draft)
  if (!draft.reference.trim()) throw new Error('La référence est obligatoire.')
  if (records.some(r => r.id !== editingId && r.draft.reference.trim().toUpperCase() === draft.reference.trim().toUpperCase())) throw new Error('Cette référence existe déjà dans cet historique.')
  // JSON clone: capture des prix, images et identité à la date de sauvegarde, sans proxy Vue.
  return JSON.parse(JSON.stringify({ id:editingId ?? crypto.randomUUID(), entity, brand, draft, status, total, updatedAt:new Date().toISOString() })) as SavedProforma
}
const key = (scope: string) => 'sime-v2-demo-proformas-v1:' + scope
export function loadHistory(scope: string, storage: Storage = localStorage): SavedProforma[] {
  const value = JSON.parse(storage.getItem(key(scope)) ?? '[]')
  if (!Array.isArray(value)) throw new Error('Historique local illisible.')
  return value as SavedProforma[]
}
export function persistHistory(scope: string, records: SavedProforma[], storage: Storage = localStorage) {
  try { storage.setItem(key(scope), JSON.stringify(records)) }
  catch { throw new Error('Espace local insuffisant ou indisponible. Le document reste ouvert ; exportez votre PDF ou réduisez les visuels.') }
}
