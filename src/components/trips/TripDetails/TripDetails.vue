<script setup lang="ts">
import { ref, watch } from 'vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import Tag from 'primevue/tag'
import { useRouter } from 'vue-router'
import { formatDateRange, formatDateTime } from '@/helpers/dates.ts'
import { formatMoney, pluralize } from '@/helpers/format.ts'
import { useLatestRequest } from '@/helpers/requests.ts'
import { CURRENT_USER_ID, getUserTrip, travelModeLabel, type TripDetails } from '@/services/trips.ts'
import TripCountdownTag from '@/components/commons/TripCountdownTag/TripCountdownTag.vue'
import TripPlan from '@/components/trips/TripPlan/TripPlan.vue'

const props = defineProps<{ id: number }>()

const router = useRouter()

const trip = ref<TripDetails | null>(null)
const loading = ref(false)
const notFound = ref(false)
const loadError = ref('')

const latestRequest = useLatestRequest()

async function loadTrip() {
  const signal = latestRequest.next()

  loading.value = true
  notFound.value = false
  loadError.value = ''

  try {
    trip.value = await getUserTrip(props.id, CURRENT_USER_ID, signal)
    notFound.value = trip.value === null
  } catch {
    if (!signal.aborted) loadError.value = 'Could not load this trip.'
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

watch(() => props.id, loadTrip, { immediate: true })

function backToTrips() {
  if (window.history.state?.back) router.back()
  else router.push({ name: 'trips' })
}
</script>

<template>
  <main class="trip-page">
    <Button class="back-button" type="button" text icon="pi pi-arrow-left" label="All trips" @click="backToTrips" />

    <div v-if="loading" class="trip-loading">
      <ProgressSpinner aria-label="Loading trip" />
    </div>

    <Message v-else-if="notFound" severity="warn" :closable="false">
      This trip doesn't exist or was removed.
    </Message>

    <Message v-else-if="loadError" severity="error" :closable="false">
      {{ loadError }}
      <Button type="button" label="Try again" link size="small" @click="loadTrip" />
    </Message>

    <template v-else-if="trip">
      <header class="trip-header">
        <h1 class="trip-title">{{ trip.title }}</h1>
        <TripCountdownTag :start-date="trip.startDate" :end-date="trip.endDate" />
      </header>

      <Card class="trip-facts">
        <template #content>
          <dl class="facts">
            <div class="fact">
              <dt class="text-muted"><i class="pi pi-map-marker" aria-hidden="true"></i> Location</dt>
              <dd>{{ trip.location.city }}, {{ trip.location.country }}</dd>
            </div>
            <div class="fact">
              <dt class="text-muted"><i class="pi pi-calendar" aria-hidden="true"></i> Dates</dt>
              <dd><time :datetime="trip.startDate">{{ formatDateRange(trip.startDate, trip.endDate) }}</time></dd>
            </div>
            <div class="fact">
              <dt class="text-muted"><i class="pi pi-wallet" aria-hidden="true"></i> Budget</dt>
              <dd>{{ formatMoney(trip.budgetAmount, trip.currency) }}</dd>
            </div>
            <div class="fact">
              <dt class="text-muted"><i class="pi pi-users" aria-hidden="true"></i> Travellers</dt>
              <dd>{{ pluralize(trip.travelersCount, 'person', 'people') }}</dd>
            </div>
            <div class="fact">
              <dt class="text-muted"><i class="pi pi-compass" aria-hidden="true"></i> Getting around</dt>
              <dd>{{ travelModeLabel(trip.travelMode) }}</dd>
            </div>
            <div class="fact">
              <dt class="text-muted"><i class="pi pi-clock" aria-hidden="true"></i> Created</dt>
              <dd><time :datetime="trip.createdAt">{{ formatDateTime(trip.createdAt) }}</time></dd>
            </div>
          </dl>
        </template>
      </Card>

      <Card class="trip-categories">
        <template #title>Interests</template>
        <template #content>
          <div v-if="trip.categories.length" class="category-tags">
            <Tag v-for="category in trip.categories" :key="category.id" :value="category.name" severity="secondary" rounded />
          </div>
          <p v-else class="text-muted">No categories chosen.</p>
        </template>
      </Card>

      <TripPlan :trip-id="trip.id" :travel-mode="trip.travelMode" />
    </template>
  </main>
</template>

<style scoped lang="scss">
@use '../../../assets/tokens' as tokens;

.trip-page {
  width: min(tokens.$page-max-width, calc(100% - tokens.$page-inset));
  margin: 0 auto;
  padding: tokens.$space-lg 0 tokens.$space-xxl;
}

.back-button {
  margin: 0 0 tokens.$space-lg calc(-1 * var(--p-button-text-padding-x, .75rem));
}

.trip-loading {
  display: flex;
  justify-content: center;
  padding: tokens.$space-xxl 0;
}

.trip-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: tokens.$space-md;
  margin-bottom: tokens.$space-lg;
}

.trip-title {
  margin: 0;
}

.trip-facts {
  margin-bottom: tokens.$space-md;
}

.facts {
  display: grid;
  gap: tokens.$space-md;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin: 0;
}

.fact {
  dt {
    display: flex;
    align-items: center;
    gap: .375rem;
    margin-bottom: .25rem;
    font-size: tokens.$font-size-sm;
  }

  dd {
    display: flex;
    flex-direction: column;
    margin: 0;
    font-size: 1.125rem;
    font-weight: 600;
  }
}

.category-tags {
  display: flex;
  flex-wrap: wrap;
  gap: tokens.$space-xs;
}

.trip-categories {
  margin-bottom: tokens.$space-md;

  p {
    margin: 0;
  }
}
</style>
