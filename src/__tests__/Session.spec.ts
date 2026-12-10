import {describe,it,expect,vi} from 'vitest'
import {mount,flushPromises} from '@vue/test-utils'
import {createMemoryHistory,createRouter} from 'vue-router'
import App from '../App.vue'
const {getSession,getUser,from,onAuthStateChange,unsubscribe,state}=vi.hoisted(()=>({
 getSession:vi.fn(),getUser:vi.fn(),from:vi.fn(),onAuthStateChange:vi.fn(),unsubscribe:vi.fn(),
 state:{callback:null as null|((event:string,session:unknown)=>void)}
}))
vi.mock('../lib/supabase',()=>({supabase:{auth:{getSession,getUser,onAuthStateChange},from},publicSupabase:{}}))
vi.mock('../components/DashboardView.vue',()=>({default:{template:'<div>ESPACE PRIVE</div>'}}))
async function setup(){
 getSession.mockResolvedValue({data:{session:{user:{id:'owner1'}}},error:null})
 getUser.mockResolvedValue({data:{user:{id:'owner1'}},error:null})
 const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{full_name:'Test',role:'owner',is_active:true},error:null})}
 from.mockReturnValue(q)
 onAuthStateChange.mockImplementation(cb=>{state.callback=cb;return {data:{subscription:{unsubscribe}}}})
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/',name:'login',component:{render:()=>null}},{path:'/catalogue',name:'catalogue',component:{render:()=>null}}]})
 await router.push('/')
 const wrapper=mount(App,{global:{plugins:[router]}})
 await flushPromises()
 return wrapper
}
describe('Session administrative',()=>{
 it('ferme l’espace privé à la déconnexion inter-onglets',async()=>{
  const w=await setup();try{
   expect(w.text()).toContain('ESPACE PRIVE')
   state.callback?.('SIGNED_OUT',null);await flushPromises()
   expect(w.text()).not.toContain('ESPACE PRIVE');expect(w.find('#email').exists()).toBe(true)
  }finally{w.unmount();expect(unsubscribe).toHaveBeenCalled()}
 })
 it('ne conserve pas le profil précédent si un autre compte prend la session',async()=>{
  const w=await setup();try{
   state.callback?.('SIGNED_IN',{user:{id:'owner2'}});await flushPromises()
   expect(w.text()).not.toContain('ESPACE PRIVE')
  }finally{w.unmount()}
 })
})
