import { createRouter, createWebHistory } from 'vue-router'
import TripsPage from '@/pages/TripsPage.vue'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'trips', component: TripsPage },
    {
      path: '/trips/:id(\\d+)',
      name: 'trip',
      component: () => import('@/pages/TripDetailsPage.vue'),
      props: (route) => ({ id: Number(route.params.id) }),
    },
    { path: '/:pathMatch(.*)*', redirect: { name: 'trips' } },
  ]
})
