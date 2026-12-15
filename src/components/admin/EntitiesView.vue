<script setup lang="ts">
import DocumentFooter from './DocumentFooter.vue'
import {showDocumentName,documentSubtitle} from '../../lib/documentBrand'
import { computed, onMounted, ref } from 'vue'
import { emptyEntity, listEntities, readLogo, saveEntity, type AdminEntity, type EntityDraft } from '../../lib/adminEntities'

const entities = ref<AdminEntity[]>([])
const draft = ref<EntityDraft>(emptyEntity())
const selected = ref<string | null>(null)
const busy = ref(false)
const ready = ref(false)
const error = ref('')
const notice = ref('')
const initial = ref(JSON.stringify(draft.value))
const brand = computed(() => entities.value.find(e=>e.id===selected.value)?.document_brand??undefined)
const dirty = computed(() => JSON.stringify(draft.value) !== initial.value)
function choose(entity?: AdminEntity) {
  if (dirty.value && !window.confirm('Abandonner les modifications non enregistrées ?')) return
  selected.value = entity?.id ?? null
  if (entity) {
    const { id: _id, document_brand: _brand, ...fields } = entity
    draft.value = fields
  } else draft.value = emptyEntity()
  initial.value = JSON.stringify(draft.value)
  error.value = ''
  notice.value = ''
}
async function load() {
  busy.value = true
  error.value = ''
  try {
    entities.value = await listEntities()
    choose(entities.value.find(e => e.code === 'SIME') ?? entities.value[0])
    ready.value = true
  } catch (e) {
    error.value = 'Chargement impossible. Vérifiez que la migration du lot 1 a été installée sur la base de test. ' + (e instanceof Error ? e.message : '')
  } finally { busy.value = false }
}
async function upload(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  busy.value = true
  error.value = ''
  try { draft.value.logo_data = await readLogo(file) }
  catch (e) { error.value = e instanceof Error ? e.message : 'Logo illisible.' }
  finally { busy.value = false; input.value = '' }
}
async function save() {
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    const saved = await saveEntity(selected.value, draft.value)
    entities.value = [...entities.value.filter(e => e.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    initial.value = JSON.stringify(draft.value)
    choose(saved)
    notice.value = 'Entité enregistrée.'
  } catch (e) { error.value = e instanceof Error ? e.message : 'Enregistrement impossible.' }
  finally { busy.value = false }
}
onMounted(load)
</script>
<template>
  <section class="admin">
    <header><p class="kicker">GESTION ADMINISTRATIVE · LOT 1</p><h1>Entités et identité documentaire</h1><p>Préparez les coordonnées et l’apparence des documents de chaque activité.</p></header>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="notice" class="success" role="status">{{ notice }}</p>
    <p v-if="busy" role="status">Chargement ou traitement…</p>
    <button v-if="!ready && !busy" @click="load">Réessayer</button>
    <div v-if="ready" class="workspace">
      <aside class="panel">
        <h2>Entités</h2>
        <button v-for="e in entities" :key="e.id" type="button" class="entity" :class="{ current: selected === e.id }" :disabled="busy" :aria-pressed="selected === e.id" @click="choose(e)">
          <strong>{{ e.name }}</strong><small>{{ e.code }} · {{ e.is_active ? 'Active' : 'Inactive' }}</small>
        </button>
        <button type="button" :disabled="busy" @click="choose()">+ Nouvelle entité</button>
      </aside>
      <div class="panel">
        <h2>{{ selected ? 'Modifier l’entité' : 'Nouvelle entité' }}</h2>
        <form @submit.prevent="save">
          <fieldset :disabled="busy">
            <label>Code permanent<input v-model="draft.code" :readonly="selected !== null" required maxlength="24" /></label>
            <label>Nom affiché<input v-model="draft.name" required maxlength="160" /></label>
            <label>Activité<textarea v-model="draft.activity" maxlength="1000" rows="2" /></label>
            <label>En-tête (coordonnées, adresse, mentions)<textarea v-model="draft.header_text" maxlength="3000" rows="4" /></label>
            <label>Pied de page<textarea v-model="draft.footer_text" maxlength="3000" rows="4" /></label>
            <label>Couleur principale<input v-model="draft.accent_color" type="color" /></label>
            <label>Logo (PNG / JPEG, 500 Kio maximum)<input type="file" accept="image/png,image/jpeg" @change="upload" /></label>
            <button v-if="draft.logo_data" type="button" class="secondary" @click="draft.logo_data = null">Retirer le logo</button>
            <label class="check"><input v-model="draft.is_active" type="checkbox" /> Entité active</label>
            <button type="submit" :disabled="!dirty">Enregistrer</button>
          </fieldset>
        </form>
      </div>
      <div class="panel preview">
        <h2>Aperçu de l’identité</h2>
        <div class="paper" :style="{ borderTopColor: draft.accent_color }">
          <img v-if="draft.logo_data" :src="draft.logo_data" alt="Logo de l’entité" />
          <h3 v-if="showDocumentName(draft,brand)">{{ draft.name || 'Nom de l’entité' }}</h3>
          <p v-if="brand?.subtitle">{{documentSubtitle(draft.code,brand)}}</p>
          <p>{{ draft.header_text || 'Coordonnées à renseigner' }}</p>
          <div class="sample">APERÇU · DOCUMENT NON ÉMIS</div>
          <DocumentFooter :entity="draft" :brand="brand"/>
        </div>
        <small>Configuration interne uniquement. Aucun document fiscal ni mouvement de stock n’est généré.</small>
      </div>
    </div>
  </section>
</template>
<style scoped>
.admin { display:grid; gap:18px; }
.kicker { font-size:12px; letter-spacing:1.5px; font-weight:700; color:#536b81; }
.workspace { display:grid; grid-template-columns:minmax(160px, .75fr) minmax(260px, 1.5fr) minmax(200px, 1fr); gap:14px; align-items:start; }
.panel { min-width:0; background:white; border:1px solid #dce4ec; padding:16px; border-radius:12px; }
h2 { font-size:17px; margin:0 0 14px; }
.entity { text-align:left; background:#f0f4f8; color:#173f65; margin-bottom:10px; display:grid; gap:4px; }
.entity.current, .entity:not(:disabled):hover, .entity:not(:disabled):focus-visible { background:#173f65; color:white; }
.entity small { font-weight:400; }
fieldset { border:0; margin:0; padding:0; min-width:0; display:grid; gap:12px; }
label { display:grid; gap:5px; }
input, textarea { width:100%; border:1px solid #b9c7d5; border-radius:8px; padding:9px; margin:0; font:inherit; }
textarea { resize:vertical; }
input[type=color] { padding:4px; }
.check { display:flex; align-items:center; gap:8px; }
.check input { width:auto; min-height:0; }
.secondary { background:#e7edf3; color:#173f65; }
.paper { border:1px solid #e0e7ef; border-top:5px solid; min-height:330px; padding:15px; overflow-wrap:anywhere; display:flex; flex-direction:column; }
.paper img { max-width:100%; max-height:90px; object-fit:contain; align-self:flex-start; }
.paper p { white-space:pre-wrap; font-size:12px; }
.sample { flex:1; display:grid; place-items:center; text-align:center; color:#64748b; font-size:12px; margin:20px 0; border:1px dashed #c9d4df; }
.foot { border-top:1px solid #c9d4df; padding-top:10px; }
@media(max-width:1100px) { .workspace { grid-template-columns:minmax(160px,1fr) minmax(240px,2fr); } .preview { grid-column:1/-1; } }
@media(max-width:700px) { .workspace { grid-template-columns:1fr; } }
</style>
