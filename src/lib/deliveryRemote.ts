import {supabase} from './supabase'
import type {EntityDraft} from './adminEntities'
import type {DocumentBrand} from './documentBrand'
import {validateDelivery,type DeliveryDraft,type DeliveryStatus} from './delivery'
export type DeliveryItem={id:string;entity_code:string;reference:string;customer:string;document_date:string;status:DeliveryStatus;cancellation_reason:string|null}
export type SavedDelivery=DeliveryItem & {snapshot:{entity:EntityDraft;brand:DocumentBrand;draft:DeliveryDraft}}
const fields='id,entity_code,reference,customer,document_date,status,cancellation_reason'
export async function listDeliveries(page=1,search=''){
 let q=supabase.from('admin_deliveries').select(fields,{count:'exact'}).order('created_at',{ascending:false}).order('id',{ascending:true})
 if(search.trim())q=q.ilike('search_text','%'+search.trim().slice(0,180).replace(/[\\%_]/g,'\\$&')+'%')
 const {data,error,count}=await q.range((page-1)*20,page*20-1)
 if(error)throw new Error('Historique indisponible : '+error.message)
 return {items:(data??[]) as DeliveryItem[],total:count??0}
}
export async function issueDelivery(entity:EntityDraft,brand:DocumentBrand,draft:DeliveryDraft){
 validateDelivery(draft)
 const snapshot=JSON.parse(JSON.stringify({entity,brand,draft}))
 const {data,error}=await supabase.from('admin_deliveries').insert({entity_code:entity.code,reference:draft.reference,snapshot}).select(`${fields},snapshot` as const).single()
 if(error?.code==='23505')throw new Error('Référence déjà enregistrée. Consultez l’historique.')
 if(error||!data)throw new Error(error?.message??'Émission impossible.')
 return data as SavedDelivery
}
export async function readDelivery(id:string){
 const {data,error}=await supabase.from('admin_deliveries').select(`${fields},snapshot` as const).eq('id',id).single()
 if(error||!data)throw new Error('Bordereau indisponible.')
 const record=data as SavedDelivery
 validateDelivery(record.snapshot.draft)
 return record
}
export async function updateDeliveryStatus(record:DeliveryItem,status:'Livré'|'Annulé',reason=''){
 if(record.status==='Annulé'||(status==='Livré'&&record.status!=='Émis'))throw new Error('Transition non autorisée.')
 if(status==='Annulé'&&(!reason.trim()||reason.trim().length>300))throw new Error('Motif d’annulation obligatoire (300 caractères maximum).')
 const payload=status==='Annulé'?{status,cancellation_reason:reason.trim()}:{status}
 const {data,error}=await supabase.from('admin_deliveries').update(payload).eq('id',record.id).eq('status',record.status).select(fields).maybeSingle()
 if(error||!data)throw new Error(error?.message??'Bordereau modifié ailleurs. Rouvrez-le.')
 return data as DeliveryItem
}
