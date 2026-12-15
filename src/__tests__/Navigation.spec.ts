import {describe,it,expect,vi,afterEach} from 'vitest'
import {shallowMount,flushPromises} from '@vue/test-utils'
const {from}=vi.hoisted(()=>({from:vi.fn()}))
vi.mock('../lib/supabase',()=>({supabase:{from},publicSupabase:{}}))
from.mockImplementation(()=>{
 const q={select:()=>q,eq:()=>q,neq:()=>q,maybeSingle:async()=>({data:null,error:null}),then:(resolve:(x:unknown)=>void)=>resolve({count:0,error:null})}
 return q
})
afterEach(()=>vi.unstubAllEnvs())
async function menu(enabled:boolean,demo:boolean,role:'owner'|'manager'){
 vi.resetModules();vi.stubEnv('VITE_ADMIN_V2_ENABLED',String(enabled));vi.stubEnv('VITE_ADMIN_DEMO',String(demo))
 const {default:Dashboard}=await import('../components/DashboardView.vue')
 const wrapper=shallowMount(Dashboard,{props:{fullName:'Test',role,signingOut:false}})
 await flushPromises()
 const labels=wrapper.get('nav').findAll('button').map(b=>b.text())
 wrapper.unmount()
 return labels
}
describe('Navigation et activation V2',()=>{
 it('conserve les deux menus V1 lorsque V2 est désactivée',async()=>expect(await menu(false,false,'owner')).toEqual(['Tableau de bord','Produits et matériels']))
 it('ouvre les modules opérationnels au gestionnaire sans paramètres permanents',async()=>expect(await menu(true,false,'manager')).toEqual(['Tableau de bord stock','Produits et matériels','Pro forma','Factures','Courrier','Reçus','Bordereaux de livraison','Caisses et trésorerie','Tableau de bord financier']))
 it('ne donne pas accès à la démonstration au gestionnaire',async()=>expect(await menu(true,true,'manager')).toEqual(['Tableau de bord','Produits et matériels']))
 it('expose les documents tarifés en mode démonstration',async()=>expect(await menu(true,true,'owner')).toEqual(['Tableau de bord stock','Produits et matériels','Pro forma','Factures','Courrier']))
 it('regroupe tous les modules réels pour le propriétaire',async()=>expect(await menu(true,false,'owner')).toEqual(['Tableau de bord stock','Produits et matériels','Pro forma','Factures','Courrier','Reçus','Bordereaux de livraison','Caisses et trésorerie','Tableau de bord financier','Entités et identités']))
})
