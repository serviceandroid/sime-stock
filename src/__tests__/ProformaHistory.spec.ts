import { describe,it,expect,vi } from 'vitest'
import { mount,flushPromises } from '@vue/test-utils'
import { saveSnapshot,loadHistory,persistHistory } from '../lib/proformaHistory'
import { newProforma } from '../lib/proforma'
import { defaultBrand } from '../lib/documentBrand'
import { catalogueLine, searchArticles } from '../lib/proformaCatalogue'
import ProformaView from '../components/admin/ProformaView.vue'
const {from}=vi.hoisted(()=>({from:vi.fn()}))
vi.mock('../lib/supabase',()=>({supabase:{from}}))
const entity={code:'SIME',name:'SIME',activity:'',header_text:'',footer_text:'',accent_color:'#075581',logo_data:null,is_active:true}
const draft=()=>({...newProforma(),title:'Entretien',customer:'Client fictif',reference:'PF-TEST-1',lines:[{description:'Balai',unit:'unité',quantity:2,unitPrice:1000}]})
describe('Historique local',()=>{
  it('conserve les instantanés et isole les comptes',()=>{
    const d=draft(), b=defaultBrand('SIME')
    const r=saveSnapshot([],entity,b,d,'Brouillon',null)
    d.lines[0]!.unitPrice=5000; b.subtitle='Modifié'
    expect(r.total).toBe(2000);expect(r.draft.lines[0]!.unitPrice).toBe(1000);expect(r.brand!.subtitle).not.toBe('Modifié')
    persistHistory('A',[r]);expect(loadHistory('A')).toEqual([r]);expect(loadHistory('B')).toEqual([])
    expect(()=>saveSnapshot([r],entity,b,d,'Envoyée',null)).toThrow('référence')
    const updated=saveSnapshot([r],entity,b,d,'Acceptée',r.id)
    expect(updated.id).toBe(r.id);expect(updated.total).toBe(10000)
  })
  it('signale une erreur de stockage',()=>{
    const storage={setItem:()=>{throw new Error('quota')}} as unknown as Storage
    expect(()=>persistHistory('A',[],storage)).toThrow('Espace local insuffisant')
  })
  it('enregistre puis rouvre avec les statuts, et remplace le même document',async()=>{
    vi.stubEnv('VITE_ADMIN_DEMO','true')
    vi.stubGlobal('fetch',vi.fn(async()=>({ok:false})))
    vi.spyOn(window,'confirm').mockReturnValue(true)
    localStorage.clear()
    const wrapper=mount(ProformaView,{props:{historyScope:'ui-test'}})
    try {
      await flushPromises()
      const selectLabel=(label:string)=>wrapper.findAll('label').find(l=>l.text().startsWith(label))!
      await selectLabel('Titre de la prestation').get('input').setValue('Entretien')
      await selectLabel('Client').get('textarea').setValue('Client fictif')
      await selectLabel('Désignation').get('input').setValue('Balai')
      await selectLabel('Prix unitaire').get('input').setValue(2000)
      const click=async(text:string)=>{await wrapper.findAll('button').find(b=>b.text().includes(text))!.trigger('click')}
      await click('Enregistrer dans l’historique')
      expect(loadHistory('ui-test')).toHaveLength(1)
      await click('Nouvelle pro forma')
      await click('Historique local')
      await click('Ouvrir')
      expect(wrapper.get('.paper-title').text()).toBe('Entretien')
      await selectLabel('Statut administratif').get('select').setValue('Acceptée')
      await click('Enregistrer les modifications')
      expect(loadHistory('ui-test')).toHaveLength(1)
      expect(loadHistory('ui-test')[0]!.status).toBe('Acceptée')
      expect(from).not.toHaveBeenCalled()
    } finally {wrapper.unmount();vi.restoreAllMocks();vi.unstubAllEnvs();vi.unstubAllGlobals();localStorage.clear()}
  })
})
describe('Articles catalogue',()=>{
  it('cherche dans la vue catalogue existante en lecture seule',async()=>{
    const query={select:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),range:vi.fn().mockReturnThis(),ilike:vi.fn().mockResolvedValue({data:[],count:0,error:null})}
    from.mockReturnValueOnce(query)
    expect(await searchArticles('balai',2)).toEqual({articles:[],total:0})
    expect(from).toHaveBeenCalledWith('public_catalogue_products')
    expect(query.range).toHaveBeenCalledWith(20,39)
    expect(query.ilike).toHaveBeenCalledWith('name','%balai%')
  })
  it('recopie la variante et son prix ou laisse la saisie libre',()=>{
    const article={id:'P',name:'Balai',image_path:null,variants:[]}
    const variant={id:'V',product_id:'P',label:'Carton de 6',reference:'BAL-06',sales_unit:'carton',current_price:15000,old_price:null}
    expect(catalogueLine(article,variant)).toMatchObject({description:'Balai · Carton de 6 · BAL-06',unit:'carton',quantity:1,unitPrice:15000})
    expect(catalogueLine(article)).toMatchObject({description:'Balai',unitPrice:0})
  })
})
