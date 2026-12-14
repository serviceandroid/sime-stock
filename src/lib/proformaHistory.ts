import type { EntityDraft } from './adminEntities'
import type { DocumentBrand } from './documentBrand'
import { validateInvoice,invoiceStatuses,type InvoiceStatus } from './invoice'
import { validateProforma, type ProformaDraft } from './proforma'

export const statuses = ['Brouillon', 'Envoyée', 'En attente', 'Acceptée', 'Refusée', 'Annulée'] as const
export type ProformaStatus = typeof statuses[number]
export type DocumentKind = 'proforma' | 'invoice'
export type BillingStatus=ProformaStatus|InvoiceStatus
export interface SavedProforma {
  id: string
  entity: EntityDraft
  brand?: DocumentBrand
  draft: ProformaDraft
  status: BillingStatus
  total: number
  updatedAt: string
}
export function saveSnapshot(records: SavedProforma[], entity: EntityDraft, brand: DocumentBrand | undefined, draft: ProformaDraft, status: BillingStatus, editingId: string | null, kind:DocumentKind='proforma'): SavedProforma {
  const { total } = kind==='invoice'?validateInvoice(draft):validateProforma(draft)
  const allowed:readonly string[]=kind==='invoice'?invoiceStatuses:statuses
  if(!allowed.includes(status))throw new Error('Statut invalide pour ce document.')
  if (!draft.reference.trim()) throw new Error('La référence est obligatoire.')
  if (records.some(r => r.id !== editingId && r.draft.reference.trim().toUpperCase() === draft.reference.trim().toUpperCase())) throw new Error('Cette référence existe déjà dans cet historique.')
  // JSON clone: capture des prix, images et identité à la date de sauvegarde, sans proxy Vue.
  return JSON.parse(JSON.stringify({ id:editingId ?? crypto.randomUUID(), entity, brand, draft, status, total, updatedAt:new Date().toISOString() })) as SavedProforma
}
const key = (scope: string,kind:DocumentKind) => (kind==='invoice'?'sime-v2-demo-invoices-v1:':'sime-v2-demo-proformas-v1:') + scope
export function loadHistory(scope: string, storage: Storage = localStorage,kind:DocumentKind='proforma'): SavedProforma[] {
  const value = JSON.parse(storage.getItem(key(scope,kind)) ?? '[]')
  if (!Array.isArray(value)) throw new Error('Historique local illisible.')
  return value as SavedProforma[]
}
export function persistHistory(scope: string, records: SavedProforma[], storage: Storage = localStorage,kind:DocumentKind='proforma') {
  try { storage.setItem(key(scope,kind), JSON.stringify(records)) }
  catch { throw new Error('Espace local insuffisant ou indisponible. Le document reste ouvert ; exportez votre PDF ou réduisez les visuels.') }
}
