export type ContactIcon = 'phone' | 'mail' | 'web' | 'social' | 'facebook' | 'twitter' | 'instagram' | 'pin' | 'bank' | 'id'
export interface ContactLine { icon: ContactIcon; text: string }
export interface FooterGroup { title: string; lines: ContactLine[] }
export interface DocumentBrand { code: string; accent: string; light: string; subtitle: string; activities: string[]; logo: string | null; partnerLogo: string | null; partnerCaption?: string; showName?: boolean; footer: FooterGroup[] }
type HeaderIdentity = {code:string;name:string;logo_data:string|null}
/** Ces deux logos portent déjà le nom. L'entité reste nommée et identifiable en base. */
export function canToggleDocumentName(entity:HeaderIdentity) {
 return !!entity.logo_data && (entity.code==='SIME'||entity.code==='SUTRA')
}
export function showDocumentName(entity:HeaderIdentity,brand?:DocumentBrand) {
 if(!canToggleDocumentName(entity))return true
 if(typeof brand?.showName==='boolean')return brand.showName
 const name=entity.name.trim().replace(/\s+/g,' ').toUpperCase()
 return entity.code==='SIME'?name!=='SIME':name!=='LE SUTRA'&&name!=='SUTRA'
}
/** Retour de ligne de présentation, sans modifier le sous-titre enregistré. */
export function documentSubtitle(code:string,brand?:DocumentBrand):string {
 const subtitle=brand?.subtitle??''
 if(code!=='SUTRA')return subtitle
 const match=/^(Fourniture\s+de\s+produits,\s+matériels\s+et)\s+(équipements\s+de\s+nettoyage\s+et\s+d[’']hygiène)\s*$/i.exec(subtitle.trim())
 return match ? match.slice(1).map(line=>line!.replace(/\s+/g,' ')).join('\n') : subtitle
}
export const prefixes: Record<string, string> = { SIME: 'SIME', SUTRA: 'SUTRA', JEFFERSON: 'RJ', DOLCE_VITA: 'DV' }
export function draftReference(code: string, date: string, token: string) {
  if (!/^[A-Z0-9_-]{2,24}$/.test(code) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^[A-F0-9]{12}$/.test(token)) return ''
  return 'PF-' + (prefixes[code] ?? code) + '-' + date.replace(/-/g, '') + '-' + token
}
export function newReferenceToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), n => n.toString(16).padStart(2, '0')).join('').toUpperCase()
}
const line = (icon: ContactIcon, text: string): ContactLine => ({ icon, text })
export function defaultBrand(code: string): DocumentBrand {
  const style = ({
    SIME: ['#075581', '#EDF5F9', 'Services et fournitures professionnelles'],
    SUTRA: ['#285951', '#EDF5F1', 'Fourniture de produits, matériels et équipements de nettoyage et d’hygiène'],
    JEFFERSON: ['#74593E', '#F8F3EC', 'Appartements de haut standing'],
    DOLCE_VITA: ['#77463F', '#F8F3EC', 'Résidence · Appartements meublés'],
  } as Record<string,string[]>)[code] ?? ['#173f65','#f0f5f8','']
  return { code, accent:style[0]!, light:style[1]!, subtitle:style[2]!, activities:code === 'SIME' ? ['Immobilier','Nettoyage','Équipements','Produits d’entretien'] : [], logo:null, partnerLogo:null, footer: [
    {title:'CONTACT',lines:[line('phone',''),line('mail',''),line('web',''),line('social','')]},
    {title:'ADRESSE',lines:[line('pin','')]},
    {title:'MENTIONS',lines:[line('id',''),line('bank','')]},
  ]}
}
export const iconLabels: Record<ContactIcon,string> = {phone:'Portable',mail:'E-mail',web:'Site web',social:'Réseau social',facebook:'Facebook',twitter:'Twitter',instagram:'Instagram',pin:'Adresse',bank:'Banque',id:'Référence'}
export const iconPaths: Record<ContactIcon,string> = {
 phone:'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z M10 18h4',
 mail:'M3 5h18v14H3z M3 6l9 7 9-7',
 web:'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18 M3 12h18 M12 3c-5 4-5 14 0 18 M12 3c5 4 5 14 0 18',
 social:'M9 15l6-6 M6 16l-1 1a4 4 0 0 0 6 6l4-4a4 4 0 0 0 0-6 M18 8l1-1a4 4 0 0 0-6-6l-4 4a4 4 0 0 0 0 6',
 facebook:'M14 22v-9h3l.5-4H14V6.5c0-1 .4-1.5 1.5-1.5H18V2.4C17 2.1 15.8 2 14.5 2 11 2 9 4 9 7v2H6v4h3v9z',
 twitter:'M22 5.9c-.7.3-1.4.5-2.2.6.8-.5 1.4-1.2 1.7-2.1-.7.4-1.6.7-2.5.9C16 2 10.6 4.8 11.4 9.1 7.7 9 4.6 7.2 2.5 4.5 1.3 6.5 2 9 4 10.4c-.7 0-1.3-.2-1.9-.5 0 2 1.4 3.7 3.3 4.1-.6.2-1.2.2-1.8.1.6 1.8 2.2 3 4 3.1-1.8 1.4-4 2-6 1.8 2 1.3 4.3 2 6.7 2 8 0 12.4-6.7 12.4-12.4v-.5c.8-.6 1.5-1.3 2-2.1z',
 instagram:'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8 M17.5 6.5h.1',
 pin:'M12 22s8-8 8-13a8 8 0 1 0-16 0c0 5 8 13 8 13z M12 6a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
 bank:'M3 8l9-5 9 5H3z M5 10v8 M10 10v8 M14 10v8 M19 10v8 M3 21h18',
 id:'M3 5h18v14H3z M6 9h5 M6 13h5 M14 9h4 M14 13h4',
}

/** Reconnaît aussi les anciens fichiers d'identité utilisant l'icône sociale générique. */
export function resolveContactIcon(entry: ContactLine): ContactIcon {
  if (entry.icon !== 'social') return entry.icon
  const value = entry.text.toLowerCase()
  if (/(?:facebook|fb\.com)/.test(value)) return 'facebook'
  if (/(?:twitter|(?:^|[/.])x\.com)/.test(value)) return 'twitter'
  if (/instagram/.test(value)) return 'instagram'
  return 'social'
}
