import {cashKinds,fcfa,type CashMove} from './cash'
import {newProforma,type ProformaDraft} from './proforma'
export const proofCategories={justificatif:'Justificatif',signature_emetteur:'Preuve signée de l’émetteur',signature_receptionnaire:'Preuve signée du réceptionnaire',fiche_signee:'Fiche signée par les parties'} as const
export type ProofCategory=keyof typeof proofCategories
export type CashProof={id:string;movement_id:string;category:ProofCategory;file_name:string;mime_type:string;file_size:number;created_by:string;created_at:string}
export type CashCount={id:string;account_id:string;recorded_balance:number;counted_balance:number;difference:number;counted_by:string;observation:string;created_by:string;created_at:string}
export const proofLimit=2*1024*1024
export async function encodeCashProof(file:File){
 if(!['application/pdf','image/png','image/jpeg'].includes(file.type)||file.size<1||file.size>proofLimit)throw new Error('PDF, PNG ou JPEG de 2 Mio maximum.')
 const bytes=new Uint8Array(await file.arrayBuffer())
 let raw=''
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return btoa(raw)
}
export function validateCount(expected:number,counted:number,person:string,note:string){
 if(!Number.isSafeInteger(expected)||!Number.isSafeInteger(counted)||counted<0||counted>1e15)throw new Error('Montant entier positif ou nul requis.')
 if(!person.trim()||person.trim().length>160||note.length>1000)throw new Error('Nom du responsable obligatoire et observation limitée à 1 000 caractères.')
 if(expected!==counted&&!note.trim())throw new Error('Expliquez l’écart constaté.')
}
export type CashSheet={move:CashMove;source:string;destination:string;originReference?:string}
export function cashSheetStatus(sheet:CashSheet){return sheet.move.status==='posted'?'MOUVEMENT CONFIRMÉ':sheet.move.status==='rejected'?'MOUVEMENT REFUSÉ':'EN ATTENTE DE CONFIRMATION'}
export function cashSheetDocument(s:CashSheet):ProformaDraft{
 return {...newProforma(),title:s.move.source_id?'Fiche de sortie de caisse':'Fiche d’entrée de caisse',customer:s.move.receiver,date:s.move.movement_date,reference:s.move.reference,lines:[{description:'Mouvement de caisse',unit:'unité',quantity:1,unitPrice:0}],includeImages:false}
}
export function cashSheetFields(s:CashSheet):[string,string][]{
 const m=s.move
 return [['Nature',cashKinds[m.kind]],['Caisse débitée',s.source],['Caisse créditée',s.destination],['MONTANT',fcfa(m.amount)],['Motif',m.reason],['Émetteur',m.sender],['Réceptionnaire',m.receiver],['Justificatif déclaré',m.evidence],...(m.parent_id?[['Sortie initiale',s.originReference??m.parent_id] as [string,string]]:[]),['Statut',cashSheetStatus(s)],...(m.confirmation?[['Confirmation / refus',m.confirmation] as [string,string]]:[]),...(m.decided_at?[['Décision enregistrée le',new Date(m.decided_at).toLocaleString('fr-FR',{timeZone:'Africa/Lome'})] as [string,string]]:[])]
}
export function decodeProof(hex:string,mime:string){
 if(!/^\\x(?:[0-9a-f]{2})+$/i.test(hex)||hex.length>proofLimit*2+2)throw new Error('Pièce illisible.')
 const data=new Uint8Array((hex.length-2)/2)
 for(let i=0;i<data.length;i++)data[i]=parseInt(hex.slice(i*2+2,i*2+4),16)
 return new Blob([data],{type:mime})
}
