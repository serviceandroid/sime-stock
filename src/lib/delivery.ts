import {newReferenceToken,prefixes} from './documentBrand'
import {newProforma,validateProforma,type ProformaDraft} from './proforma'
export type DeliveryLine={description:string;unit:string;quantity:number}
export type DeliveryDraft={reference:string;date:string;customer:string;title:string;address:string;orderReference:string;deliveredBy:string;receivedBy:string;notes:string;lines:DeliveryLine[]}
export type DeliveryStatus='Émis'|'Livré'|'Annulé'
export function deliveryReference(code:string,date:string){return 'BL-'+(prefixes[code]??code)+'-'+date.replace(/-/g,'')+'-'+newReferenceToken()}
export function newDelivery(code:string):DeliveryDraft{
 const date=newProforma().date
 return {reference:deliveryReference(code,date),date,customer:'',title:'Bordereau de livraison',address:'',orderReference:'',deliveredBy:'',receivedBy:'',notes:'',lines:[{description:'',unit:'unité',quantity:1}]}
}
export function deliveryAsDocument(d:DeliveryDraft):ProformaDraft {
 return {...newProforma(),title:d.title,customer:d.customer,date:d.date,reference:d.reference,notes:d.notes,lines:d.lines.map(l=>({...l,unitPrice:0})),includeImages:false}
}
export function validateDelivery(d:DeliveryDraft){
 validateProforma(deliveryAsDocument(d))
 for(const [value,max,label,required] of [[d.reference,60,'Référence',true],[d.address,300,'Adresse de livraison',false],[d.orderReference,120,'Référence liée',false],[d.deliveredBy,160,'Remis par',true],[d.receivedBy,160,'Réceptionnaire',false]] as const){
  if(typeof value!=='string'||value.length>max||(required&&!value.trim()))throw new Error(label+' : renseignez une valeur valide.')
 }
}
export function deliveryStatusLabel(status?:DeliveryStatus){return status==='Livré'?'LIVRAISON CONFIRMÉE':status==='Émis'?'BORDEREAU ÉMIS':status==='Annulé'?'ANNULÉ':'BROUILLON'}
