import {describe,it,expect,vi} from 'vitest'
import {validatePeriod,validateReport,type CashReport,type ReportSummary} from '../lib/cashReport'
import {createCashReportExcel,createCashReportPdf} from '../lib/exportCashReport'
import {getCashReport} from '../lib/cashReportRemote'
import {unzipSync,strFromU8} from 'fflate'
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock('../lib/supabase',()=>({supabase:{rpc}}))
const summary:ReportSummary={code:null,name:'Toutes les entités',opening:500000,inflow:5000,outflow:20000,closing:485000,current_balance:485000,expenses:20000,expense_refunds:5000,loans_issued:150000,advances_issued:0,loan_refunds:50000,receivable:100000,payable:100000,pending_count:1}
const fixture=():CashReport=>({from:'2026-12-01',to:'2026-12-02',entity:null,generated_at:'2026-12-10T12:00:00Z',summary:{...summary},entities:[{...summary,code:'SIME',name:'SIME',inflow:55000,outflow:170000,closing:385000,current_balance:385000,payable:0},{...summary,code:'SUTRA',name:'LE SUTRA',opening:0,inflow:150000,outflow:50000,closing:100000,current_balance:100000,expenses:0,expense_refunds:0,loans_issued:0,loan_refunds:0,receivable:0,pending_count:0}],trend:[{day:'2026-12-01',inflow:0,outflow:20000,balance:480000},{day:'2026-12-02',inflow:5000,outflow:0,balance:485000}],checks:[{account_id:'a',entity_code:'SIME',account_name:'Principale',current_balance:385000,count_id:'c',created_at:'2026-12-10T12:00:00Z',recorded_balance:385000,counted_balance:384000,difference:-1000,counted_by:'Test',observation:'=1+1'}]})
describe('Rapport de trésorerie',()=>{
 it('refuse les périodes invalides',()=>{
  expect(()=>validatePeriod('2026-12-02','2026-12-01','2026-12-10')).toThrow()
  expect(()=>validatePeriod('2026-02-30','2026-03-01','2026-12-10')).toThrow()
  expect(()=>validatePeriod('2025-01-01','2026-12-10','2026-12-10')).toThrow()
  expect(()=>validatePeriod('2026-12-01','2026-12-11','2026-12-10')).toThrow()
  expect(()=>validatePeriod('2026-12-01','2026-12-10','2026-12-10')).not.toThrow()
 })
 it('refuse un rapport dont la clôture ne correspond pas aux flux',()=>{
  const r=fixture();r.summary.closing=0
  expect(()=>validateReport(r)).toThrow('clôture')
 })
 it('refuse un graphique incompatible avec le solde final',()=>{
  const r=fixture();r.trend[1]!.balance=0
  expect(()=>validateReport(r)).toThrow('Évolution')
 })
 it('préserve les montants consolidés indépendamment des prêts internes',()=>{
  const r=validateReport(fixture())
  expect(r.summary.closing).toBe(485000);expect(r.summary.loans_issued).toBe(150000);expect(r.summary.receivable).toBe(100000)
  expect(r.entities.reduce((n,s)=>n+s.closing,0)).toBe(r.summary.closing)
 })
 it('exporte un vrai classeur avec des montants numériques et textes non exécutables',()=>{
  const files=unzipSync(createCashReportExcel(fixture()))
  expect(strFromU8(files['xl/workbook.xml']!)).toContain('Rapprochements')
  expect(strFromU8(files['xl/worksheets/sheet1.xml']!)).toContain('<v>485000</v>')
  const checks=strFromU8(files['xl/worksheets/sheet4.xml']!)
  expect(checks).toContain('=1+1');expect(checks).not.toContain('<f>');expect(checks).toContain('<v>-1000</v>')
 })
 it('exporte le PDF complet',async()=>{
  const doc=await createCashReportPdf(fixture())
  expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(6)
 })
 it('demande les agrégats au serveur avec le périmètre choisi',async()=>{
  vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-10T12:00:00Z'))
  try{rpc.mockResolvedValue({data:fixture(),error:null});await getCashReport('2026-12-01','2026-12-02',null)
   expect(rpc).toHaveBeenCalledWith('admin_cash_report',{p_from:'2026-12-01',p_to:'2026-12-02',p_entity:null})
  }finally{vi.useRealTimers()}
 })
})
