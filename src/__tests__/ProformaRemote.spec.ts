import {beforeEach,describe,expect,it,vi} from 'vitest'
import {listRemoteHistory,readRemoteDocument,saveRemoteDocument} from '../lib/proformaRemote'
import {saveSnapshot} from '../lib/proformaHistory'
import {newProforma} from '../lib/proforma'
import {defaultBrand} from '../lib/documentBrand'
const {from}=vi.hoisted(()=>({from:vi.fn()}))
vi.mock('../lib/supabase',()=>({supabase:{from}}))
const entity={code:'SIME',name:'SIME',activity:'',header_text:'Adresse',footer_text:'Contact',accent_color:'#075581',logo_data:null,is_active:true}
const draft=()=>({...newProforma(),title:'Entretien',customer:'Client fictif',reference:'PF-TEST-1',lines:[{description:'Balai',unit:'unité',quantity:2,unitPrice:1000}]})
const record=()=>saveSnapshot([],entity,defaultBrand('SIME'),draft(),'Brouillon',null)
const stamp='2026-12-09T12:00:00.000Z'
beforeEach(()=>from.mockReset())
describe('Historique partagé',()=>{
  it('liste uniquement les métadonnées paginées et filtrées',async()=>{
    const q={select:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),ilike:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),range:vi.fn().mockResolvedValue({data:[],count:43,error:null})}
    from.mockReturnValue(q)
    expect(await listRemoteHistory(2,'client','Acceptée')).toEqual({items:[],total:43})
    expect(from).toHaveBeenCalledWith('admin_proformas')
    expect(q.select.mock.calls[0]![0]).not.toContain('snapshot')
    expect(q.range).toHaveBeenCalledWith(20,39)
    expect(q.eq).toHaveBeenCalledWith('status','Acceptée')
    expect(q.ilike).toHaveBeenCalledWith('search_text','%client%')
  })
  it('insère un instantané complet sans écriture de stock',async()=>{
    const q={insert:vi.fn().mockReturnThis(),select:vi.fn().mockReturnThis(),maybeSingle:vi.fn().mockResolvedValue({data:{updated_at:stamp},error:null})}
    from.mockReturnValue(q)
    const rec=record()
    expect(await saveRemoteDocument(rec,null)).toBe(stamp)
    expect(q.insert).toHaveBeenCalledWith(expect.objectContaining({id:rec.id,entity_code:'SIME',reference:'PF-TEST-1',total:2000,snapshot:{entity:rec.entity,brand:rec.brand,draft:rec.draft}}))
    expect(from).toHaveBeenCalledTimes(1)
  })
  it('protège les modifications concurrentes et ne change pas la référence',async()=>{
    const q={update:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),select:vi.fn().mockReturnThis(),maybeSingle:vi.fn().mockResolvedValue({data:null,error:null})}
    from.mockReturnValue(q)
    const rec=record()
    await expect(saveRemoteDocument(rec,stamp)).rejects.toThrow('autre poste')
    expect(q.eq).toHaveBeenCalledWith('updated_at',stamp)
    expect(q.eq).toHaveBeenCalledWith('id',rec.id)
    expect(q.update.mock.calls[0]![0]).not.toHaveProperty('reference')
  })
  it('refuse les références en double sans écrasement',async()=>{
    from.mockReturnValue({insert:vi.fn().mockReturnThis(),select:vi.fn().mockReturnThis(),maybeSingle:vi.fn().mockResolvedValue({data:null,error:{code:'23505'}})})
    await expect(saveRemoteDocument(record(),null)).rejects.toThrow('référence existe')
  })
  it('réouvre fidèlement les données et vérifie le total',async()=>{
    const rec=record()
    const row={id:rec.id,status:rec.status,total:rec.total,snapshot:{entity:rec.entity,brand:rec.brand,draft:rec.draft},updated_at:stamp}
    const q={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),single:vi.fn().mockResolvedValue({data:row,error:null})}
    from.mockReturnValue(q)
    expect(await readRemoteDocument(rec.id)).toEqual({...rec,updatedAt:stamp})
    row.total=1
    await expect(readRemoteDocument(rec.id)).rejects.toThrow('incohérent')
  })
})
