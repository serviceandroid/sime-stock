import {draftReference} from './documentBrand'
import {validateProforma,type ProformaDraft} from './proforma'

export const invoiceStatuses=['Brouillon','Émise','En attente','Payée','Annulée'] as const
export type InvoiceStatus=typeof invoiceStatuses[number]
export function invoiceReference(code:string,date:string,token:string){
 return draftReference(code,date,token).replace(/^PF-/,'FAC-')
}
export function validateInvoice(draft:ProformaDraft){
 const total=validateProforma(draft)
 if(!draft.reference.trim())throw new Error('Le numéro de facture est obligatoire.')
 const bc=draft.purchaseOrder??''
 if(typeof bc!=='string'||bc.length>100||/[\x00-\x1f\x7f]/.test(bc))throw new Error('BC invalide (100 caractères, sur une seule ligne).')
 return total
}
export function invoiceExportStatus(status:InvoiceStatus){
 return status==='Brouillon'?'BROUILLON':status==='Annulée'?'ANNULÉE':''
}
