import {supabase} from './supabase'
import {encodeCashProof,decodeProof,validateCount,type CashProof,type ProofCategory,type CashCount} from './cashProof'
import type {CashMove} from './cash'
export async function listCashProofs(id:string){
 const {data,error}=await supabase.from('admin_cash_proofs').select('id,movement_id,category,file_name,mime_type,file_size,created_by,created_at').eq('movement_id',id).order('created_at')
 if(error)throw new Error(error.message)
 return (data??[]) as CashProof[]
}
export async function addCashProof(id:string,category:ProofCategory,file:File){
 const base64=await encodeCashProof(file)
 const {error}=await supabase.rpc('admin_cash_add_proof',{p_movement:id,p_category:category,p_name:file.name,p_mime:file.type,p_base64:base64})
 if(error)throw new Error(error.message)
}
export async function downloadCashProof(proof:CashProof){
 const {data,error}=await supabase.from('admin_cash_proofs').select('content,mime_type,file_name').eq('id',proof.id).single()
 if(error||!data)throw new Error(error?.message??'Pièce inaccessible.')
 const url=URL.createObjectURL(decodeProof(data.content,data.mime_type))
 const a=document.createElement('a');a.href=url;a.download=data.file_name.replace(/[\\/:*?"<>|]/g,'_');document.body.appendChild(a)
 try{a.click()}finally{a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000)}
}
export async function currentCashMove(id:string){
 const {data,error}=await supabase.from('admin_cash_moves').select('*').eq('id',id).single()
 if(error||!data)throw new Error(error?.message??'Mouvement inaccessible.')
 return data as CashMove
}
export async function listCashCounts(account:string,page:number){
 const {data,error,count}=await supabase.from('admin_cash_counts').select('*',{count:'exact'}).eq('account_id',account).order('created_at',{ascending:false}).order('id').range((page-1)*20,page*20-1)
 if(error)throw new Error(error.message)
 return {items:(data??[]) as CashCount[],total:count??0}
}
export async function recordCashCount(account:string,expected:number,counted:number,person:string,note:string){
 validateCount(expected,counted,person,note)
 const {error}=await supabase.rpc('admin_cash_record_count',{p_account:account,p_expected:expected,p_counted:counted,p_counted_by:person,p_observation:note})
 if(error)throw new Error(error.message)
}
