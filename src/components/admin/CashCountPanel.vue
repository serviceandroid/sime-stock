<script setup lang="ts">
import {computed,onMounted,ref} from 'vue'
import {fcfa,type CashAccount} from '../../lib/cash'
import {validateCount,type CashCount} from '../../lib/cashProof'
import {listCashCounts,recordCashCount} from '../../lib/cashProofRemote'
const props=defineProps<{accounts:CashAccount[];label:(a:CashAccount)=>string}>()
const emit=defineEmits<{refresh:[]}>()
const selected=ref(props.accounts[0]?.id??''),expected=ref(0),counted=ref<number|null>(null),person=ref(''),note=ref('')
const items=ref<CashCount[]>([]),page=ref(1),total=ref(0),busy=ref(false),error=ref(''),notice=ref('')
const account=computed(()=>props.accounts.find(a=>a.id===selected.value))
const delta=computed(()=>counted.value===null?null:Number(counted.value)-expected.value)
const stale=computed(()=>account.value!==undefined&&Number(account.value.balance)!==expected.value)
const valid=computed(()=>{try{if(counted.value===null||stale.value||!selected.value)return false;validateCount(expected.value,counted.value,person.value,note.value);return true}catch{return false}})
async function run(fn:()=>Promise<void>){if(busy.value)return;busy.value=true;error.value='';notice.value='';try{await fn()}catch(e){error.value=(e as Error).message}finally{busy.value=false}}
async function load(p=1){if(!selected.value)return;const data=await listCashCounts(selected.value,p);items.value=data.items;page.value=p;total.value=data.total}
function reset(){expected.value=Number(account.value?.balance??0);counted.value=null;person.value='';note.value=''}
function select(){reset();items.value=[];void run(()=>load())}
onMounted(select)
async function save(){if(!valid.value||counted.value===null)return
 if(!window.confirm('Enregistrer définitivement ce constat de caisse ? Aucun mouvement financier ne sera créé.'))return
 await run(async()=>{await recordCashCount(selected.value,expected.value,counted.value!,person.value,note.value);reset();await load();notice.value='Constat enregistré. Aucun solde n’a été modifié.';emit('refresh')})
}
</script>
<template>
<section class="count-panel">
<h2>Rapprochement des caisses</h2>
<p>Comparez le solde confirmé au montant réellement compté (ou au solde du relevé pour une banque). Un écart ne modifie jamais automatiquement la caisse.</p>
<p v-if="error" role="alert" class="count-error">{{error}}</p><p v-if="notice" role="status">{{notice}}</p>
<label>Caisse<select v-model="selected" :disabled="busy" @change="select"><option value="">Choisir</option><option v-for="a in accounts" :key="a.id" :value="a.id">{{label(a)}}</option></select></label>
<template v-if="account"><div class="count-summary"><div><small>Solde enregistré au début du constat</small><strong>{{fcfa(expected)}}</strong></div><div><small>Écart constaté</small><strong :class="delta===0?'good':delta!==null?'warning':''">{{delta===null?'—':fcfa(delta)}}</strong></div></div>
<p v-if="stale" role="alert">Le solde a changé. Recommencez le constat après vérification du comptage.</p>
<form class="count-fields" @submit.prevent="save"><label>Montant réel compté (FCFA)<input type="number" v-model.number="counted" min="0" max="1000000000000000" step="1" required :disabled="busy"/></label><label>Responsable du comptage<input v-model="person" maxlength="160" required :disabled="busy"/></label><label class="wide">Observation / justification de l’écart<textarea v-model="note" maxlength="1000" :disabled="busy"/></label><button type="submit" :disabled="busy||!valid">Enregistrer le constat</button><button type="button" :disabled="busy" @click="reset">Recommencer le constat</button></form>
<h3>Historique permanent des constats</h3><p v-if="!items.length">Aucun constat enregistré.</p>
<div class="count-scroll"><table v-if="items.length"><thead><tr><th>Date et responsable</th><th>Solde enregistré</th><th>Montant réel</th><th>Écart</th><th>Observation</th></tr></thead><tbody><tr v-for="x in items" :key="x.id"><td>{{new Date(x.created_at).toLocaleString('fr-FR')}}<br/>{{x.counted_by}}<br/><small>{{x.id}}</small></td><td>{{fcfa(x.recorded_balance)}}</td><td>{{fcfa(x.counted_balance)}}</td><td :class="x.difference?'warning':'good'">{{fcfa(x.difference)}}</td><td>{{x.observation||'Conforme'}}</td></tr></tbody></table></div>
<div class="count-actions"><button :disabled="busy||page<=1" @click="run(()=>load(page-1))">Précédent</button><span>Page {{page}} / {{Math.max(1,Math.ceil(total/20))}}</span><button :disabled="busy||page*20>=total" @click="run(()=>load(page+1))">Suivant</button></div>
</template></section>
</template>
<style scoped>
.count-panel{background:white;border:1px solid #d7e1eb;border-radius:13px;padding:20px}.count-panel h2{margin-top:0}.count-panel label{display:grid;gap:5px;font-size:13px;font-weight:600}.count-panel input,.count-panel select,.count-panel textarea{width:100%;box-sizing:border-box;border:1px solid #bdcddd;border-radius:7px;padding:10px;background:white;color:#12304b}.count-fields,.count-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin:15px 0}.wide{grid-column:1/-1}.count-summary>div{background:#edf3f8;border-radius:9px;padding:14px;display:grid;gap:6px}.count-summary strong{font-size:23px}.good{color:#176643}.warning,.count-error{color:#a44338}.count-panel button{background:#173f65;color:white;border:1px solid #173f65;border-radius:9px;padding:10px;font-weight:600}.count-panel button:hover:not(:disabled){background:#0e2c46;color:white}.count-panel button:disabled{opacity:.45}.count-scroll{overflow-x:auto}.count-panel table{width:100%;border-collapse:collapse;font-size:13px}.count-panel td,.count-panel th{padding:10px;border-bottom:1px solid #e3ebf2;text-align:left;vertical-align:top}.count-panel th{background:#edf3f8}.count-actions{display:flex;gap:10px;align-items:center;margin-top:12px}
</style>
