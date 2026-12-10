import {supabase} from './supabase'
import {validateCash,type CashDraft,type CashAccount,type CashMove,type CashDebt} from './cash'
export async function cashAccounts(){
 const {data,error}=await supabase.from('admin_cash_balances').select('*').order('entity_code').order('name')
 if(error)throw new Error(error.message)
 return (data??[]) as CashAccount[]
}
export async function addCashAccount(entity_code:string,name:string,validation_threshold:number|null){
 const {error}=await supabase.from('admin_cash_accounts').insert({entity_code,name:name.trim(),validation_threshold})
 if(error)throw new Error(error.message)
}
export async function changeCashThreshold(id:string,validation_threshold:number|null){
 const {error}=await supabase.from('admin_cash_accounts').update({validation_threshold}).eq('id',id)
 if(error)throw new Error(error.message)
}
export async function cashJournal(page:number,account:string,status:string){
 let q=supabase.from('admin_cash_moves').select('*',{count:'exact'}).order('created_at',{ascending:false}).order('id')
 if(account){if(!/^[0-9a-f-]{36}$/i.test(account))throw new Error('Caisse invalide.');q=q.or('source_id.eq.'+account+',destination_id.eq.'+account)}
 if(status)q=q.eq('status',status)
 const {data,error,count}=await q.range((page-1)*20,page*20-1)
 if(error)throw new Error(error.message)
 return {items:(data??[]) as CashMove[],total:count??0}
}
export async function cashDebts(page:number,openOnly:boolean){
 let q=supabase.from('admin_cash_debts').select('*',{count:'exact'}).in('kind',['loan','advance']).order('movement_date',{ascending:false}).order('id')
 if(openOnly)q=q.gt('remaining',0)
 const {data,error,count}=await q.range((page-1)*20,page*20-1)
 if(error)throw new Error(error.message)
 return {items:(data??[]) as CashDebt[],total:count??0}
}
export async function submitCash(d:CashDraft){
 validateCash(d)
 const {data,error}=await supabase.rpc('admin_cash_submit',{p_reference:d.reference,p_kind:d.kind,p_source:['expense','advance','transfer','loan'].includes(d.kind)?d.source:null,p_destination:['entry','transfer','loan'].includes(d.kind)?d.destination:null,p_amount:d.amount,p_date:d.date,p_reason:d.reason,p_sender:d.sender,p_receiver:d.receiver,p_evidence:d.evidence,p_parent:d.kind==='refund'?d.parent:null})
 if(error)throw new Error(error.message)
 return data as string
}
export async function decideCash(id:string,accept:boolean,confirmation:string){
 if(!confirmation.trim())throw new Error('Confirmation écrite obligatoire.')
 const {error}=await supabase.rpc('admin_cash_decide',{p_id:id,p_accept:accept,p_confirmation:confirmation})
 if(error)throw new Error(error.message)
}

export async function cashRelated(m:CashMove){
 const id=m.parent_id??m.id
 const {data,error}=await supabase.from('admin_cash_debts').select('*').eq('id',id).maybeSingle()
 if(error)throw new Error(error.message)
 const {data:refunds,error:refundError}=await supabase.from('admin_cash_moves').select('id,reference,amount,status,movement_date').eq('parent_id',id).order('created_at',{ascending:false}).limit(50)
 if(refundError)throw new Error(refundError.message)
 return {origin:data as CashDebt|null,refunds:(refunds??[]) as Pick<CashMove,'id'|'reference'|'amount'|'status'|'movement_date'>[]}
}
