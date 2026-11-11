<script setup lang="ts">
import Button from 'primevue/button'
import Card from 'primevue/card'
import DataView from 'primevue/dataview'
import { RouterLink } from 'vue-router'
import type { TripSummary } from '@/services/trips.ts'
import { formatDate, isPast } from '@/helpers/dates.ts'
import TripCountdownTag from '@/components/commons/TripCountdownTag/TripCountdownTag.vue'
import TripLocation from '@/components/commons/TripLocation/TripLocation.vue'

const props = defineProps<{ trips: TripSummary[], filtered?: boolean }>()

defineEmits<{
  createTrip: []
}>()
</script>

<template>
  <DataView :value="props.trips" data-key="id">
    <template #list="{ items }">
      <ul class="trip-list">
        <li v-for="trip in items as TripSummary[]" :key="trip.id">
          <RouterLink class="trip-link" :to="{ name: 'trip', params: { id: trip.id } }">
            <Card class="trip-card" :class="{ 'trip-card--past': isPast(trip.endDate) }">
              <template #content>
                <div class="trip-content">
                  <div class="trip-main">
                    <TripLocation :city="trip.city" :country="trip.country" />
                    <span class="trip-title">{{ trip.title }}</span>
                  </div>
                  <div class="trip-when">
                    <time class="trip-date" :datetime="trip.startDate" :title="formatDate(trip.startDate, 'd MMMM yyyy')">
                      <span class="date-caption">{{ formatDate(trip.startDate, 'MMM') }}</span>
                      <span class="date-day">{{ formatDate(trip.startDate, 'd') }}</span>
                      <span class="date-caption date-year">{{ formatDate(trip.startDate, 'yyyy') }}</span>
                    </time>
                    <TripCountdownTag :start-date="trip.startDate" :end-date="trip.endDate" />
                  </div>
                </div>
              </template>
            </Card>
          </RouterLink>
        </li>
      </ul>
    </template>

    <template #empty>
      <section v-if="props.filtered" class="empty-state">
        <i class="pi pi-search empty-icon" aria-hidden="true"></i>
        <h2 class="empty-title">No matching trips</h2>
        <p class="text-muted">Try a different trip name, city or country.</p>
      </section>
      <section v-else class="empty-state">
        <i class="pi pi-map empty-icon" aria-hidden="true"></i>
        <h2 class="empty-title">No trips yet</h2>
        <p class="text-muted">Create your first trip and we will plan it for you.</p>
        <Button type="button" label="Create Trip" icon="pi pi-plus" outlined @click="$emit('createTrip')" />
      </section>
    </template>
  </DataView>
</template>

<style scoped lang="scss">
@use '../../../assets/tokens' as tokens;

.p-dataview {
  background: transparent;

  :deep(.p-dataview-content) { background: transparent; }
}

.trip-list {
  display: flex;
  flex-direction: column;
  gap: tokens.$space-sm;
  margin: tokens.$space-sm 0 0;
  padding: 0;
  list-style: none;
}

.trip-link {
  display: block;
  border-radius: var(--p-card-border-radius);
  color: inherit;
  text-decoration: none;

  &:focus-visible {
    outline: 2px solid var(--p-primary-color);
    outline-offset: 2px;
  }
}

.trip-card {
  transition: box-shadow .15s;

  &:hover { box-shadow: 0 .5rem 1.5rem rgb(0 0 0 / .06); }
}

.trip-card--past {
  opacity: .6;
}

.trip-content {
  display: flex;
  align-items: center;
  gap: tokens.$space-md;
}

.trip-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: .25rem;
  min-width: 0;
}

.trip-title {
  font-family: tokens.$font-display;
  font-size: tokens.$font-size-xxl;
  letter-spacing: -.03em;
  line-height: 1.1;
}

.trip-when {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  align-items: center;
  gap: tokens.$space-xs;
  width: 6.5rem;
}

.trip-date {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 4.5rem;
  padding: tokens.$space-xs 0;
  border-radius: var(--p-content-border-radius);
  color: var(--p-primary-color);
  background: var(--p-primary-50);
  line-height: 1;
}

.date-caption {
  font-size: .75rem;
  font-weight: 600;
  letter-spacing: .08em;
  text-transform: uppercase;
}

.date-day {
  margin: .2rem 0;
  font-size: tokens.$font-size-xxl;
  font-weight: 700;
}

.date-year {
  opacity: .7;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: tokens.$space-xs;
  padding: tokens.$space-xxl tokens.$space-sm;
  text-align: center;

  p { margin: 0 0 tokens.$space-sm; }
}

.empty-icon {
  font-size: tokens.$font-size-xxl;
  color: var(--p-primary-color);
  opacity: .6;
}

.empty-title {
  margin: 0;
}
</style>
