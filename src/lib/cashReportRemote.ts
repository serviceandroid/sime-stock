import {supabase} from './supabase'
import {validatePeriod,validateReport,type CashReport} from './cashReport'
export async function getCashReport(from:string,to:string,entity:string|null){
 validatePeriod(from,to)
 const {data,error}=await supabase.rpc('admin_cash_report',{p_from:from,p_to:to,p_entity:entity})
 if(error)throw new Error(error.message)
 return validateReport(data as CashReport)
}
