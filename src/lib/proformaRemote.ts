import { supabase } from './supabase'
import { type SavedProforma, type BillingStatus, type DocumentKind } from './proformaHistory'
import { validateInvoice,invoiceStatuses } from './invoice'
import { statuses } from './proformaHistory'
import { validateProforma } from './proforma'

export type HistoryItem = {id:string; reference:string; entity_name:string; customer:string; document_date:string; status:BillingStatus; purchase_order?:string; total:number; updated_at:string}
export const historyPageSize=20
const table=(kind:DocumentKind)=>kind==='invoice'?'admin_invoices':'admin_proformas'
const fields='id,reference,entity_name,customer,document_date,status,total,updated_at'
export async function listRemoteHistory(page=1,search='',status='',kind:DocumentKind='proforma') {
  let request=supabase.from(table(kind)).select(kind==='invoice'?'id,reference,entity_name,customer,document_date,status,total,updated_at,purchase_order':fields,{count:'exact'}).order('updated_at',{ascending:false}).order('id',{ascending:true})
  if(search.trim()) request=request.ilike('search_text','%'+search.trim().slice(0,180).replace(/[\\%_]/g,'\\$&')+'%')
  if(status) request=request.eq('status',status)
  const {data,error,count}=await request.range((page-1)*historyPageSize,page*historyPageSize-1)
  if(error) throw new Error('Historique partagé indisponible : '+error.message)
  return {items:(data??[]) as unknown as HistoryItem[],total:count??0}
}
export async function readRemoteDocument(id:string,kind:DocumentKind='proforma'):Promise<SavedProforma> {
  const {data,error}=await supabase.from(table(kind)).select('id,status,total,snapshot,updated_at').eq('id',id).single()
  if(error||!data) throw new Error('Document indisponible. Actualisez l’historique.')
  const saved={...data.snapshot,id:data.id,status:data.status,total:Number(data.total),updatedAt:data.updated_at} as SavedProforma
  const allowed:readonly string[]=kind==='invoice'?invoiceStatuses:statuses
  if(!allowed.includes(saved.status))throw new Error('Statut du document incohérent.')
  if((kind==='invoice'?validateInvoice(saved.draft):validateProforma(saved.draft)).total!==saved.total) throw new Error('Le document enregistré présente un montant incohérent.')
  return saved
}
export async function saveRemoteDocument(record:SavedProforma,expectedUpdatedAt:string|null,kind:DocumentKind='proforma'):Promise<string> {
  const total=(kind==='invoice'?validateInvoice(record.draft):validateProforma(record.draft)).total
  const allowed:readonly string[]=kind==='invoice'?invoiceStatuses:statuses
  if(!allowed.includes(record.status))throw new Error('Statut invalide pour ce document.')
  const snapshot={entity:record.entity,brand:record.brand,draft:record.draft}
  if(new TextEncoder().encode(JSON.stringify(snapshot)).length>13500000) throw new Error('Document trop volumineux : réduisez les visuels avant de sauvegarder.')
  const payload={status:record.status,total,snapshot}
  const request=expectedUpdatedAt
    ? supabase.from(table(kind)).update(payload).eq('id',record.id).eq('updated_at',expectedUpdatedAt)
    : supabase.from(table(kind)).insert({...payload,id:record.id,entity_code:record.entity.code,reference:record.draft.reference})
  const {data,error}=await request.select('updated_at').maybeSingle()
  if(error?.code==='23505') throw new Error('Cette référence existe déjà. Actualisez l’historique ; aucun document n’a été écrasé.')
  if(error) throw new Error('Enregistrement impossible : '+error.message)
  if(!data) throw new Error('Document modifié sur un autre poste ou devenu inaccessible. Rouvrez-le avant de réessayer.')
  return data.updated_at as string
}
