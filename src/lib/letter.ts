import {newReferenceToken,prefixes} from './documentBrand'
export interface LetterDraft {
 city:string;date:string;recipient:string;subject:string;reference:string;salutation:string;body:string;closing:string;signer:string
}
export function newLetter(code='SIME'):LetterDraft{
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lome',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date())
 const day=['year','month','day'].map(key=>parts.find(p=>p.type===key)?.value).join('-')
 return {city:'Lomé',date:day,recipient:'',subject:'',reference:'CR-'+(prefixes[code]??code)+'-'+day.replace(/-/g,'')+'-'+newReferenceToken(),salutation:'Madame, Monsieur,',body:'',closing:'Veuillez agréer, Madame, Monsieur, l’expression de nos salutations distinguées.',signer:''}
}
export function letterDate(draft:LetterDraft){
 return draft.city.trim()+', le '+new Intl.DateTimeFormat('fr-FR',{timeZone:'UTC',day:'2-digit',month:'long',year:'numeric'}).format(new Date(draft.date+'T12:00:00Z'))
}
export function validateLetter(d:LetterDraft){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||!Number.isFinite(Date.parse(d.date))||new Date(d.date).toISOString().slice(0,10)!==d.date)throw new Error('Date du courrier invalide.')
 if(!d.city.trim()||!d.recipient.trim()||!d.subject.trim()||!d.body.trim())throw new Error('Renseignez la ville, le destinataire, l’objet et le corps du courrier.')
 const limits:{[K in Exclude<keyof LetterDraft,'date'>]:number}={city:80,recipient:350,subject:250,reference:100,salutation:200,body:18000,closing:600,signer:200}
 for(const key of Object.keys(limits) as (keyof typeof limits)[])if(d[key].length>limits[key])throw new Error('Un champ du courrier est trop long.')
 return d
}
export const letterFilename=(d:LetterDraft)=>'COURRIER-'+(d.reference.trim()||d.date).replace(/[^a-zA-Z0-9_.-]/g,'_')
