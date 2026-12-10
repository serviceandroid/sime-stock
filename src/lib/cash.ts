export type CashKind='entry'|'expense'|'transfer'|'loan'|'advance'|'refund'
export const cashKinds:Record<CashKind,string>={entry:'Entrée de fonds',expense:'Dépense',transfer:'Transfert interne',loan:'Prêt inter-entités',advance:'Avance remboursable',refund:'Remboursement'}
export type CashDraft={reference:string;kind:CashKind;source:string;destination:string;amount:number;date:string;reason:string;sender:string;receiver:string;evidence:string;parent:string}
export type CashAccount={id:string;entity_code:string;name:string;validation_threshold:number|null;total_in:number;total_out:number;balance:number}
export type CashMove={id:string;reference:string;kind:CashKind;source_id:string|null;destination_id:string|null;amount:number;movement_date:string;reason:string;sender:string;receiver:string;evidence:string;parent_id:string|null;status:'pending'|'posted'|'rejected';requires_second_approval:boolean;created_by:string;created_at:string;decided_by:string|null;decided_at:string|null;confirmation:string|null}
export type CashDebt={id:string;reference:string;kind:'loan'|'advance'|'expense'|'transfer';source_id:string;destination_id:string|null;receiver:string;reason:string;movement_date:string;amount:number;repaid:number;remaining:number}
export function newCashDraft():CashDraft{
 const d=new Date();const date=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
 return {reference:'CA-'+date.replace(/-/g,'')+'-'+crypto.randomUUID().slice(0,18).toUpperCase(),kind:'entry',source:'',destination:'',amount:0,date,reason:'',sender:'',receiver:'',evidence:'',parent:''}
}
export function validateCash(d:CashDraft){
 if(!Object.prototype.hasOwnProperty.call(cashKinds,d.kind))throw new Error('Type de mouvement invalide.')
 if(!Number.isSafeInteger(d.amount)||d.amount<1||d.amount>1e12)throw new Error('Montant entier positif requis.')
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||!Number.isFinite(Date.parse(d.date)))throw new Error('Date obligatoire.')
 for(const [text,max] of [[d.reason,500],[d.sender,160],[d.receiver,160],[d.evidence,1000]] as const)if(!text.trim()||text.trim().length>max)throw new Error('Motif, émetteur, bénéficiaire et preuve écrite obligatoires.')
 if(d.kind==='refund'){if(!d.parent)throw new Error('Sélectionner la sortie d’origine.')}
 else if(d.kind==='entry'){if(!d.destination)throw new Error('Choisir la caisse créditée.')}
 else if(!d.source||(['loan','transfer'].includes(d.kind)&&(!d.destination||d.source===d.destination)))throw new Error('Choisir les caisses concernées, distinctes pour un transfert.')
 return d
}
export const fcfa=(amount:number)=>new Intl.NumberFormat('fr-FR').format(amount)+' F CFA'
