<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useTimeoutFn } from '@vueuse/core'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import SelectButton from 'primevue/selectbutton'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import Tabs from 'primevue/tabs'
import Tag from 'primevue/tag'
import Timeline from 'primevue/timeline'
import { formatDate, formatDateTime, formatTime } from '@/helpers/dates.ts'
import { formatDuration, formatSeconds } from '@/helpers/format.ts'
import { useLatestRequest } from '@/helpers/requests.ts'
import {
  generatePlan,
  getPlan,
  getTripPlans,
  isFinalStatus,
  type GenerationStatus,
  type LlmProvider,
  type PlanDetails,
  type PlanFailureReason,
  type PlanItem,
  type PlanItemChangeType,
  type PlanItemIssueType,
  type PlanReview,
  type PlanSummary,
  type PlanVariantType,
} from '@/services/plans.ts'
import { CURRENT_USER_ID, type TravelMode } from '@/services/trips.ts'

const props = defineProps<{ tripId: number; travelMode: TravelMode }>()

const STATUS_LABELS: Record<GenerationStatus, string> = {
  PENDING: 'Queued',
  GENERATING: 'Generating',
  OPTIMIZING: 'Optimizing',
  REVIEWING: 'Reviewing',
  DONE: 'Done',
  FAILED: 'Failed',
}

const FAILURE_REASON_LABELS: Record<PlanFailureReason, string> = {
  LLM_CALL_FAILED: 'The AI service could not be reached or rejected the request.',
  LLM_INVALID_RESPONSE: 'The AI returned an answer in an unexpected format.',
  PLACES_UNAVAILABLE: 'Google Places could not be reached to check the places.',
  INTERRUPTED: 'The service was restarted while the plan was being generated.',
  INTERNAL: 'An unexpected error occurred.',
}

const PROVIDER_LABELS: Record<LlmProvider, string> = {
  OPENAI: 'OpenAI',
}

const REVIEW_CRITERIA: { key: Exclude<keyof PlanReview, 'provider' | 'model'>; label: string }[] = [
  { key: 'preferenceFit', label: 'Preference fit' },
  { key: 'variety', label: 'Variety' },
  { key: 'pacing', label: 'Pacing' },
  { key: 'coherence', label: 'Coherence' },
  { key: 'overall', label: 'Overall' },
]

const TRAVEL_SUFFIXES: Record<TravelMode, string> = {
  WALK: 'on foot',
  PUBLIC_TRANSPORT: 'by public transport',
  CAR: 'by car',
}

const PROGRESS_STEPS: GenerationStatus[] = ['PENDING', 'GENERATING', 'OPTIMIZING', 'REVIEWING', 'DONE']

const ISSUE_LABELS: Record<PlanItemIssueType, string> = {
  NOT_FOUND: 'Place not found',
  PERMANENTLY_CLOSED: 'Closed',
  DUPLICATE: 'Duplicate place',
  CLOSED_AT_VISIT_TIME: 'Closed at visit time',
  NOT_ENOUGH_TRAVEL_TIME: 'Not enough travel time',
}

const ISSUE_TAGS: Record<PlanItemIssueType, { severity: 'danger' | 'warn'; icon: string }> = {
  NOT_FOUND: { severity: 'danger', icon: 'pi pi-times-circle' },
  PERMANENTLY_CLOSED: { severity: 'danger', icon: 'pi pi-times-circle' },
  DUPLICATE: { severity: 'danger', icon: 'pi pi-times-circle' },
  CLOSED_AT_VISIT_TIME: { severity: 'warn', icon: 'pi pi-exclamation-triangle' },
  NOT_ENOUGH_TRAVEL_TIME: { severity: 'warn', icon: 'pi pi-exclamation-triangle' },
}

const CHANGE_LABELS: Record<PlanItemChangeType, string> = {
  RETIMED: 'Retimed',
  REPLACED: 'Replaced',
  DROPPED: 'Dropped',
}

const CHANGE_TAGS: Record<PlanItemChangeType, { severity: 'info' | 'secondary'; icon: string }> = {
  RETIMED: { severity: 'info', icon: 'pi pi-clock' },
  REPLACED: { severity: 'info', icon: 'pi pi-sync' },
  DROPPED: { severity: 'secondary', icon: 'pi pi-ban' },
}

const POLL_INTERVAL_MS = 1500

const VARIANT_OPTIONS: { label: string; value: PlanVariantType }[] = [
  { label: 'Optimized version', value: 'OPTIMIZED' },
  { label: 'Initial version', value: 'INITIAL' },
]

const plans = ref<PlanSummary[]>([])
const plansLoading = ref(false)
const plansError = ref('')

const selectedPlanId = ref<number | null>(null)
const plan = ref<PlanDetails | null>(null)
const planLoading = ref(false)
const planError = ref('')

const variantType = ref<PlanVariantType>('OPTIMIZED')
const generating = ref(false)
const generateError = ref('')

const generationInProgress = computed(() => plans.value.some((summary) => !isFinalStatus(summary.status)))

const poll = useTimeoutFn(() => loadPlan({ silent: true }), POLL_INTERVAL_MS, { immediate: false })

const plansRequest = useLatestRequest()
const planRequest = useLatestRequest()

/** Plans come newest first; numbers count from the oldest so a plan keeps its number when new ones are added. */
const planTabs = computed(() =>
  plans.value.map((summary, index) => ({
    id: summary.id,
    label: `Plan Revision ${plans.value.length - index}`,
    title: `${formatDateTime(summary.createdAt)} · ${PROVIDER_LABELS[summary.provider]} · ${summary.model} · ${STATUS_LABELS[summary.status]}`,
    icon: isFinalStatus(summary.status) ? null : 'pi pi-spin pi-spinner',
  })),
)

type StepState = 'done' | 'active' | 'pending' | 'canceled'

type ProgressStep = { status: GenerationStatus; state: StepState }

const STEP_ICONS: Record<StepState, string> = {
  done: 'pi pi-check-circle',
  active: 'pi pi-spin pi-spinner',
  pending: 'pi pi-circle',
  canceled: 'pi pi-times-circle',
}

/**
 * A FAILED plan shows its failed step as canceled, the steps before it as done. Plans failed before the step was
 * recorded show the failure on the last step (as "Failed") and keep the others pending.
 */
const progressSteps = computed(() => {
  const current = plan.value
  if (!current) return []

  const currentIndex = PROGRESS_STEPS.indexOf(current.status)
  const failedIndex = current.failedStatus ? PROGRESS_STEPS.indexOf(current.failedStatus) : -1

  return PROGRESS_STEPS.map((status, index): ProgressStep => {
    if (current.status === 'FAILED' && failedIndex < 0) {
      return status === 'DONE' ? { status: 'FAILED', state: 'canceled' } : { status, state: 'pending' }
    }
    if (current.status === 'FAILED') {
      if (index < failedIndex) return { status, state: 'done' }
      return { status, state: index === failedIndex ? 'canceled' : 'pending' }
    }
    if (current.status === 'DONE' || index < currentIndex) return { status, state: 'done' }
    return { status, state: index === currentIndex ? 'active' : 'pending' }
  })
})

const variant = computed(() =>
  variantType.value === 'OPTIMIZED' ? plan.value?.optimized ?? null : plan.value?.initial ?? null,
)

const reviewRows = computed(() => {
  const optimized = plan.value?.optimized?.review
  const initial = plan.value?.initial?.review
  if (!optimized || !initial) return []
  return [
    { label: 'Optimized', scores: optimized },
    { label: 'Initial', scores: initial },
  ]
})

const mapsUrl = (name: string, googlePlaceId: string) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: name, query_place_id: googlePlaceId })}`

/** Timeline rows of a day: each stop, preceded by its travel row (the gap since the previous stop) when there is one. */
type DayRow = { key: string; item: PlanItem; travel: boolean }

const days = computed(() => {
  const byDay = new Map<string, DayRow[]>()
  for (const item of variant.value?.items ?? []) {
    const rows = byDay.get(item.dayDate) ?? []
    if (item.travelMinutes || item.freeMinutes) rows.push({ key: `travel-${item.id}`, item, travel: true })
    rows.push({ key: `stop-${item.id}`, item, travel: false })
    byDay.set(item.dayDate, rows)
  }
  return [...byDay].map(([date, rows]) => ({ date, rows }))
})

async function loadPlans() {
  const signal = plansRequest.next()

  plansLoading.value = true
  plansError.value = ''

  try {
    plans.value = await getTripPlans(props.tripId, CURRENT_USER_ID, signal)
    selectedPlanId.value = plans.value[0]?.id ?? null
  } catch {
    if (!signal.aborted) plansError.value = 'Could not load plans.'
  } finally {
    if (!signal.aborted) plansLoading.value = false
  }
}

/** `silent` refreshes the shown plan in place (polling) instead of showing the spinner. */
async function loadPlan({ silent = false } = {}) {
  const signal = planRequest.next()
  poll.stop()
  if (!silent) plan.value = null
  planError.value = ''
  if (selectedPlanId.value === null) return

  planLoading.value = !silent

  try {
    const loaded = await getPlan(selectedPlanId.value, CURRENT_USER_ID, signal)
    if (!silent || plan.value?.status !== loaded.status) {
      variantType.value = loaded.optimized ? 'OPTIMIZED' : 'INITIAL'
    }
    plan.value = loaded

    const summary = plans.value.find((item) => item.id === loaded.id)
    if (summary) summary.status = loaded.status

    if (!isFinalStatus(loaded.status)) poll.start()
  } catch {
    if (!signal.aborted) planError.value = 'Could not load this plan.'
  } finally {
    if (!signal.aborted) planLoading.value = false
  }
}

async function startGeneration() {
  generating.value = true
  generateError.value = ''

  try {
    const summary = await generatePlan(CURRENT_USER_ID, { tripId: props.tripId })
    plans.value = [summary, ...plans.value]
    selectedPlanId.value = summary.id
  } catch (error) {
    generateError.value = error instanceof Error ? error.message : 'Could not start plan generation.'
  } finally {
    generating.value = false
  }
}

watch(() => props.tripId, loadPlans, { immediate: true })
watch(selectedPlanId, () => loadPlan())
</script>

<template>
  <Card class="trip-plan">
    <template #title>
      <div class="plan-heading">
        <span>Plan</span>
        <div class="plan-actions">
          <Button
            type="button"
            :label="plans.length ? 'Generate new plan' : 'Generate plan'"
            icon="pi pi-sparkles"
            size="small"
            :loading="generating"
            :disabled="plansLoading || generationInProgress"
            @click="startGeneration"
          />
        </div>
      </div>
    </template>

    <template #content>
      <Message v-if="generateError" class="generate-error" severity="error" closable @close="generateError = ''">
        {{ generateError }}
      </Message>

      <Tabs
        v-if="!plansLoading && plans.length > 1 && selectedPlanId !== null"
        class="plan-tabs"
        :value="selectedPlanId"
        scrollable
        @update:value="selectedPlanId = Number($event)"
      >
        <TabList>
          <Tab v-for="tab in planTabs" :key="tab.id" :value="tab.id" :title="tab.title">
            <i v-if="tab.icon" :class="tab.icon" aria-hidden="true"></i>
            {{ tab.label }}
          </Tab>
        </TabList>
      </Tabs>

      <div v-if="plansLoading || planLoading" class="plan-loading">
        <ProgressSpinner aria-label="Loading plan" />
      </div>

      <Message v-else-if="plansError" severity="error" :closable="false">
        {{ plansError }}
        <Button type="button" label="Try again" link size="small" @click="loadPlans" />
      </Message>

      <p v-else-if="!plans.length" class="text-muted">No plans generated for this trip yet.</p>

      <Message v-else-if="planError" severity="error" :closable="false">
        {{ planError }}
        <Button type="button" label="Try again" link size="small" @click="loadPlan()" />
      </Message>

      <template v-else-if="plan">
        <dl class="plan-details">
          <div>
            <dt>Generated by</dt>
            <dd>{{ PROVIDER_LABELS[plan.provider] }} {{ plan.model }}</dd>
          </div>
          <div v-if="reviewRows.length">
            <dt>Reviewed by</dt>
            <dd>{{ PROVIDER_LABELS[reviewRows[0]!.scores.provider] }} {{ reviewRows[0]!.scores.model }}</dd>
          </div>
          <div>
            <dt>Started</dt>
            <dd>{{ formatDateTime(plan.createdAt) }}</dd>
          </div>
          <div v-if="plan.finishedAt">
            <dt>Finished</dt>
            <dd>{{ formatDateTime(plan.finishedAt) }}</dd>
          </div>
          <div v-if="plan.generationSeconds !== null">
            <dt>Duration</dt>
            <dd>{{ formatSeconds(plan.generationSeconds) }}</dd>
          </div>
        </dl>

        <Timeline :value="progressSteps" layout="horizontal" align="top" data-key="status" class="progress-steps">
          <template #marker="{ item }">
            <i :class="[STEP_ICONS[(item as ProgressStep).state], `progress-step--${item.state}`]" aria-hidden="true"></i>
          </template>
          <template #content="{ item }">
            <span :class="`progress-step--${item.state}`">{{ STATUS_LABELS[(item as ProgressStep).status] }}</span>
          </template>
        </Timeline>

        <Message v-if="plan.status === 'FAILED'" class="plan-failure" severity="error" :closable="false">
          <template v-if="plan.failedStatus">
            This plan failed at the {{ STATUS_LABELS[plan.failedStatus] }} step. Generate a new plan to try again.
          </template>
          <template v-else>This plan could not be generated. Generate a new plan to try again.</template>
          <div v-if="plan.failureReason" class="failure-reason">{{ FAILURE_REASON_LABELS[plan.failureReason] }}</div>
        </Message>

        <template v-else-if="plan.status === 'DONE'">
          <DataTable v-if="reviewRows.length" :value="reviewRows" data-key="label" size="small" class="review-table">
            <Column field="label" header="Scores 1–5" class="review-label" />
            <Column
              v-for="criterion in REVIEW_CRITERIA"
              :key="criterion.key"
              :header="criterion.label"
              header-class="review-score"
              body-class="review-score"
            >
              <template #body="{ data }">{{ data.scores[criterion.key] }}</template>
            </Column>
          </DataTable>

          <div class="plan-toolbar">
            <SelectButton
              v-model="variantType"
              :options="VARIANT_OPTIONS"
              option-label="label"
              option-value="value"
              :allow-empty="false"
            />
          </div>

          <p v-if="!days.length" class="text-muted">This plan has no activities.</p>

          <section v-for="day in days" :key="day.date" class="plan-day">
            <h3 class="day-title">
              <time :datetime="day.date">{{ formatDate(day.date, 'EEEE, d MMM') }}</time>
            </h3>
            <Timeline :value="day.rows" data-key="key" class="day-timeline">
              <template #opposite="{ item: row }">
                <span v-if="!row.travel && row.item.startTime" class="stop-time">
                  {{ formatTime(row.item.startTime) }}<template v-if="row.item.endTime"> – {{ formatTime(row.item.endTime) }}</template>
                </span>
              </template>
              <template #content="{ item: row }">
                <div
                  v-if="(row as DayRow).travel"
                  class="stop-travel"
                  :class="{ 'stop-travel--overlap': row.item.travelMinutes < 0 }"
                >
                  <template v-if="row.item.travelMinutes >= 0">
                    <i class="pi pi-arrow-down" aria-hidden="true"></i>
                    <span v-if="row.item.travelMinutes > 0" class="travel-part">
                      {{ formatDuration(row.item.travelMinutes) }} {{ TRAVEL_SUFFIXES[travelMode] }}
                    </span>
                    <span v-if="row.item.freeMinutes > 0" class="travel-part">
                      {{ formatDuration(row.item.freeMinutes) }} free
                    </span>
                  </template>
                  <template v-else>
                    <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
                    Overlaps by {{ formatDuration(-row.item.travelMinutes) }}
                  </template>
                </div>
                <div v-else class="stop">
                  <div class="stop-main">
                    <a
                      v-if="row.item.googlePlaceId"
                      class="stop-name"
                      :href="mapsUrl(row.item.name, row.item.googlePlaceId)"
                      target="_blank"
                      rel="noopener noreferrer"
                    >{{ row.item.name }}</a>
                    <span v-else class="stop-name">{{ row.item.name }}</span>
                    <div class="stop-meta">
                      <span v-if="row.item.durationMinutes > 0" class="meta-value">{{ formatDuration(row.item.durationMinutes) }}</span>
                    </div>
                  </div>
                  <div v-if="row.item.issues.length || row.item.change" class="stop-tags">
                    <Tag
                      v-for="issue in (row as DayRow).item.issues"
                      :key="issue"
                      :value="ISSUE_LABELS[issue]"
                      :icon="ISSUE_TAGS[issue].icon"
                      :severity="ISSUE_TAGS[issue].severity"
                    />
                    <Tag
                      v-if="(row as DayRow).item.change"
                      :value="CHANGE_LABELS[(row as DayRow).item.change!]"
                      :icon="CHANGE_TAGS[(row as DayRow).item.change!].icon"
                      :severity="CHANGE_TAGS[(row as DayRow).item.change!].severity"
                    />
                  </div>
                </div>
              </template>
            </Timeline>
          </section>
        </template>
      </template>
    </template>
  </Card>
</template>

<style scoped lang="scss">
@use '../../../assets/tokens' as tokens;

.plan-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: tokens.$space-md;
}

.plan-actions {
  display: flex;
  align-items: center;
  gap: tokens.$space-xs;
}

.generate-error {
  margin-bottom: tokens.$space-sm;
}

.plan-tabs {
  margin-bottom: tokens.$space-md;
}

.plan-tabs i {
  margin-right: .25rem;
}

// Centred "Label value · Label value"; wraps between items, never inside one
.plan-details {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: tokens.$space-xs;
  margin: 0 0 tokens.$space-sm;
  font-size: tokens.$font-size-sm;

  div {
    display: flex;
    gap: .25rem;
    white-space: nowrap;
  }

  div + div::before {
    margin-right: tokens.$space-xs;
    color: var(--p-text-muted-color);
    content: '·';
  }

  dt {
    color: var(--p-text-muted-color);
  }

  dd {
    margin: 0;
  }
}

.progress-steps,
.day-timeline {
  --p-timeline-event-connector-size: 1px;
}

// Side padding keeps the centred edge labels ("Queued", "Done") inside the content edge
.progress-steps {
  margin-bottom: tokens.$space-md;
  padding: 0 2rem;
  font-size: tokens.$font-size-sm;

  :deep(.p-timeline-event-opposite) {
    display: none;
  }

  :deep(.p-timeline-event) {
    min-height: 0;
  }

  // Each label centred under its icon (the icon is 1rem wide at the start of the event)
  :deep(.p-timeline-event-content) {
    width: max-content;
    padding-bottom: 0;
    transform: translateX(calc(-50% + .5rem));
  }
}

.progress-step--pending {
  color: var(--p-text-muted-color);
}

.progress-step--canceled {
  color: var(--p-red-500);
}

i.progress-step--done,
i.progress-step--active {
  color: var(--p-primary-color);
}

span.progress-step--active {
  font-weight: 600;
}

.plan-loading {
  display: flex;
  justify-content: center;
  padding: tokens.$space-lg 0;
}

.trip-plan p {
  margin: 0;
}

.plan-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: tokens.$space-md;
  margin-bottom: tokens.$space-sm;
}

.plan-day + .plan-day {
  margin-top: tokens.$space-md;
}

.day-title {
  margin: 0 0 tokens.$space-xs;
  font-size: tokens.$font-size-base;
}

// Fixed time column instead of PrimeVue's centred line
.day-timeline :deep(.p-timeline-event-opposite) {
  flex: 0 0 7.5rem;
  padding-left: 0;
  text-align: left;
}

// PrimeVue drops the connector after the last event, so the line is the content's border instead
.day-timeline :deep(.p-timeline-event-separator) {
  display: none;
}

.day-timeline :deep(.p-timeline-event) {
  min-height: 0;
}

.day-timeline :deep(.p-timeline-event-content) {
  padding-bottom: tokens.$space-sm;
  border-left: var(--p-timeline-event-connector-size, 2px) solid var(--p-timeline-event-connector-color, var(--p-content-border-color));
}

// The line ends with the last stop's text
.day-timeline :deep(.p-timeline-event:last-child .p-timeline-event-content) {
  padding-bottom: 0;
}

.stop {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: tokens.$space-md;
}

.stop-tags {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: tokens.$space-xs;

  :deep(.p-tag) {
    font-size: .75rem;
    font-weight: 500;
  }

  :deep(.p-tag-icon) {
    font-size: .75rem;
  }
}

.stop-time {
  color: var(--p-text-color);
  font-size: tokens.$font-size-sm;
  font-variant-numeric: tabular-nums;
}

.stop-main {
  display: flex;
  flex-direction: column;
  gap: .25rem;
}

.stop-name {
  font-weight: 600;
}

a.stop-name {
  color: inherit;
  text-decoration: none;

  &:hover {
    color: var(--p-primary-color);
    text-decoration: underline;
  }
}

.plan-failure :deep(.p-message-content) {
  justify-content: center;
  text-align: center;
}

.failure-reason {
  margin-top: .25rem;
  font-size: tokens.$font-size-sm;
  opacity: .8;
  overflow-wrap: anywhere;
}

.review-table {
  margin-bottom: tokens.$space-md;
  font-size: tokens.$font-size-sm;
  font-variant-numeric: tabular-nums;

  :deep(.review-label) {
    font-weight: 600;
  }

  :deep(td.review-score) {
    text-align: center;
  }

  :deep(th.review-score .p-datatable-column-header-content) {
    justify-content: center;
  }
}

.stop-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: tokens.$space-xs;
  color: var(--p-text-muted-color);
  font-size: tokens.$font-size-sm;

  .meta-value + .meta-value::before {
    margin-right: tokens.$space-xs;
    content: '·';
  }
}

.stop-travel {
  display: flex;
  align-items: center;
  gap: .375rem;
  color: var(--p-text-muted-color);
  font-size: tokens.$font-size-sm;

  i {
    font-size: .75rem;
  }

  .travel-part + .travel-part::before {
    margin-right: .375rem;
    content: '·';
  }
}

.stop-travel--overlap {
  color: var(--p-orange-600);
}
</style>
