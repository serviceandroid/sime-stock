<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { listEntities, emptyEntity, readLogo, saveEntityBrand, type EntityDraft } from '../../lib/adminEntities'
import { defaultBrand, draftReference, newReferenceToken, iconLabels, iconPaths, resolveContactIcon, type DocumentBrand } from '../../lib/documentBrand'
import { calculateProforma, money, newLine, newProforma, hasArticleImages, readArticleImage, type ProformaLine } from '../../lib/proforma'

import { loadHistory, persistHistory, saveSnapshot, statuses, type SavedProforma, type BillingStatus, type DocumentKind } from '../../lib/proformaHistory'
import { listRemoteHistory, readRemoteDocument, saveRemoteDocument, historyPageSize, type HistoryItem } from '../../lib/proformaRemote'
import { searchArticles, catalogueLine, cataloguePhoto, type CatalogueArticle } from '../../lib/proformaCatalogue'
import {invoiceStatuses,invoiceReference,invoiceExportStatus,type InvoiceStatus} from '../../lib/invoice'
import type { Variant } from '../../lib/exportCatalogue'

const props = defineProps<{ simeLogo?: string; historyScope?: string; canEditIdentity?: boolean; kind?:DocumentKind }>()
const kind=props.kind??'proforma'
const isInvoice=kind==='invoice'
const documentStatuses:readonly BillingStatus[]=isInvoice?invoiceStatuses:statuses
const makeDraft=()=>isInvoice?{...newProforma(),purchaseOrder:''}:newProforma()
const referenceFor=isInvoice?invoiceReference:draftReference
const demo = import.meta.env.VITE_ADMIN_DEMO === 'true'
const entities = ref<EntityDraft[]>([])
const selected = ref('')
const draft = ref(makeDraft())
const error = ref('')
const loading = ref(true)
const brandingOpen = ref(true)
const logoBusy = ref(false)
const imageBusy = ref(false)
const showVisuals = computed(() => hasArticleImages(draft.value))
const exporting = ref(false)
const history = ref<SavedProforma[]>([])
const historyOpen = ref(false)
const historyReady = ref(false)
const historyBusy = ref(false)
const remoteItems = ref<HistoryItem[]>([])
const remotePage = ref(1)
const remoteTotal = ref(0)
const editingVersion = ref<string|null>(null)
async function refreshHistory(page=1) {
  if(demo || historyBusy.value) return
  historyBusy.value=true
  error.value=''
  try {
    const result=await listRemoteHistory(page,historyFilter.value,historyStatus.value,kind)
    remoteItems.value=result.items;remoteTotal.value=result.total;remotePage.value=page
    historyReady.value=true
  } catch(e) {error.value=e instanceof Error?e.message:'Historique indisponible.'}
  finally {historyBusy.value=false}
}
const visibleHistory = computed<HistoryItem[]>(()=>demo?filteredHistory.value.map(r=>({id:r.id,reference:r.draft.reference,entity_name:r.entity.name,customer:r.draft.customer,document_date:r.draft.date,status:r.status,total:r.total,updated_at:r.updatedAt,purchase_order:r.draft.purchaseOrder})):remoteItems.value)
async function toggleHistory() {
  historyOpen.value=!historyOpen.value
  if(historyOpen.value&&!demo) await refreshHistory()
}
const historyFilter = ref('')
const historyStatus = ref('')
const editingId = ref<string|null>(null)
const status = ref<BillingStatus>('Brouillon')
const notice = ref('')
const historyScope = props.historyScope || 'local-demo'
let originalEntities: EntityDraft[] = []
let originalBrands: Record<string,DocumentBrand> = {}
const filteredHistory = computed(() => history.value.filter(r => (!historyStatus.value || r.status === historyStatus.value) && [r.entity.name,r.draft.customer,r.draft.reference,r.draft.title,r.draft.purchaseOrder].join(' ').toLowerCase().includes(historyFilter.value.toLowerCase())))
const catalogueOpen = ref(false)
const catalogueBusy = ref(false)
const catalogueSearch = ref('')
const cataloguePage = ref(1)
const catalogueTotal = ref(0)
const catalogue = ref<CatalogueArticle[]>([])
const catalogueError = ref('')
async function findCatalogue(page=1) {
  if(catalogueBusy.value) return
  catalogueOpen.value=true; catalogueBusy.value=true; catalogueError.value=''
  try { const result=await searchArticles(catalogueSearch.value,page); catalogue.value=result.articles; catalogueTotal.value=result.total; cataloguePage.value=page }
  catch { catalogueError.value='Catalogue indisponible. La saisie manuelle reste possible.'; catalogue.value=[]; catalogueTotal.value=0 }
  finally { catalogueBusy.value=false }
}
async function addCatalogue(article: CatalogueArticle, variant?: Variant) {
  if(imageBusy.value || draft.value.lines.length>=100) return
  const target=draft.value
  const line=catalogueLine(article,variant)
  imageBusy.value=true; catalogueError.value=''
  try { if(article.image_path) line.image_data=await cataloguePhoto(article.image_path) }
  catch { catalogueError.value='L’article est ajouté sans photo : le visuel est indisponible.' }
  finally { imageBusy.value=false }
  if(target!==draft.value) return
  const last=target.lines[target.lines.length-1]
  if(last && !last.description && !last.image_data && last.unitPrice===0 && last.quantity===1 && last.unit==='unité') target.lines.splice(target.lines.length-1,1,line)
  else target.lines.push(line)
  if(variant?.current_price==null) catalogueError.value+=' Prix absent du catalogue : renseignez-le manuellement.'
}
async function storeDocument() {
  if(historyBusy.value || !historyReady.value || !entity.value || imageBusy.value || logoBusy.value || exporting.value) return
  error.value='';notice.value=''
  try {
    if(!demo) {
      historyBusy.value=true
      const record=saveSnapshot([],entity.value,brand.value,draft.value,status.value,editingId.value,kind)
      const updatedAt=await saveRemoteDocument(record,editingVersion.value,kind)
      editingId.value=record.id; editingVersion.value=updatedAt;automaticReference.value=false
      notice.value=isInvoice?'Facture enregistrée dans l’historique partagé.':'Pro forma enregistrée dans l’historique partagé.'
      return
    }
    const previous=loadHistory(historyScope,localStorage,kind)
    const record=saveSnapshot(previous,entity.value,brand.value,draft.value,status.value,editingId.value,kind)
    const next=[record,...previous.filter(r=>r.id!==record.id)]
    persistHistory(historyScope,next,localStorage,kind)
    history.value=next;editingId.value=record.id
    automaticReference.value=false
    notice.value=isInvoice?'Facture enregistrée dans l’historique local de test.':'Pro forma enregistrée dans l’historique local de test.'
  } catch(e) { error.value=e instanceof Error?e.message:'Enregistrement impossible.' }
  finally {historyBusy.value=false}
}
async function openDocument(item:HistoryItem) {
  if(historyBusy.value||imageBusy.value||logoBusy.value||exporting.value) return
  if(!window.confirm('Ouvrir ce document ? Les modifications non enregistrées du document courant seront perdues.')) return
  let record:SavedProforma
  if(demo) {
    const local=history.value.find(r=>r.id===item.id)
    if(!local) return
    record=local
  } else {
    historyBusy.value=true
    try {record=await readRemoteDocument(item.id,kind)}
    catch(e) {error.value=e instanceof Error?e.message:'Document indisponible.';return}
    finally {historyBusy.value=false}
  }
  const copy=JSON.parse(JSON.stringify(record)) as SavedProforma
  const index=entities.value.findIndex(e=>e.code===copy.entity.code)
  if(index<0) {
    if(demo) {error.value='Entité indisponible.';return}
    entities.value.push(copy.entity)
  } else entities.value[index]=copy.entity
  automaticReference.value=false; selected.value=copy.entity.code
  brands.value[copy.entity.code]=copy.brand ?? defaultBrand(copy.entity.code)
  logoTouched.add(copy.entity.code)
  draft.value=copy.draft;editingId.value=copy.id;editingVersion.value=copy.updatedAt;status.value=copy.status
  historyOpen.value=false;error.value='';notice.value='Document ouvert.'
}
function startNew() {
  if(historyBusy.value||imageBusy.value||logoBusy.value||exporting.value) return
  if(!window.confirm('Créer un nouveau document ? Les modifications non enregistrées seront perdues.')) return
  entities.value=JSON.parse(JSON.stringify(originalEntities));brands.value=JSON.parse(JSON.stringify(originalBrands));logoTouched.clear();useSimeLogo()
  if(!entities.value.some(e=>e.code===selected.value)) selected.value=entities.value[0]?.code??''
  draft.value=makeDraft();editingId.value=null;editingVersion.value=null;status.value='Brouillon';token.value=newReferenceToken();automaticReference.value=true
  error.value='';notice.value='';historyOpen.value=false
}

const logoTouched = new Set<string>()
const brands = ref<Record<string, DocumentBrand>>({})
const brand = computed(() => brands.value[selected.value])
const token = ref(newReferenceToken())
const automaticReference = ref(true)
watch([selected, () => draft.value.date, token, automaticReference], () => {
  if (automaticReference.value) draft.value.reference = referenceFor(selected.value,draft.value.date,token.value)
})

const entity = computed(() => entities.value.find(e => e.code === selected.value))
const accentInk = computed(() => {
  const hex = entity.value?.accent_color ?? '#173f65'
  const rgb = hex.slice(1).match(/../g)?.map(v => parseInt(v,16)/255) ?? [0,0,0]
  const lin = rgb.map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4)
  return .2126*lin[0]!+.7152*lin[1]!+.0722*lin[2]! > .179 ? '#13283c' : '#fff'
})
const totals = computed(() => {
  try { return calculateProforma(draft.value) } catch { return null }
})
onMounted(async () => {
  try {
    entities.value = demo
      ? [['SIME','SIME'], ['SUTRA','LE SUTRA'], ['JEFFERSON','LES RÉSIDENCES JEFFERSON'], ['DOLCE_VITA','DOLCE VITA']].map(([code, name]) => ({ ...emptyEntity(), code: code!, name: name!, header_text: '', accent_color: code === 'SUTRA' ? '#176658' : code === 'JEFFERSON' ? '#3c516a' : code === 'DOLCE_VITA' ? '#9a7252' : '#075581' }))
      : (await listEntities()).filter(e => e.is_active).map(({document_brand,...e})=>{
          brands.value[e.code]=document_brand ?? defaultBrand(e.code)
          return e
        })
    for(const e of entities.value) brands.value[e.code] ??= defaultBrand(e.code)
    if(import.meta.env.DEV && demo) {
      try {
        const response = await fetch(import.meta.env.BASE_URL + 'src/assets/admin/identites.json.local')
        if (!response.ok) throw new Error('absent')
        const data = await response.json() as Record<string, DocumentBrand>
        for(const e of entities.value) {
          const config = data[e.code]
          if(config?.code === e.code && Array.isArray(config.footer) && Array.isArray(config.activities)) {
            brands.value[e.code] = config
            e.logo_data = config.logo
            e.accent_color = config.accent
          }
        }
      } catch { /* default empty contact fields remain editable */ }
    }
    selected.value = entities.value.find(e=>e.code==='SIME')?.code ?? entities.value[0]?.code ?? ''
    useSimeLogo()
    originalEntities=JSON.parse(JSON.stringify(entities.value)); originalBrands=JSON.parse(JSON.stringify(brands.value))
    if(demo) {
      try { history.value=loadHistory(historyScope,localStorage,kind); historyReady.value=true }
      catch { error.value='Historique local indisponible. Vous pouvez toujours exporter le PDF.' }
    } else { await refreshHistory() }
  } catch { error.value = 'Les entités sont indisponibles. Vérifiez la base de test.' }
  finally { loading.value = false }
})
function useSimeLogo() {
  const sime = entities.value.find(e => e.code === 'SIME')
  if (demo && sime && !logoTouched.has('SIME') && props.simeLogo && /^data:image\/(png|jpeg);base64,/.test(props.simeLogo)) sime.logo_data = props.simeLogo
}
watch(() => props.simeLogo, useSimeLogo)
async function persistDefaultIdentity() {
  if(!props.canEditIdentity || demo || editingId.value || historyBusy.value || logoBusy.value || imageBusy.value || exporting.value || !entity.value || !brand.value) return
  if(!window.confirm('Enregistrer cette identité comme modèle par défaut pour les prochains documents ? Les anciens documents resteront inchangés.')) return
  const current=JSON.parse(JSON.stringify(entity.value)) as EntityDraft
  const identity=JSON.parse(JSON.stringify({...brand.value,accent:current.accent_color,logo:current.logo_data})) as DocumentBrand
  historyBusy.value=true;error.value='';notice.value=''
  try {
    await saveEntityBrand(current,identity)
    originalEntities=originalEntities.map(e=>e.code===current.code?current:e)
    originalBrands[current.code]=identity
    notice.value='Identité par défaut enregistrée pour les prochains documents.'
  } catch(e) {error.value=e instanceof Error?e.message:'Enregistrement impossible.'}
  finally {historyBusy.value=false}
}
async function uploadLogo(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  const target = entity.value
  if (!file || !target) return
  logoBusy.value = true
  error.value = ''
  try { target.logo_data = await readLogo(file); logoTouched.add(target.code) }
  catch (e) { error.value = e instanceof Error ? e.message : 'Logo illisible.' }
  finally { logoBusy.value = false; input.value = '' }
}
async function uploadArticle(event: Event, line: ProformaLine) {
  const input=event.target as HTMLInputElement
  const file=input.files?.[0]
  if (!file) return
  imageBusy.value=true; error.value=''
  try { line.image_data=await readArticleImage(file) }
  catch(e) { error.value=e instanceof Error?e.message:'Visuel illisible.' }
  finally { imageBusy.value=false; input.value='' }
}
function removeLogo() {
  if (!entity.value) return
  logoTouched.add(entity.value.code)
  entity.value.logo_data = null
}
async function exportWord() {
  if (historyBusy.value || exporting.value || logoBusy.value || imageBusy.value) return
  exporting.value = true
  error.value = ''
  try {
    const { downloadProformaWord,downloadInvoiceWord } = await import('../../lib/exportProformaWord')
    if (!entity.value) throw new Error('Choisissez une entité.')
    if(isInvoice) downloadInvoiceWord(entity.value,draft.value,status.value as InvoiceStatus,demo,brand.value)
    else downloadProformaWord(entity.value, draft.value, demo, brand.value)
  } catch (e) { error.value = e instanceof Error ? e.message : 'Export impossible.' } finally { exporting.value = false }
}
async function exportPdf() {
  if (historyBusy.value || exporting.value || logoBusy.value || imageBusy.value) return
  exporting.value = true
  error.value = ''
  try {
    if (!entity.value) throw new Error('Choisissez une entité.')
    const { createProformaPdf,createInvoicePdf } = await import('../../lib/exportProforma')
    if (!entity.value) throw new Error('Choisissez une entité.')
    if(isInvoice) createInvoicePdf(entity.value,draft.value,status.value as InvoiceStatus,demo,brand.value).save((draft.value.reference||'FACTURE').replace(/[^a-zA-Z0-9_.-]/g,'_')+'.pdf')
    else createProformaPdf(entity.value, draft.value, demo, brand.value).save('PROFORMA-BROUILLON-' + entity.value.code + '-' + draft.value.date + '.pdf')
  } catch (e) { error.value = e instanceof Error ? e.message : 'Export impossible.' } finally { exporting.value = false }
}
</script>
<template>
  <section class="proforma">
    <header><p class="eyebrow">GESTION ADMINISTRATIVE</p><h1>{{ isInvoice?'Créer une facture':'Créer une pro forma' }}</h1><p>{{ isInvoice?'Facturation administrative interne, sans transmission fiscale. Aucun paiement ni mouvement de stock automatique.':'Préparation et export de brouillons administratifs. Aucun paiement ni mouvement de stock.' }}</p></header>
    <p v-if="demo" class="demo" role="status">MODE DÉMONSTRATION — aucune écriture administrative dans Supabase. Historique local ; catalogue existant en lecture seule. Utilisez des clients fictifs.</p>
    <div v-if="historyReady || (!demo && !loading && entities.length)" class="history-toolbar">
      <button type="button" class="light compact"  :disabled="historyBusy" @click="toggleHistory">{{ historyOpen?'Fermer':demo?'Historique local':'Historique partagé' }}</button>
      <button type="button" class="light compact" :disabled="historyBusy" @click="startNew">{{ isInvoice?'+ Nouvelle facture':'+ Nouvelle pro forma' }}</button>
    </div>
    <p v-if="notice" role="status" class="notice">{{ notice }}</p>
    <section v-if="historyOpen" class="panel">
      <h2>{{ isInvoice?(demo?'Historique des factures de test':'Historique des factures'):(demo?'Historique des pro forma de test':'Historique des pro forma') }}</h2>
      <p class="hint">{{ demo ? 'Enregistrées uniquement sur ce navigateur et ce compte.' : 'Documents partagés entre les responsables autorisés.' }} Aucun paiement, aucun mouvement de stock.</p>
      <div class="fields"><label>Rechercher<input v-model="historyFilter"  :placeholder="isInvoice?'Client, numéro, BC, entité…':'Client, référence, entité…'" /></label><label>Statut<select v-model="historyStatus"><option value="">Tous</option><option v-for="state in documentStatuses" :key="state">{{state}}</option></select></label></div>
      <button v-if="!demo" type="button" class="light compact" :disabled="historyBusy" @click="refreshHistory()">Rechercher / Actualiser</button>
      <p v-if="historyBusy">Chargement…</p>
      <p v-else-if="!visibleHistory.length">Aucun document correspondant.</p>
      <div v-for="record in visibleHistory" :key="record.id" class="history-record">
        <div><strong>{{ record.reference }}</strong><p>{{ record.entity_name }} · {{ record.customer }} · {{ record.document_date }}</p><p v-if="isInvoice && record.purchase_order">BC : {{record.purchase_order}}</p><p>{{ record.status }} · {{ money(record.total) }}</p></div>
        <button type="button" class="light compact" :disabled="historyBusy" @click="openDocument(record)">Ouvrir</button>
      </div>
      <div v-if="!demo && remoteTotal > historyPageSize" class="history-toolbar">
        <button type="button" class="light compact" :disabled="historyBusy || remotePage <= 1" @click="refreshHistory(remotePage-1)">Précédent</button>
        <span>Page {{ remotePage }} / {{ Math.ceil(remoteTotal/historyPageSize) }}</span>
        <button type="button" class="light compact" :disabled="historyBusy || remotePage*historyPageSize >= remoteTotal" @click="refreshHistory(remotePage+1)">Suivant</button>
      </div>
    </section>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="loading" role="status">Chargement des entités…</p>
    <p v-else-if="!entities.length">Aucune entité active disponible.</p>
    <form v-else class="editor-layout" :inert="historyBusy" @submit.prevent="exportPdf">
    <div class="editor">
      <section class="panel fields">
        <h2 class="full">01 · Informations du document</h2>
        <label>Entité<select v-model="selected" :disabled="!!editingId" required><option v-for="e in entities" :key="e.code" :value="e.code">{{ e.name }}</option></select></label>
        <label>Titre de la prestation<input v-model="draft.title" required maxlength="180" placeholder="Ex. Entretien des locaux" /></label>
        <label>Client<textarea v-model="draft.customer" required maxlength="300" rows="2" /></label>
        <label>Date<input v-model="draft.date" type="date" required /></label>
        <label v-if="historyReady">Statut administratif<select v-model="status"><option v-for="state in documentStatuses" :key="state">{{ state }}</option></select></label>
        <label :class="{full:isInvoice}">{{ isInvoice?'Numéro de facture':'Référence du brouillon' }}<input v-model="draft.reference" :readonly="automaticReference || !!editingId" maxlength="60" /></label>
        <label v-if="isInvoice" class="full">BC (bon de commande)<input v-model="draft.purchaseOrder" maxlength="100" placeholder="Ex. BC-2026-045" /></label>
        <label v-if="!editingId" class="check"><input v-model="automaticReference" type="checkbox" /> Générer automatiquement la référence</label>
        <button v-if="automaticReference && !editingId" type="button" class="light compact" @click="token = newReferenceToken()">Nouvelle référence</button>
      </section>
      <section v-if="entity" class="panel branding">
        <div class="section-head"><h2>02 · Identité du document</h2><button type="button" class="light compact" :aria-expanded="brandingOpen" @click="brandingOpen = !brandingOpen">{{ brandingOpen ? 'Replier' : 'Personnaliser' }}</button></div>
        <p class="hint">Les informations enregistrées sont préremplies. Modifiez-les uniquement si nécessaire ; les modifications restent propres au document sauf enregistrement explicite du modèle.</p>
        <div v-if="brandingOpen" class="fields">
          <label>Nom affiché<input v-model="entity.name" required maxlength="160" /></label>
          <label>Couleur du document<input v-model="entity.accent_color" type="color" /></label>
          <label class="full">Logo de l’entité<input :key="entity.code" type="file" accept="image/png,image/jpeg" :disabled="logoBusy" @change="uploadLogo" /></label>
          <div v-if="entity.logo_data" class="logo-tools full"><img :src="entity.logo_data" alt="Logo sélectionné" /><button type="button" class="light compact" :disabled="logoBusy" @click="removeLogo">Retirer le logo</button></div>
          <label class="full">En-tête personnalisé<textarea v-model="entity.header_text" rows="3" maxlength="3000" placeholder="Adresse, contacts, e-mail, mentions…" /></label>
          <template v-if="brand">
            <label class="full">Sous-titre de l’entité<input v-model="brand.subtitle" maxlength="200" /></label>
            <div v-for="(group,g) in brand.footer" :key="g" class="full foot-edit">
              <label>Titre de la rubrique<input v-model="group.title" maxlength="35" /></label>
              <label v-for="(entry,j) in group.lines" :key="j">{{ iconLabels[entry.icon] }}<input v-model="entry.text" maxlength="180" /></label>
            </div>
          </template>
          <label class="full">Pied de page personnalisé<textarea v-model="entity.footer_text" rows="3" maxlength="3000" placeholder="Coordonnées, conditions, mentions…" /></label>
          <button v-if="props.canEditIdentity && !demo && !editingId" type="button" class="light full" :disabled="historyBusy || logoBusy || imageBusy || exporting" @click="persistDefaultIdentity">Enregistrer comme identité par défaut</button>
        </div>
      </section>
      <section class="panel">
        <h2>03 · Articles et prestations</h2>
        <button type="button" class="light" @click="catalogueOpen ? catalogueOpen=false : findCatalogue()"> {{ catalogueOpen?'Fermer le catalogue':'Choisir depuis le catalogue SIME' }}</button>
        <div v-if="catalogueOpen" class="catalogue-picker">
          <p class="hint">Lecture seule du catalogue existant. Les prix restent modifiables. Aucune réservation de stock.</p>
          <label>Recherche par nom<input v-model="catalogueSearch" @keydown.enter.prevent="findCatalogue()" /></label>
          <button type="button" class="light compact" :disabled="catalogueBusy" @click="findCatalogue()">Rechercher</button>
          <p v-if="catalogueBusy" role="status">Chargement…</p><p v-if="catalogueError" role="status">{{ catalogueError }}</p>
          <div v-for="article in catalogue" :key="article.id" class="history-record">
            <div><strong>{{ article.name }}</strong><div v-for="variant in article.variants" :key="variant.id" class="variant-choice"><span>{{ variant.label || variant.reference }} · {{ variant.current_price==null?'Prix à saisir':money(variant.current_price) }}</span><button type="button" class="light compact" :disabled="imageBusy || draft.lines.length>=100" @click="addCatalogue(article,variant)">Ajouter</button></div></div>
            <button v-if="!article.variants.length" type="button" class="light compact" :disabled="imageBusy || draft.lines.length>=100" @click="addCatalogue(article)">Ajouter</button>
          </div>
          <div class="history-toolbar"><button type="button" class="light compact" :disabled="catalogueBusy || cataloguePage<=1" @click="findCatalogue(cataloguePage-1)">Précédent</button><span>{{ cataloguePage }} / {{ Math.max(1,Math.ceil(catalogueTotal/20)) }}</span><button type="button" class="light compact" :disabled="catalogueBusy || cataloguePage*20>=catalogueTotal" @click="findCatalogue(cataloguePage+1)">Suivant</button></div>
        </div>
        <label class="check"><input v-model="draft.includeImages" type="checkbox" /> Inclure les visuels des articles dans le document</label>
        <div v-for="(line, i) in draft.lines" :key="i" class="line">
          <label>Désignation<input v-model="line.description" required maxlength="300" /></label>
          <label>Unité<input v-model="line.unit" required maxlength="40" /></label>
          <label>Quantité<input v-model.number="line.quantity" type="number" min="0.001" max="100000" step="0.001" required /></label>
          <label>Prix unitaire (FCFA)<input v-model.number="line.unitPrice" type="number" min="0" max="100000000" step="1" required /></label>
          <div class="line-visual full">
            <img v-if="line.image_data" :src="line.image_data" alt="Visuel de l’article" />
            <label>Visuel facultatif (PNG / JPEG)<input type="file" accept="image/png,image/jpeg" :disabled="imageBusy" @change="uploadArticle($event,line)" /></label>
            <button v-if="line.image_data" type="button" class="light compact" :disabled="imageBusy" @click="line.image_data = null">Retirer le visuel</button>
          </div>
          <div><small>Montant</small><strong>{{ totals ? money(totals.amounts[i]!) : '—' }}</strong></div>
          <button type="button" class="light" :disabled="draft.lines.length === 1" @click="draft.lines.splice(i, 1)">Retirer</button>
        </div>
        <button type="button" class="light" :disabled="draft.lines.length >= 100" @click="draft.lines.push(newLine())">+ Ajouter une ligne</button>
      </section>
      <section class="panel fields">
        <h2 class="full">04 · Conditions commerciales</h2>
        <label>Remise (%)<input v-model.number="draft.discountRate" type="number" min="0" max="100" step="0.01" required /></label>
        <label class="check"><input v-model="draft.taxEnabled" type="checkbox" /> Ajouter une TVA (taux saisi manuellement)</label>
        <label v-if="draft.taxEnabled">Taux TVA (%)<input v-model.number="draft.taxRate" type="number" min="0" max="100" step="0.01" required /></label>
        <label>Conditions et observations<textarea v-model="draft.notes" rows="3" maxlength="1000" /></label>
      </section>
    </div>
    <aside v-if="entity" class="preview-column">
      <div class="preview-heading"><h2>Aperçu du document</h2><span>A4 · PDF / Word</span></div>
      <section class="paper" :class="{ 'sime-paper': entity.code === 'SIME' }" :style="{ '--accent': entity.accent_color, '--on-accent': accentInk }">
        <div class="paper-head">
          <div><img v-if="entity.logo_data" :src="entity.logo_data" alt="Logo de l’entité" /><h2>{{ entity.name }}</h2><p v-if="brand">{{ brand.subtitle }}</p><p class="multiline">{{ entity.header_text }}</p></div>
          <div><ul v-if="brand?.activities.length" class="activities"><li v-for="activity in brand.activities" :key="activity">{{ activity }} ·</li></ul><div class="document-type"><strong>{{ isInvoice?'FACTURE':'PRO FORMA' }}</strong><small v-if="demo || !isInvoice || invoiceExportStatus(status as InvoiceStatus)">{{ demo ? 'BROUILLON DE TEST' : isInvoice?invoiceExportStatus(status as InvoiceStatus):'BROUILLON' }}</small></div></div>
        </div>
        <h3 class="paper-title">{{ draft.title || 'Titre de la prestation' }}</h3>
        <div class="client-box"><div><small>CLIENT</small><strong class="multiline">{{ draft.customer || 'Client' }}</strong></div><div><small>DATE</small><strong>{{ draft.date.split('-').reverse().join('/') }}</strong><small>{{ isInvoice?'N° FACTURE':'RÉFÉRENCE' }}</small><span>{{ draft.reference || '—' }}</span><span v-if="isInvoice && draft.purchaseOrder?.trim()" class="bc-line"><b>BC :</b> {{ draft.purchaseOrder.trim() }}</span></div></div>
        <div class="table-scroll"><table><thead><tr><th v-if="showVisuals" scope="col">Visuel</th><th>Désignation</th><th>Unité</th><th>Qté</th><th>P.U.</th><th>Montant</th></tr></thead><tbody>
          <tr v-for="(line,i) in draft.lines" :key="i"><td v-if="showVisuals" class="visual-cell"><img v-if="line.image_data" :src="line.image_data" alt="Visuel de l’article" /></td><td>{{ line.description || 'Article / prestation' }}</td><td>{{ line.unit }}</td><td>{{ line.quantity }}</td><td>{{ money(line.unitPrice) }}</td><td>{{ totals ? money(totals.amounts[i]!) : '—' }}</td></tr>
        </tbody></table></div>
        <dl v-if="totals"><dt>Sous-total</dt><dd>{{ money(totals.subtotal) }}</dd><template v-if="draft.discountRate"><dt>Remise ({{ draft.discountRate }} %)</dt><dd>− {{ money(totals.discount) }}</dd></template><template v-if="draft.taxEnabled"><dt>TVA ({{ draft.taxRate }} %)</dt><dd>{{ money(totals.tax) }}</dd></template></dl>
        <div v-if="totals" class="net"><span>NET À PAYER</span><strong>{{ money(totals.total) }}</strong></div>
        <p v-else class="error">Vérifiez les quantités, prix et taux.</p>
        <div v-if="draft.notes"><h4>CONDITIONS ET OBSERVATIONS</h4><p class="multiline">{{ draft.notes }}</p></div>
        <div class="signature">Signature et cachet</div>
        <footer class="paper-footer">
          <div v-if="brand" class="foot-groups" :style="{ background:brand.light }">
            <section v-for="group in brand.footer.filter(g=>g.lines.some(l=>l.text.trim()))" :key="group.title"><h5>{{ group.title }}</h5><div v-for="entry in group.lines.filter(l=>l.text.trim())" :key="entry.text" class="contact-line"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="iconPaths[resolveContactIcon(entry)]" :fill="['facebook', 'twitter'].includes(resolveContactIcon(entry)) ? 'currentColor' : 'none'" :stroke="['facebook', 'twitter'].includes(resolveContactIcon(entry)) ? 'none' : 'currentColor'" /></svg><span>{{ entry.text }}</span></div></section>
            <section v-if="brand.partnerLogo"><h5>PARTENAIRE</h5><img :src="brand.partnerLogo" alt="Partenaire PUTZI" /><p v-if="brand.partnerCaption" class="multiline">{{ brand.partnerCaption }}</p></section>
          </div><p class="multiline">{{ entity.footer_text }}</p></footer>
      </section>
      <button type="submit" :disabled="!totals || logoBusy || imageBusy || exporting">{{ exporting ? 'Préparation…' : isInvoice?'Télécharger le PDF':'Télécharger le PDF brouillon' }}</button>
      <button type="button" class="light" :disabled="!totals || logoBusy || imageBusy || exporting" @click="exportWord">Télécharger Word (.docx)</button>
      <button v-if="historyReady" type="button" class="light" :disabled="historyBusy || !totals || logoBusy || imageBusy || exporting" @click="storeDocument">{{ historyBusy?'Enregistrement / chargement…':editingId?'Enregistrer les modifications':'Enregistrer dans l’historique' }}</button>
      <p class="hint">{{ demo ? 'Enregistrement facultatif sur cet appareil uniquement. Les documents de test ne sont pas synchronisés.' : 'Enregistrez le document pour le retrouver sur les autres postes autorisés.' }}</p>
    </aside>
    </form>
  </section>
</template>
<style scoped>
.proforma { display:grid; gap:16px; color:#172b42; } .eyebrow { color:#526b82; font-size:12px; margin:0 0 8px; }
.editor-layout { display:grid; grid-template-columns:minmax(0,1.1fr) minmax(0,1fr); gap:20px; align-items:start; }
.editor,.preview-column { display:grid; gap:14px; min-width:0; }
.panel { border:1px solid #dce4ec; border-radius:12px; background:#fff; padding:18px; min-width:0; }
.panel h2,.preview-heading h2 { font-size:16px; margin:0 0 12px; }
.fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; align-items:start; }
.full { grid-column:1/-1; } .section-head,.preview-heading { display:flex; justify-content:space-between; align-items:center; gap:12px; } .section-head h2,.preview-heading h2 { margin:0; }
label { display:grid; gap:5px; } input,select,textarea { width:100%; min-width:0; border:1px solid #b9c7d5; border-radius:8px; padding:9px; margin:0; font:inherit; } textarea { resize:vertical; } input[type=color] { padding:4px; }
.line { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; align-items:end; margin:0 0 14px; border-bottom:1px solid #e1e8ef; padding-bottom:14px; }
.line label:first-child { grid-column:1/-1; } .line strong { display:block; font-size:13px; } button.light { background:#e7edf3; color:#173f65; } button.light:hover:not(:disabled) { background:#d5e5f2; color:#102f4d; }
.compact { width:auto; min-height:36px; padding:7px 12px; font-size:13px; }
.logo-tools { display:flex; align-items:center; gap:12px; } .logo-tools img { max-width:140px; max-height:65px; object-fit:contain; }
.check { display:flex; align-items:center; } .check input { width:auto; } .hint { color:#536b81; font-size:13px; margin:5px 0 12px; }
.preview-heading span { font-size:12px; color:#526b82; } .paper { background:#fff; border:1px solid #dce4ec; border-top:6px solid var(--accent); border-bottom:4px solid var(--accent); border-radius:3px; padding:24px; min-height:610px; display:flex; flex-direction:column; gap:15px; overflow-wrap:anywhere; box-shadow:0 8px 20px #172b4210; }
.paper-head { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:start; gap:10px; border-bottom:1px solid #dce4ec; padding-bottom:12px; }
.paper-head h2 { margin:6px 0; font-size:19px; } .paper-head img { max-width:145px; max-height:70px; object-fit:contain; } .paper-head p,.paper p { margin:0; font-size:12px; color:#52657a; }
.document-type { background:var(--accent); color:var(--on-accent); padding:12px; border-radius:6px; display:grid; gap:3px; } .document-type strong { font-size:18px; } .document-type small { font-size:9px; letter-spacing:.5px; }
.paper-title { font-size:19px; margin:0; } .multiline { white-space:pre-wrap; }
.client-box { background:#f0f5f8; border-radius:6px; padding:12px; display:grid; grid-template-columns:1.4fr 1fr; gap:12px; font-size:12px; } .client-box div { display:grid; gap:3px; align-content:start; } .client-box span { overflow-wrap:anywhere; } .client-box small { color:#52657a; font-weight:700; font-size:10px; }
.table-scroll { overflow-x:auto; } table { width:100%; border-collapse:collapse; font-size:11px; } td,th { padding:9px 6px; text-align:left; } th { background:var(--accent); color:var(--on-accent); } tbody tr:nth-child(even) { background:#f4f7fa; } td:nth-last-child(-n+3),th:nth-last-child(-n+3) { text-align:right; }
dl { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin:0; font-size:13px; } dd { margin:0; text-align:right; } .net { background:var(--accent); color:var(--on-accent); border-radius:5px; display:flex; justify-content:space-between; gap:10px; align-items:center; padding:12px; font-size:12px; } .net strong { font-size:18px; } h4 { font-size:10px; margin:5px 0; }
.signature { text-align:right; color:#52657a; font-size:11px; padding:8px 0 35px; } .paper-footer { border-top:1px solid #dce4ec; padding-top:10px; margin-top:auto; text-align:left; color:#52657a; font-size:10px; }
.demo { padding:10px 14px; background:#fff4d5; color:#714900; border-radius:8px; margin:0; font-size:13px; }
@media(min-width:1500px) { .line { grid-template-columns:2fr 1fr 1fr; } .line label:first-child { grid-column:auto; } }
@media(max-width:1150px) { .editor-layout { grid-template-columns:1fr; } .preview-column { max-width:720px; width:100%; margin:auto; } }
@media(max-width:500px) { .fields,.line { grid-template-columns:1fr; } .paper { padding:12px; } .document-type { padding:8px; } .document-type strong { font-size:13px; } }
.activities { list-style:none; padding:0; margin:0 0 7px; text-align:right; color:var(--accent); font-size:10px; font-weight:700; }
.foot-edit { border-top:1px solid #dce4ec; display:grid; gap:7px; padding-top:8px; }
.foot-groups { display:flex; gap:8px; padding:9px; border-radius:4px; margin-bottom:10px; flex-wrap:wrap; }
.foot-groups section { flex:1; min-width:95px; border-right:1px solid #cbd5dc; padding-right:7px; }
.foot-groups section:last-child { border:0; }.foot-groups h5 { margin:0 0 5px;color:var(--accent);font-size:9px;}
.contact-line { display:flex;gap:3px; align-items:start; font-size:9px; margin-bottom:4px; }
.contact-line svg { flex:none;width:7px;height:7px;margin-top:2px;color:var(--accent); }.foot-groups img { max-width:100%;max-height:35px;object-fit:contain;}
.sime-paper { border-top:1px solid #dce4ec; border-bottom:1px solid #dce4ec; border-left:10px solid var(--accent); }
.line-visual { display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-top:5px; border:1px dashed #b9c7d5; border-radius:8px; padding:8px; } .line-visual img { width:56px; height:56px; object-fit:contain; } .line-visual label { flex:1; min-width:130px; } .visual-cell { width:55px; min-width:42px; } .visual-cell img { max-width:48px; max-height:48px; object-fit:contain; display:block; margin:auto; }
.history-toolbar { display:flex;flex-wrap:wrap;align-items:center;gap:8px; }
.history-record { display:flex; justify-content:space-between; align-items:center;gap:12px;border-bottom:1px solid #dce4ec;padding:10px 0;overflow-wrap:anywhere; }
.history-record p {margin:3px 0;font-size:13px;color:#52657a;}
.catalogue-picker {margin:12px 0;padding:12px;background:#f0f5f8;border-radius:8px;}
.variant-choice {display:flex;align-items:center;justify-content:space-between;gap:8px;margin:5px 0;font-size:13px;}
.notice { color:#176658; background:#edf5f1;padding:10px;border-radius:8px; }
</style>
