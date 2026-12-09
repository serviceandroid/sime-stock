import { describe, expect, it } from 'vitest'
import { draftReference, newReferenceToken, defaultBrand, resolveContactIcon } from '../lib/documentBrand'
describe('Identités et références',()=>{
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
