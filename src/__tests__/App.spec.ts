import { flushPromises, mount } from '@vue/test-utils'
import { describe, it, expect, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '../App.vue'

const { getSession, getPublicProducts, downloadPublicCatalogue } = vi.hoisted(() => ({
  getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
  getPublicProducts: vi.fn(async () => ({
    products: [
      {
        id: 'product-1',
        name: 'Balai professionnel',
        category_name: 'Entretien',
        short_description: 'Balai à usage professionnel',
        image_path: null,
        variants: [
          {
            id: 'variant-1',
            label: 'Carton de 6',
            reference: 'BAL-06',
            sales_unit: 'carton',
            current_price: 15000,
            old_price: null,
          },
        ],
      },
    ],
    total: 1,
  })),
  downloadPublicCatalogue: vi.fn(async () => ({ productCount: 1, warnings: [] })),
}))

vi.mock('../lib/supabase', () => ({
  supabase: { auth: { getSession, onAuthStateChange: vi.fn(() => ({data:{subscription:{unsubscribe:vi.fn()}}})) } },
  publicSupabase: {},
}))

vi.mock('../lib/publicCatalogue', () => ({
  getPublicInfo: async () => ({
    company: null,
    categories: [{ id: 'entretien', name: 'Entretien' }],
  }),
  getPublicProducts,
  downloadPublicCatalogue,
}))

describe('Catalogue public', () => {
  it('ouvre le catalogue sans session, demande un PDF sans prix et revient à la connexion', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'login', component: { render: () => null } },
        {
          path: '/catalogue',
          name: 'catalogue',
          component: () => import('../components/PublicCatalogue.vue'),
        },
      ],
    })
    await router.push('/')
    const wrapper = mount(App, { global: { plugins: [router] } })
    try {
      await flushPromises()
      expect(wrapper.find('#email').exists()).toBe(true)
      await wrapper.get('a.catalogue-entry').trigger('click')
      await vi.waitFor(() => expect(wrapper.text()).toContain('Balai professionnel'))
      expect(wrapper.find('#password').exists()).toBe(false)
      expect(wrapper.get('.variants').text()).toContain('BAL-06')
      expect(getPublicProducts).toHaveBeenCalledWith(1, 12, '', '', expect.anything())

      await wrapper.get('input[type="checkbox"]').setValue(false)
      await wrapper.get('button.download').trigger('click')
      await flushPromises()
      expect(downloadPublicCatalogue).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'SIME TOGO' }),
        expect.objectContaining({ showPrices: false }),
      )
      expect(wrapper.text()).toContain('Téléchargement du PDF lancé.')

      await wrapper.get('a.nav-link').trigger('click')
      await flushPromises()
      expect(wrapper.find('#password').exists()).toBe(true)
    } finally {
      wrapper.unmount()
    }
  })
})
