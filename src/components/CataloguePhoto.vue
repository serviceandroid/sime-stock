<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { publicSupabase } from '../lib/supabase'

const props = defineProps<{ path: string | null; name: string; logo?: boolean }>()
const frame = ref<HTMLElement | null>(null)
const url = ref('')
let observer: IntersectionObserver | undefined
let active = true

async function load() {
  if (!props.path) return
  try {
    const { data, error } = await publicSupabase.storage
      .from(props.logo ? 'company-assets' : 'product-images')
      .download(props.path)
    if (active && data && !error && /^image\/(jpeg|png|webp)$/i.test(data.type)) {
      url.value = URL.createObjectURL(data)
    }
  } catch {
    // Le produit reste consultable sans photo.
  }
}

onMounted(() => {
  if (!frame.value || !props.path) return
  if (!('IntersectionObserver' in window) || props.logo) {
    void load()
    return
  }
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer?.disconnect()
        void load()
      }
    },
    { rootMargin: '200px' },
  )
  observer.observe(frame.value)
})

onBeforeUnmount(() => {
  active = false
  observer?.disconnect()
  if (url.value) URL.revokeObjectURL(url.value)
})
</script>

<template>
  <div ref="frame" class="catalogue-photo">
    <img v-if="url" :src="url" :alt="name" decoding="async" />
    <span v-else-if="!logo">Photo non disponible</span>
    <span v-else>{{ name }}</span>
  </div>
</template>

<style scoped>
.catalogue-photo {
  display: grid;
  place-items: center;
  overflow: hidden;
}
img {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 0;
  object-fit: contain;
}
span {
  font-size: 0.8rem;
  color: #52697a;
  text-align: center;
  padding: 8px;
}
</style>
