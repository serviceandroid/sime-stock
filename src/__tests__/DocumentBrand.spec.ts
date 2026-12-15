import { describe, expect, it } from 'vitest'
import { draftReference, newReferenceToken, defaultBrand, resolveContactIcon, showDocumentName, canToggleDocumentName, documentSubtitle } from '../lib/documentBrand'
describe('Identités et références',()=>{
 it('masque le nom redondant des logos SIME et LE SUTRA, mais garde le choix explicite',()=>{
  const logo='data:image/png;base64,AAAA'
  for(const [code,name] of [['SIME','SIME'],['SUTRA','LE SUTRA'],['SUTRA','SUTRA']]){
   const e={code:code!,name:name!,logo_data:logo},b=defaultBrand(e.code)
   expect(canToggleDocumentName(e)).toBe(true)
   expect(showDocumentName(e,b)).toBe(false)
   expect(showDocumentName(e,{...b,showName:true})).toBe(true)
   expect(showDocumentName({...e,logo_data:null},{...b,showName:false})).toBe(true)
   expect(showDocumentName({...e,name:'Nom personnalisé'},b)).toBe(true)
  }
  expect(showDocumentName({code:'JEFFERSON',name:'LES RÉSIDENCES JEFFERSON',logo_data:logo},defaultBrand('JEFFERSON'))).toBe(true)
 })
 it('équilibre le sous-titre standard de LE SUTRA sans changer les données ni les textes personnalisés',()=>{
  const b=defaultBrand('SUTRA')
  const original=b.subtitle
  const expected='Fourniture de produits, matériels et\néquipements de nettoyage et d’hygiène'
  expect(documentSubtitle('SUTRA',b)).toBe(expected)
  expect(documentSubtitle('SUTRA',{...b,subtitle:original.replace('’',"'")})).toBe(expected.replace('’',"'"))
  expect(documentSubtitle('SUTRA',{...b,subtitle:expected})).toBe(expected)
  expect(documentSubtitle('SUTRA',{...b,subtitle:'Description personnalisée'})).toBe('Description personnalisée')
  expect(documentSubtitle('SIME',b)).toBe(original)
  expect(b.subtitle).toBe(original)
 })
 it('génère le préfixe correspondant à chaque entité',()=>{
  for(const [code,prefix] of [['SIME','SIME'],['SUTRA','SUTRA'],['JEFFERSON','RJ'],['DOLCE_VITA','DV']]) {
   expect(draftReference(code!,'2026-12-09','123456789ABC')).toBe('PF-'+prefix+'-20261209-123456789ABC')
  }
 })
 it('génère des jetons distincts et valide le format',()=>{
  const tokens=Array.from({length:20},()=>newReferenceToken())
  expect(new Set(tokens).size).toBe(20)
  expect(tokens[0]).toMatch(/^[A-F0-9]{12}$/)
  expect(draftReference('SIME','','123456789ABC')).toBe('')
 })
 it('choisit le pictogramme du réseau correspondant',()=>{
  expect(resolveContactIcon({icon:'social',text:'Facebook.com/Simeimmo'})).toBe('facebook')
  expect(resolveContactIcon({icon:'social',text:'Twitter.com/SimeImmo'})).toBe('twitter')
  expect(resolveContactIcon({icon:'social',text:'Instagram/simetg'})).toBe('instagram')
  expect(resolveContactIcon({icon:'phone',text:'+228 00 00 00 00'})).toBe('phone')
 })
 it('ne suppose pas de coordonnées légales dans le code public', ()=>{
  expect(defaultBrand('DOLCE_VITA').footer.flatMap(x=>x.lines).every(x=>x.text==='')).toBe(true)
 })
})
