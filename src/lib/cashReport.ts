export type ReportSummary={code:string|null;name:string;opening:number;inflow:number;outflow:number;closing:number;current_balance:number;expenses:number;expense_refunds:number;loans_issued:number;advances_issued:number;loan_refunds:number;receivable:number;payable:number;pending_count:number}
export type ReportDay={day:string;inflow:number;outflow:number;balance:number}
export type ReportCheck={account_id:string;entity_code:string;account_name:string;current_balance:number;count_id:string|null;created_at:string|null;recorded_balance:number|null;counted_balance:number|null;difference:number|null;counted_by:string|null;observation:string|null}
export type CashReport={from:string;to:string;entity:string|null;generated_at:string;summary:ReportSummary;entities:ReportSummary[];trend:ReportDay[];checks:ReportCheck[]}
export function todayTogo(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
export function validatePeriod(from:string,to:string,today=todayTogo()){
 for(const d of [from,to])if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)throw new Error('Date invalide.')
 if(from>to||to>today||Date.parse(to)-Date.parse(from)>365*86400000)throw new Error('Choisissez une période de 366 jours maximum, sans date future.')
}
export const reportMetrics=[
 ['opening','Solde début de période'],['inflow','Entrées du périmètre'],['outflow','Sorties du périmètre'],['closing','Solde fin de période'],['current_balance','Solde confirmé actuel'],['expenses','Dépenses brutes'],['expense_refunds','Restitutions de dépenses'],['loans_issued','Prêts accordés'],['advances_issued','Avances accordées'],['loan_refunds','Remboursements reçus (prêts/avances)'],['receivable','Prêts/avances restant à récupérer en fin de période'],['payable','Prêts inter-entités restant à rembourser en fin de période'],['pending_count','Mouvements en attente (nombre)']
] as const
export function validateReport(value:CashReport){
 const integer=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)
 if(!value||!value.summary||!Array.isArray(value.entities)||!Array.isArray(value.trend)||!Array.isArray(value.checks))throw new Error('Rapport incomplet.')
 for(const s of [value.summary,...value.entities]){
  for(const [key] of reportMetrics)if(!integer(s[key]))throw new Error('Montant du rapport hors limites ou invalide.')
  if(s.opening+s.inflow-s.outflow!==s.closing)throw new Error('Solde de clôture incohérent.')
 }
 for(const d of value.trend)if(!integer(d.inflow)||!integer(d.outflow)||!integer(d.balance))throw new Error('Série invalide.')
 const final=value.trend[value.trend.length-1]
 if(!final||final.balance!==value.summary.closing)throw new Error('Évolution du solde incohérente.')
 for(const c of value.checks)if(!integer(c.current_balance)||[c.recorded_balance,c.counted_balance,c.difference].some(n=>n!==null&&!integer(n)))throw new Error('Rapprochement invalide.')
 return value
}
export const reportNotes=[
 'Les flux du périmètre excluent les transferts entre caisses de ce périmètre ; au global, seuls les flux avec l’extérieur modifient la trésorerie.',
 'Les prêts inter-entités sont suivis en volume et en restant dû, même si leur effet global sur la trésorerie est nul. Le restant à récupérer n’est pas du disponible.',
 'Les mouvements confirmés sont classés par date effective. Les opérations en attente sont exclues des montants.',
 'Les rapprochements montrent le dernier constat disponible à la date de génération, pas un comptage en temps réel. Les écarts historiques ne sont pas additionnés.',
 'Rapport administratif de trésorerie, non assimilable à un bilan comptable ou fiscal.'
]
