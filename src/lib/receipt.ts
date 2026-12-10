import {newReferenceToken,prefixes} from './documentBrand'
export const paymentMethods=['Espèces','Virement bancaire','Chèque','Mobile Money','Carte bancaire','Autre'] as const
export type PaymentMethod=typeof paymentMethods[number]
export type ReceiptDraft={reference:string;date:string;customer:string;reason:string;amount:number;method:PaymentMethod;paymentReference:string;receivedBy:string;notes:string}
export function receiptReference(code:string,date:string) {return 'RC-'+(prefixes[code]??code)+'-'+date.replace(/-/g,'')+'-'+newReferenceToken()}
export function newReceipt(code:string):ReceiptDraft {
  const now=new Date(),date=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
  return {reference:receiptReference(code,date),date,customer:'',reason:'',amount:0,method:'Espèces',paymentReference:'',receivedBy:'',notes:''}
}
const small=['zéro','un','deux','trois','quatre','cinq','six','sept','huit','neuf','dix','onze','douze','treize','quatorze','quinze','seize']
function below100(n:number):string {
 if(n<17)return small[n]!
 if(n<20)return 'dix-'+small[n-10]
 if(n<70){const t=['','','vingt','trente','quarante','cinquante','soixante'][Math.floor(n/10)]!;const u=n%10;return t+(u===0?'':u===1?' et un':'-'+small[u])}
 if(n<80)return 'soixante'+(n===71?' et onze':'-'+below100(n-60))
 return 'quatre-vingt'+(n===80?'s':'-'+below100(n-80))
}
function below1000(n:number,terminal=true):string {
 if(n<100)return n===80&&!terminal?'quatre-vingt':below100(n)
 const h=Math.floor(n/100),r=n%100
 return (h===1?'cent':small[h]+' cent'+(!r&&terminal?'s':''))+(r?' '+below1000(r,terminal):'')
}
export function amountInWords(n:number):string {
 if(!Number.isSafeInteger(n)||n<0||n>999999999)throw new Error('Montant invalide.')
 if(n===0)return 'Zéro franc CFA'
 const parts:string[]=[]
 const millions=Math.floor(n/1000000),thousands=Math.floor(n/1000)%1000,rest=n%1000
 if(millions)parts.push(below1000(millions)+' million'+(millions>1?'s':''))
 if(thousands)parts.push(thousands===1?'mille':below1000(thousands,false)+' mille')
 if(rest)parts.push(below1000(rest))
 const text=parts.join(' ')
 return text[0]!.toUpperCase()+text.slice(1)+(n===1?' franc CFA':n%1000000===0?' de francs CFA':' francs CFA')
}
export function validateReceipt(d:ReceiptDraft) {
 for(const [value,max,label,required] of [[d.customer,300,'Client',true],[d.reason,300,'Motif',true],[d.reference,60,'Référence',true],[d.receivedBy,160,'Réceptionnaire',true],[d.paymentReference,120,'Référence de paiement',false],[d.notes,500,'Observations',false]] as const) {
   if(typeof value!=='string'||value.length>max||(required&&!value.trim()))throw new Error(label+' : renseignez une valeur valide.')
 }
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||!Number.isFinite(Date.parse(d.date))||new Date(d.date).toISOString().slice(0,10)!==d.date)throw new Error('Date invalide.')
 if(!Number.isSafeInteger(d.amount)||d.amount<=0||d.amount>999999999)throw new Error('Montant reçu : entier positif de 1 à 999 999 999 FCFA.')
 if(!paymentMethods.includes(d.method))throw new Error('Mode de paiement invalide.')
 return {amount:d.amount,words:amountInWords(d.amount)}
}
