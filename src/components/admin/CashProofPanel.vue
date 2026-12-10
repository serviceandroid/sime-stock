<script setup lang="ts">
import {onMounted,ref} from 'vue'
import {type AdminEntity,type EntityDraft} from '../../lib/adminEntities'
import {defaultBrand} from '../../lib/documentBrand'
import {proofCategories,type CashProof,type ProofCategory} from '../../lib/cashProof'
import {addCashProof,currentCashMove,downloadCashProof,listCashProofs} from '../../lib/cashProofRemote'
import type {CashMove} from '../../lib/cash'
const props=defineProps<{move:CashMove;entity:AdminEntity|undefined;source:string;destination:string;originReference?:string}>()
const items=ref<CashProof[]>([]),category=ref<ProofCategory>('justificatif'),file=ref<File|null>(null),fileInput=ref<HTMLInputElement|null>(null)
const busy=ref(false),error=ref(''),notice=ref('')
async function run(fn:()=>Promise<void>){if(busy.value)return;busy.value=true;error.value='';notice.value='';try{await fn()}catch(e){error.value=(e as Error).message}finally{busy.value=false}}
async function refresh(){items.value=await listCashProofs(props.move.id)}
onMounted(()=>run(refresh))
function choose(e:Event){file.value=(e.target as HTMLInputElement).files?.[0]??null}
async function upload(){await run(async()=>{
 if(!file.value)return
 await addCashProof(props.move.id,category.value,file.value)
 file.value=null;if(fileInput.value)fileInput.value.value=''
 await refresh();notice.value='Pièce enregistrée définitivement.'
})}
async function exportSheet(format:'pdf'|'word'){await run(async()=>{
 if(!props.entity)throw new Error('Identité de l’entité indisponible.')
 const m=await currentCashMove(props.move.id)
 const {id:_id,document_brand,...entity}=props.entity
 const sheet={move:m,source:props.source,destination:props.destination,originReference:props.originReference}
 const brand=document_brand??defaultBrand(entity.code)
 const identity:EntityDraft=entity
 if(format==='pdf'){const {createCashSheetPdf}=await import('../../lib/exportProforma');createCashSheetPdf(identity,sheet,brand).save('FICHE-'+m.reference+'.pdf')}
 else{const {downloadCashSheetWord}=await import('../../lib/exportProformaWord');downloadCashSheetWord(identity,sheet,brand)}
})}
</script>
<template>
<section class="proof-panel">
<h3>Fiche et pièces justificatives</h3>
<p>La fiche utilise l’identité de l’entité de la caisse débitée (ou créditée pour une entrée). Elle prévoit les deux signatures. Après signature, archivez le document ou les preuves séparées ci-dessous.</p>
<div class="proof-actions"><button :disabled="busy||!entity" @click="exportSheet('pdf')">Fiche PDF</button><button :disabled="busy||!entity" @click="exportSheet('word')">Fiche Word</button><button :disabled="busy" @click="run(refresh)">Actualiser les pièces</button></div>
<p v-if="error" role="alert" class="proof-error">{{error}}</p><p v-if="notice" role="status">{{notice}}</p>
<form class="proof-fields" @submit.prevent="upload">
<label>Type de preuve<select v-model="category" :disabled="busy"><option v-for="(label,key) in proofCategories" :key="key" :value="key">{{label}}</option></select></label>
<label>Pièce (PDF, PNG, JPEG · 2 Mio maximum)<input ref="fileInput" type="file" accept="application/pdf,image/png,image/jpeg" @change="choose" :disabled="busy"/></label>
<button type="submit" :disabled="busy||!file||items.length>=10">Archiver la pièce</button>
</form>
<p><small>Les pièces sont privées, non modifiables et liées au mouvement. Une preuve archivée ne confirme pas automatiquement l’opération. Les documents déjà signés restent disponibles même après remboursement.</small></p>
<p v-if="!items.length">Aucune pièce archivée.</p>
<div v-for="p in items" :key="p.id" class="proof-row"><div><strong>{{p.file_name}}</strong><small>{{proofCategories[p.category]}} · {{Math.ceil(p.file_size/1024)}} Ko · {{new Date(p.created_at).toLocaleString('fr-FR')}}</small><small>Compte : {{p.created_by}}</small></div><button :disabled="busy" @click="run(()=>downloadCashProof(p))">Télécharger</button></div>
</section>
</template>
<style scoped>
.proof-panel{border-top:1px solid #dce5ed;margin-top:18px;padding-top:14px}.proof-actions,.proof-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.proof-row{justify-content:space-between;border-top:1px solid #dce5ed;padding:12px 0}.proof-row small{display:block;overflow-wrap:anywhere}.proof-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;align-items:end;margin:14px 0}.proof-fields label{display:grid;gap:5px;font-size:13px}.proof-fields input,.proof-fields select{width:100%;box-sizing:border-box;border:1px solid #bdcddd;border-radius:7px;padding:10px;color:#12304b;background:#fff}.proof-panel button{background:#173f65;color:white;border:1px solid #173f65;padding:10px 15px;border-radius:9px;font-weight:600}.proof-panel button:hover:not(:disabled){background:#0e2c46;color:white}.proof-panel button:disabled{opacity:.45}.proof-error{color:#9e2626}
</style>
