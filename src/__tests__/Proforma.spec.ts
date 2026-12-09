import { describe, expect, it } from 'vitest'
import { calculateProforma, newProforma, validateProforma, hasArticleImages } from '../lib/proforma'
import { defaultBrand } from '../lib/documentBrand'
import { createProformaPdf } from '../lib/exportProforma'
const draft = () => ({ ...newProforma(), title: 'Entretien des locaux', customer: 'Client fictif', lines: [{ description: 'Nettoyage', unit: 'heure', quantity: 2.5, unitPrice: 1000 }], discountRate: 10, taxEnabled: true, taxRate: 18 })
describe('Brouillon pro forma', () => {
  it('calcule remise avant TVA, en francs entiers', () => {
    expect(calculateProforma(draft())).toEqual({ amounts: [2500], subtotal: 2500, discount: 250, net: 2250, tax: 405, total: 2655 })
  })
  it('désactive la TVA et arrondit le montant de ligne', () => {
    const d = draft(); d.taxEnabled = false; d.discountRate = 0; d.lines[0]!.quantity = 1.005; d.lines[0]!.unitPrice = 100
    expect(calculateProforma(d).total).toBe(101)
  })
  it('refuse quantités négatives, prix fractionnaires et taux excessifs', () => {
    const d = draft(); d.lines[0]!.quantity = -1; expect(() => calculateProforma(d)).toThrow()
    d.lines[0]!.quantity = 1; d.lines[0]!.unitPrice = 0.5; expect(() => calculateProforma(d)).toThrow()
    d.lines[0]!.unitPrice = 100; d.discountRate = 101; expect(() => calculateProforma(d)).toThrow()
  })
  it('refuse un brouillon sans client', () => {
    expect(() => validateProforma({ ...draft(), customer: '' })).toThrow()
  })
  it('produit un PDF multipage', () => {
    const d = draft(); d.lines = Array.from({length: 70}, () => ({ ...d.lines[0]! }))
    const pdf = createProformaPdf({ code:'SIME', name:'SIME', activity:'', header_text:'Adresse fictive', footer_text:'Exemple', logo_data:null, accent_color:'#173f65', is_active:true }, d, true)
    expect(pdf.getNumberOfPages()).toBeGreaterThan(1)
    expect(pdf.output('arraybuffer').byteLength).toBeGreaterThan(1000)
  })
})

describe('Visuels des articles', () => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAYCAIAAABBUIs9AAAAG0lEQVR4nGN0nLiLgRBgIqhiVNGoolFFJCgCALESAbz3SQzHAAAAAElFTkSuQmCC'
  const entity = { code:'SIME', name:'SIME', activity:'', header_text:'Adresse fictive', footer_text:'Exemple', logo_data:null, accent_color:'#173f65', is_active:true }
  it('active uniquement la colonne utile et conserve les montants', () => {
    const d = draft()
    expect(hasArticleImages(d)).toBe(false)
    const original = calculateProforma(d)
    Object.assign(d.lines[0]!, {image_data:image})
    expect(hasArticleImages(d)).toBe(true)
    expect(validateProforma(d)).toEqual(original)
    d.includeImages = false
    expect(hasArticleImages(d)).toBe(false)
  })
  it('intègre les images au PDF multipage sans modifier le total', () => {
    const d = draft()
    d.lines = Array.from({length: 25}, (_,i) => ({ ...d.lines[0]!, image_data:i%2===0?image:null }))
    const pdf = createProformaPdf(entity,d,true)
    expect(pdf.getNumberOfPages()).toBeGreaterThan(1)
    expect(pdf.output()).toContain('/Subtype /Image')
    d.includeImages = false
    expect(createProformaPdf(entity,d,true).output()).not.toContain('/Subtype /Image')
  })
  it('évite une deuxième page pour trois produits illustrés, avec conditions et signature', () => {
    const b = defaultBrand('SIME')
    b.partnerLogo = image
    b.partnerCaption = 'Société partenaire'
    b.footer[0]!.lines = Array.from({length: 7}, (_,i) => ({icon:'mail' as const,text:'Coordonnées de démonstration '+i}))
    const d = {...draft(), reference:'PF-SIME-20261209-EXEMPLE', notes:'Conditions et observations de test'}
    d.lines = Array.from({length: 3}, (_,i) => ({description:'Produit entretien · Bidon 1 litre · SIME-'+'A'.repeat(32)+i,unit:'unité',quantity:1,unitPrice:2500,image_data:image}))
    const pdf = createProformaPdf({...entity,header_text:'',footer_text:'',logo_data:image},d,true,b)
    expect(pdf.getNumberOfPages()).toBe(1)
  })
  it.each([4, 12, 25])('conserve un article sur chaque page, notamment la dernière (%i produits)', (count) => {
    const b = defaultBrand('SIME')
    b.footer[0]!.lines = Array.from({length: 7}, (_,i) => ({icon:'mail' as const,text:'Coordonnées de démonstration '+i}))
    const d = {...draft(), reference:'PF-SIME-20261209-EXEMPLE', notes:'Conditions et observations de test'}
    d.lines = Array.from({length: count}, (_,i) => ({description:'Produit entretien · Bidon 1 litre · SIME-'+'A'.repeat(32)+i,unit:'unité',quantity:1,unitPrice:2500,image_data:image}))
    const pdf = createProformaPdf({...entity,header_text:'',footer_text:''},d,true,b)
    if (count > 4) expect(pdf.getNumberOfPages()).toBeGreaterThan(1)
    const pages = (pdf.internal as unknown as { pages: string[][] }).pages
    const photoCounts = pages.slice(1).map(page => (page.join('\n').match(/\/I\d+ Do/g) ?? []).length)
    expect(photoCounts.every(count => count > 0)).toBe(true)
    expect(photoCounts.reduce((sum,count) => sum + count,0)).toBe(count)
  })
  it('refuse les images non valides', () => {
    const d = draft()
    Object.assign(d.lines[0]!, {image_data:'data:image/svg+xml;base64,AAAA'})
    expect(() => validateProforma(d)).toThrow('Image')
  })
})
