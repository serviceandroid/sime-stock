import {supabase} from './supabase'
import type {EntityDraft} from './adminEntities'
import type {DocumentBrand} from './documentBrand'
import {validateReceipt,type ReceiptDraft} from './receipt'
export type ReceiptItem={id:string;reference:string;entity_code:string;customer:string;document_date:string;amount:number;status:'Émis'|'Annulé';cancellation_reason:string|null}
export type SavedReceipt=ReceiptItem & {snapshot:{entity:EntityDraft;brand:DocumentBrand;draft:ReceiptDraft}}
export async function listReceipts(page=1,search=''){
 let query=supabase.from('admin_receipts').select('id,reference,entity_code,customer,document_date,amount,status,cancellation_reason',{count:'exact'}).order('created_at',{ascending:false}).order('id',{ascending:true})
 if(search.trim())query=query.ilike('search_text','%'+search.trim().slice(0,180).replace(/[\\%_]/g,'\\$&')+'%')
 const {data,error,count}=await query.range((page-1)*20,page*20-1)
 if(error)throw new Error('Historique des reçus indisponible : '+error.message)
 return {items:(data??[]) as ReceiptItem[],total:count??0}
}
export async function issueReceipt(entity:EntityDraft,brand:DocumentBrand,draft:ReceiptDraft){
 validateReceipt(draft)
 const snapshot=JSON.parse(JSON.stringify({entity,brand,draft}))
 const {data,error}=await supabase.from('admin_receipts').insert({entity_code:entity.code,reference:draft.reference,amount:draft.amount,snapshot}).select('id,reference,entity_code,customer,document_date,amount,status,cancellation_reason,snapshot').single()
 if(error?.code==='23505')throw new Error('Cette référence est déjà enregistrée. Retrouvez le reçu dans l’historique.')
 if(error||!data)throw new Error(error?.message??'Émission impossible.')
 return data as SavedReceipt
}
export async function readReceipt(id:string){
 const {data,error}=await supabase.from('admin_receipts').select('id,reference,entity_code,customer,document_date,amount,status,cancellation_reason,snapshot').eq('id',id).single()
 if(error||!data)throw new Error('Reçu indisponible.')
 const record=data as SavedReceipt
 if(validateReceipt(record.snapshot.draft).amount!==Number(record.amount))throw new Error('Montant du reçu incohérent.')
 return record
}
export async function cancelReceipt(id:string,reason:string){
 const text=reason.trim()
 if(!text||text.length>300)throw new Error('Motif d’annulation obligatoire (300 caractères maximum).')
 const {data,error}=await supabase.from('admin_receipts').update({status:'Annulé',cancellation_reason:text}).eq('id',id).eq('status','Émis').select('id').maybeSingle()
 if(error||!data)throw new Error(error?.message??'Reçu déjà annulé ou inaccessible.')
}
