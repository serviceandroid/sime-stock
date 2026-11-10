<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CataloguePhoto from './CataloguePhoto.vue'
import {
  downloadPublicCatalogue,
  getPublicInfo,
  getPublicProducts,
  type PublicProduct,
} from '../lib/publicCatalogue'
import type { Company, Lookup } from '../lib/exportCatalogue'

const company = ref<Company | null>(null)
const categories = ref<Lookup[]>([])
const products = ref<PublicProduct[]>([])
const query = ref('')
const category = ref('')
const page = ref(1)
const total = ref(0)
const loading = ref(true)
const infoError = ref(false)
const listError = ref(false)
const pdfBusy = ref(false)
const pdfStatus = ref('')
const pdfError = ref(false)
const showPrices = ref(true)
const results = ref<HTMLElement | null>(null)
const size = 12
const pages = computed(() => Math.max(1, Math.ceil(total.value / size)))
const companyName = computed(() => company.value?.name?.trim() || 'SIME TOGO')
const phone = computed(() => company.value?.phone_primary?.replace(/[^+\d]/g, '') || '')
let controller: AbortController | undefined
let debounce: ReturnType<typeof setTimeout> | undefined

async function loadInfo() {
  infoError.value = false
  try {
    const info = await getPublicInfo()
    company.value = info.company
    categories.value = info.categories
  } catch {
    infoError.value = true
  }
}

async function loadProducts() {
  controller?.abort()
  const request = new AbortController()
  controller = request
  loading.value = true
  listError.value = false
  try {
    const data = await getPublicProducts(
      page.value,
      size,
      query.value,
      category.value,
      request.signal,
    )
    if (request.signal.aborted) return
    const last = Math.max(1, Math.ceil(data.total / size))
    if (page.value > last) {
      page.value = last
      void loadProducts()
      return
    }
    total.value = data.total
    products.value = data.products
  } catch {
    if (!request.signal.aborted) listError.value = true
  } finally {
    if (!request.signal.aborted) loading.value = false
  }
}

watch([query, category], () => {
  clearTimeout(debounce)
  controller?.abort()
  page.value = 1
  loading.value = true
  debounce = setTimeout(() => void loadProducts(), 220)
})

async function goToPage(next: number) {
  if (next < 1 || next > pages.value || loading.value) return
  page.value = next
  void loadProducts()
  await nextTick()
  results.value?.focus()
}

function formatPrice(value: number | null) {
  if (value == null) return 'Sur demande'
  const currency = company.value?.currency || 'XOF'
  return (
    new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(Number(value)) +
    ' ' +
    (currency === 'XOF' ? 'FCFA' : currency)
  )
}

async function downloadPdf() {
  if (pdfBusy.value) return
  pdfBusy.value = true
  pdfError.value = false
  try {
    const result = await downloadPublicCatalogue(
      company.value ?? {
        name: companyName.value,
        description: null,
        address: null,
        phone_primary: null,
        phone_secondary: null,
        email: null,
        website: null,
        logo_path: null,
        currency: 'XOF',
      },
      {
        showPrices: showPrices.value,
        onProgress: (message) => {
          pdfStatus.value = message
        },
      },
    )
    pdfStatus.value = result.warnings.length
      ? 'PDF généré. Certaines photos ne sont pas disponibles.'
      : 'Téléchargement du PDF lancé.'
  } catch {
    pdfError.value = true
    pdfStatus.value = 'Le PDF n’a pas pu être généré. Réessayez dans un instant.'
  } finally {
    pdfBusy.value = false
  }
}

function clearFilters() {
  query.value = ''
  category.value = ''
}

function retry() {
  void loadInfo()
  void loadProducts()
}

onMounted(retry)
onBeforeUnmount(() => {
  controller?.abort()
  clearTimeout(debounce)
})
</script>

<template>
  <div class="public-catalogue">
    <header class="topbar">
      <a class="wordmark" href="#/catalogue" aria-label="Accueil du catalogue SIME">
        <span class="mark" aria-hidden="true">S</span>
        <span>{{ companyName }}</span>
      </a>
      <RouterLink class="nav-link" to="/"
        >Espace administration <span aria-hidden="true">↗</span></RouterLink
      >
    </header>

    <main>
      <section class="hero" aria-labelledby="catalogue-title">
        <div class="hero-inner">
          <div>
            <p class="kicker">SIME TOGO / GAMME PROFESSIONNELLE</p>
            <h1 id="catalogue-title">Catalogue<br />produits &amp; matériels</h1>
            <p class="lead">
              Explorez la gamme, comparez les formats et retrouvez les références utiles à votre
              activité.
            </p>
            <a href="#produits" class="browse" @click.prevent="results?.focus()"
              >Explorer les produits <span aria-hidden="true">↓</span></a
            >
          </div>
          <aside class="pdf-card" aria-labelledby="pdf-title">
            <div class="pdf-badge">PDF · A4</div>
            <h2 id="pdf-title">Le catalogue à emporter</h2>
            <p>Téléchargez la gamme complète, prête à consulter ou à partager.</p>
            <label class="price-choice">
              <input v-model="showPrices" type="checkbox" :disabled="pdfBusy" />
              Inclure les prix de vente
            </label>
            <button
              class="download"
              type="button"
              :disabled="pdfBusy || listError"
              @click="downloadPdf"
            >
              {{ pdfBusy ? 'Préparation du PDF…' : 'Télécharger le catalogue PDF' }}
            </button>
            <p v-if="pdfStatus" class="pdf-status" :role="pdfError ? 'alert' : 'status'">
              {{ pdfStatus }}
            </p>
          </aside>
        </div>
      </section>

      <section
        id="produits"
        ref="results"
        class="inventory"
        tabindex="-1"
        aria-labelledby="products-heading"
      >
        <p class="section-label">LA COLLECTION</p>
        <h2 id="products-heading">Trouvez votre produit</h2>
        <div class="filters">
          <div>
            <label for="catalogue-search">Nom du produit</label>
            <input
              id="catalogue-search"
              v-model="query"
              type="search"
              maxlength="100"
              placeholder="Ex. nettoyant, balai…"
            />
          </div>
          <div>
            <label for="catalogue-category">Catégorie</label>
            <select id="catalogue-category" v-model="category">
              <option value="">Toutes les catégories</option>
              <option v-for="item in categories" :key="item.id" :value="item.id">
                {{ item.name }}
              </option>
            </select>
          </div>
        </div>
        <p v-if="infoError && !listError" class="state" role="status">
          Les coordonnées et catégories sont momentanément indisponibles.
        </p>
        <p v-if="loading" class="state" role="status">Chargement des produits…</p>
        <div v-else-if="listError" class="state">
          <p role="alert">Le catalogue est momentanément indisponible.</p>
          <button class="outline" type="button" @click="retry">Réessayer</button>
        </div>
        <div v-else-if="!products.length" class="state">
          <p>
            {{
              query || category
                ? 'Aucun produit ne correspond à votre recherche.'
                : 'Aucun produit n’est publié pour le moment.'
            }}
          </p>
          <button
            v-if="query || category"
            class="outline"
            type="button"
            @click="clearFilters"
          >
            Effacer les filtres
          </button>
        </div>
        <template v-else>
          <p class="count" role="status">
            {{ total }} {{ total === 1 ? 'référence' : 'références' }}
          </p>
          <div class="product-grid">
            <article v-for="product in products" :key="product.id" class="product-card">
              <CataloguePhoto
                :key="product.image_path || product.id"
                class="product-image"
                :path="product.image_path"
                :name="product.name"
              />
              <div class="product-body">
                <p class="category">
                  {{
                    product.category_name ||
                    (product.item_type === 'equipment' ? 'Matériel' : 'Produit')
                  }}
                </p>
                <h3>{{ product.name }}</h3>
                <p v-if="product.brand_name" class="brand-name">{{ product.brand_name }}</p>
                <p v-if="product.short_description" class="summary">
                  {{ product.short_description }}
                </p>
                <details>
                  <summary>Voir la fiche</summary>
                  <div class="details">
                    <template
                      v-for="[label, value] in [
                        ['Description', product.description],
                        ['Caractéristiques', product.technical_details],
                        ['Utilisation', product.usage_instructions],
                        ['Précautions', product.safety_notes],
                      ]"
                      :key="label"
                    >
                      <div v-if="value">
                        <h4>{{ label }}</h4>
                        <p>{{ value }}</p>
                      </div>
                    </template>
                    <div v-if="product.variants.length">
                      <h4>Formats de vente</h4>
                      <ul class="variants">
                        <li v-for="variant in product.variants" :key="variant.id">
                          <strong>{{ variant.label || variant.sales_unit || 'Format' }}</strong>
                          <small
                            >{{ variant.reference
                            }}<template v-if="variant.label && variant.sales_unit">
                              · {{ variant.sales_unit }}</template
                            ></small
                          >
                          <span
                            >{{ formatPrice(variant.current_price) }}
                            <s
                              v-if="
                                variant.old_price != null &&
                                variant.current_price != null &&
                                Number(variant.old_price) > Number(variant.current_price)
                              "
                              >{{ formatPrice(variant.old_price) }}</s
                            >
                          </span>
                        </li>
                      </ul>
                    </div>
                    <p v-else>Contactez-nous pour connaître les formats et les tarifs.</p>
                  </div>
                </details>
              </div>
            </article>
          </div>
          <nav v-if="pages > 1" class="pagination" aria-label="Pages du catalogue">
            <button
              type="button"
              class="outline"
              :disabled="page === 1"
              @click="goToPage(page - 1)"
            >
              Précédent
            </button>
            <span>Page {{ page }} sur {{ pages }}</span>
            <button
              type="button"
              class="outline"
              :disabled="page >= pages"
              @click="goToPage(page + 1)"
            >
              Suivant
            </button>
          </nav>
        </template>
      </section>
    </main>

    <footer class="catalogue-footer">
      <div class="footer-inner">
        <div>
          <CataloguePhoto
            v-if="company?.logo_path"
            :key="company.logo_path"
            class="company-logo"
            :path="company.logo_path"
            :name="companyName"
            logo
          />
          <strong>{{ companyName }}</strong>
          <p v-if="company?.address">{{ company.address }}</p>
        </div>
        <div class="footer-links">
          <a v-if="phone" :href="'tel:' + phone">{{ company?.phone_primary }}</a>
          <a v-if="company?.email" :href="'mailto:' + company.email">{{ company.email }}</a>
          <RouterLink to="/">Retour à la connexion →</RouterLink>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.public-catalogue {
  background: #f5f7fa;
  color: #162a3e;
  min-height: 100vh;
}
.topbar,
.hero-inner,
.inventory,
.footer-inner {
  width: min(1200px, 100% - 56px);
  margin-inline: auto;
}
.topbar {
  display: flex;
  justify-content: space-between;
  gap: 14px;
  align-items: center;
  padding-block: 16px;
}
.wordmark,
.nav-link,
.browse {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
  font-weight: 750;
}
.wordmark {
  color: #173f65;
  overflow-wrap: anywhere;
}
.mark {
  display: grid;
  place-items: center;
  flex: 0 0 38px;
  height: 38px;
  border-radius: 11px;
  background: #173f65;
  color: white;
  font-size: 1.25rem;
}
.nav-link {
  color: #173f65;
  border: 1px solid #c7d5e2;
  border-radius: 10px;
  padding: 10px 13px;
  font-size: 0.9rem;
}
.nav-link:hover,
.outline:hover:not(:disabled) {
  background: #dce9f5;
  color: #173f65;
}
.hero {
  background: radial-gradient(ellipse at 82% 8%, #2b5575 0%, transparent 58%), #122d47;
  color: #fff;
  overflow: hidden;
}
.hero-inner {
  display: grid;
  grid-template-columns: 1.55fr 1fr;
  align-items: center;
  gap: clamp(26px, 6vw, 84px);
  padding-block: clamp(40px, 8vw, 104px);
}
.kicker,
.section-label,
.category {
  margin: 0 0 10px;
  font-weight: 800;
  font-size: 0.72rem;
  letter-spacing: 0.1em;
}
.kicker {
  color: #a8d4f0;
}
.hero h1 {
  font-size: clamp(2.25rem, 5.6vw, 4.75rem);
  line-height: 1.02;
  letter-spacing: -0.055em;
  margin: 0;
}
.lead {
  max-width: 38ch;
  color: #d7e7f3;
  line-height: 1.65;
  font-size: 1.06rem;
  margin: 20px 0 24px;
}
.browse {
  color: #fff;
  border-bottom: 1px solid #8cacc4;
  padding-bottom: 5px;
}
.pdf-card {
  border: 1px solid #7793a6;
  background: #fff;
  color: #162a3e;
  border-radius: 20px;
  padding: clamp(20px, 4vw, 32px);
  box-shadow: 0 16px 55px #071f35a0;
}
.pdf-badge {
  display: inline-block;
  font-size: 0.75rem;
  font-weight: 800;
  color: #173f65;
  border-radius: 8px;
  background: #e6f1fa;
  padding: 6px 10px;
}
.pdf-card h2 {
  margin: 12px 0 7px;
  font-size: 1.35rem;
}
.pdf-card p {
  line-height: 1.5;
  color: #52697a;
  margin: 0 0 15px;
}
.price-choice {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 12px 0;
}
.price-choice input {
  width: 17px;
  height: 17px;
  min-height: 0;
  margin: 0;
  accent-color: #173f65;
}
.pdf-card .pdf-status {
  margin: 12px 0 0;
  font-size: 0.88rem;
}
.inventory {
  padding-block: clamp(32px, 6vw, 68px);
  scroll-margin-top: 20px;
}
.inventory h2 {
  margin: 0 0 18px;
  font-size: clamp(1.7rem, 3vw, 2.45rem);
  letter-spacing: -0.035em;
}
.section-label,
.category {
  color: #355e7c;
}
.filters {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 14px;
  padding: 16px;
  background: white;
  border: 1px solid #dce5ed;
  border-radius: 16px;
}
.filters label {
  display: block;
  margin-bottom: 6px;
}
.filters input,
.filters select {
  margin: 0;
  width: 100%;
  min-height: 46px;
  border: 1px solid #b9c7d5;
  border-radius: 10px;
  background: white;
  color: inherit;
  padding: 8px 12px;
  font: inherit;
}
.state {
  padding: 24px;
  margin-top: 18px;
  background: white;
  border-radius: 14px;
  color: #52697a;
}
.count {
  color: #52697a;
  margin: 18px 0 12px;
}
.product-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: stretch;
  gap: 18px;
}
.product-card {
  display: flex;
  flex-direction: column;
  background: white;
  border: 1px solid #dae4ee;
  border-radius: 17px;
  overflow: hidden;
  transition:
    box-shadow 0.22s,
    transform 0.22s;
  min-width: 0;
}
.product-card:hover {
  box-shadow: 0 14px 30px #173f6514;
  transform: translateY(-3px);
}
.product-image {
  flex: none;
  aspect-ratio: 4/3;
  background: linear-gradient(145deg, #f2f7fb, #e9eff5);
  padding: 16px;
}
.product-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 17px;
  overflow-wrap: anywhere;
}
.product-body h3 {
  margin: 0;
  line-height: 1.25;
  font-size: 1.19rem;
}
.brand-name,
.summary {
  color: #52697a;
  margin: 8px 0;
  line-height: 1.5;
}
.summary {
  white-space: pre-line;
}
.product-body > :nth-last-child(2) {
  margin-bottom: 12px;
}
.product-body > details {
  margin-top: auto;
  border-top: 1px solid #dce5ed;
  padding-top: 10px;
}
summary {
  cursor: pointer;
  font-weight: 750;
  color: #173f65;
}
.details p {
  margin: 4px 0 12px;
  line-height: 1.55;
  white-space: pre-line;
}
.details h4 {
  margin: 13px 0 3px;
}
.variants {
  display: grid;
  gap: 8px;
  list-style: none;
  margin: 0;
  padding: 0;
}
.variants li {
  display: grid;
  gap: 3px;
  border-radius: 9px;
  padding: 10px;
  background: #f0f5f9;
}
.variants small,
.variants s {
  color: #52697a;
}
.variants s {
  margin-left: 6px;
  font-size: 0.83em;
}
.pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 22px;
}
.outline {
  width: auto;
  background: white;
  color: #173f65;
  border: 1px solid #c5d4e2;
}
.catalogue-footer {
  margin: 0;
  text-align: left;
  background: #122d47;
  color: #fff;
  font-size: 0.95rem;
}
.footer-inner {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  align-items: center;
  gap: 18px;
  padding-block: 26px;
}
.footer-inner p {
  margin: 7px 0 0;
  color: #d7e7f3;
}
.footer-links {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.footer-links a {
  color: #fff;
  text-underline-offset: 3px;
  overflow-wrap: anywhere;
}
.company-logo {
  width: 72px;
  height: 48px;
  background: white;
  border-radius: 7px;
  padding: 4px;
  margin-bottom: 8px;
}
a:focus-visible,
select:focus-visible,
summary:focus-visible,
.inventory:focus-visible {
  outline: 3px solid #689fcc;
  outline-offset: 4px;
}
@media (max-width: 820px) {
  .hero-inner {
    grid-template-columns: 1fr;
  }
  .pdf-card {
    max-width: 480px;
  }
  .product-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 520px) {
  .topbar,
  .hero-inner,
  .inventory,
  .footer-inner {
    width: calc(100% - 30px);
  }
  .product-grid,
  .filters {
    grid-template-columns: 1fr;
  }
  .nav-link {
    padding: 8px;
    font-size: 0.79rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .product-card {
    transition: none;
  }
  .product-card:hover {
    transform: none;
  }
}
</style>
