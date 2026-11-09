<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Divider from 'primevue/divider'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Paginator, { type PageState } from 'primevue/paginator'
import ProgressSpinner from 'primevue/progressspinner'
import Tag from 'primevue/tag'
import Toolbar from 'primevue/toolbar'
import { pluralize } from '@/helpers/format.ts'
import { useLatestRequest } from '@/helpers/requests.ts'
import { CURRENT_USER_ID, getUserTrips, TRIP_SEARCH_MAX_LENGTH, TRIPS_PAGE_SIZE, type TripSummary } from '@/services/trips.ts'
import TripsList from '../TripsList/TripsList.vue'

const CreateTripDialog = defineAsyncComponent(() => import('../CreateTripDialog/CreateTripDialog.vue'))
const isCreateDialogOpen = ref(false)

const trips = ref<TripSummary[]>([])
const totalTrips = ref(0)
const loading = ref(false)
const loadError = ref('')

const route = useRoute()
const router = useRouter()

const queryString = (value: unknown) => (typeof value === 'string' ? value : '')

const search = ref(queryString(route.query.search))
const page = ref(Math.max(Number(queryString(route.query.page)) - 1 || 0, 0))

const searchTerm = computed(() => search.value.trim())

const tripCountLabel = computed(() => pluralize(totalTrips.value, 'trip'))

function syncUrl() {
  router.replace({
    query: {
      ...route.query,
      search: searchTerm.value || undefined,
      page: page.value > 0 ? String(page.value + 1) : undefined,
    },
  })
}

const latestRequest = useLatestRequest()

async function loadTrips() {
  const signal = latestRequest.next()

  loading.value = true
  loadError.value = ''

  try {
    const result = await getUserTrips(CURRENT_USER_ID, { search: searchTerm.value, page: page.value }, signal)

    if (!result.content.length && result.totalPages > 0 && page.value >= result.totalPages) {
      page.value = result.totalPages - 1
      syncUrl()
      return loadTrips()
    }

    trips.value = result.content
    totalTrips.value = result.totalElements
  } catch {
    if (!signal.aborted) loadError.value = 'Could not load your trips.'
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

function changePage(event: PageState) {
  page.value = event.page
  syncUrl()
  loadTrips()
}

watchDebounced(searchTerm, () => {
  page.value = 0
  syncUrl()
  loadTrips()
}, { debounce: 300 })

onMounted(loadTrips)
</script>

<template>
  <main class="trips-page">
    <Toolbar class="page-heading">
      <template #start>
        <div>
          <h1>Trips</h1>
          <p class="subtitle text-muted">All the places you’re going, in one place.</p>
        </div>
      </template>
      <template #end>
        <Button class="create-button" type="button" size="large" label="Create Trip" icon="pi pi-plus" @click="isCreateDialogOpen = true" />
      </template>
    </Toolbar>

    <Toolbar class="trip-tools" aria-label="Find a trip">
      <template #start>
        <IconField class="search-box" icon-position="left">
          <InputIcon class="pi pi-search" aria-hidden="true" />
          <InputText v-model="search" type="search" :maxlength="TRIP_SEARCH_MAX_LENGTH" placeholder="Search your trips" aria-label="Search trips" />
        </IconField>
      </template>
      <template #end>
        <Tag :value="tripCountLabel" severity="secondary" />
      </template>
    </Toolbar>
    <Divider />

    <div v-if="loading && !trips.length" class="trips-loading">
      <ProgressSpinner aria-label="Loading trips" />
    </div>
    <Message v-else-if="loadError" severity="error" :closable="false">
      {{ loadError }}
      <Button type="button" label="Try again" link size="small" @click="loadTrips" />
    </Message>
    <template v-else>
      <TripsList :trips="trips" :filtered="Boolean(searchTerm)" @create-trip="isCreateDialogOpen = true" />
      <Paginator
          v-if="totalTrips > 0"
          class="trips-paginator"
          :first="page * TRIPS_PAGE_SIZE"
          :rows="TRIPS_PAGE_SIZE"
          :total-records="totalTrips"
          @page="changePage"
      />
    </template>

    <CreateTripDialog v-if="isCreateDialogOpen" v-model:visible="isCreateDialogOpen" @created="loadTrips" />
  </main>
</template>

<style scoped lang="scss">
@use '../../../assets/tokens' as tokens;

.trips-page {
  width: min(tokens.$page-max-width, calc(100% - tokens.$page-inset));
  margin: 0 auto;
  padding: tokens.$space-xxl 0 tokens.$space-xxl;
}

.page-heading h1 {
  margin: 0;
}

.subtitle {
  margin: tokens.$space-xs 0 0;
}

.trip-tools {
  margin-top: tokens.$space-xl;
  padding: 0 0 tokens.$space-xs;
}

.trip-tools :deep(.p-toolbar-start) {
  flex: 1;
  min-width: 0;
}

.search-box {
  width: min(24rem, 100%);
}

.search-box :deep(.p-inputtext) {
  width: 100%;
}

.trips-paginator {
  margin-top: tokens.$space-md;

  :deep(.p-paginator) { background: transparent; }
}

.trips-loading {
  display: flex;
  justify-content: center;
  padding: tokens.$space-xxl 0;
}

:deep(input[type='search']::-webkit-search-cancel-button) {
  filter: grayscale(1);
  opacity: .55;
  cursor: pointer;
}
</style>
