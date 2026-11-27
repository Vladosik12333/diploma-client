<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useTimeoutFn } from '@vueuse/core'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import Tabs from 'primevue/tabs'
import Tag from 'primevue/tag'
import { formatDate, formatDateTime, formatTime } from '@/helpers/dates.ts'
import { formatDuration } from '@/helpers/format.ts'
import { useLatestRequest } from '@/helpers/requests.ts'
import {
  generatePlan,
  getPlan,
  getProviders,
  getTripPlans,
  isFinalStatus,
  type GenerationStatus,
  type LlmProvider,
  type PlanDetails,
  type PlanItem,
  type PlanItemIssueType,
  type PlanSummary,
  type Provider,
  type PlanVariantType,
} from '@/services/plans.ts'
import { CURRENT_USER_ID, type TravelMode } from '@/services/trips.ts'

const props = defineProps<{ tripId: number; travelMode: TravelMode }>()

const STATUS_LABELS: Record<GenerationStatus, string> = {
  PENDING: 'Queued',
  GENERATING: 'Generating',
  OPTIMIZING: 'Optimizing',
  REVIEWING: 'Reviewing',
  DONE: 'Ready',
  FAILED: 'Failed',
}

const TRAVEL_SUFFIXES: Record<TravelMode, string> = {
  WALK: 'on foot',
  PUBLIC_TRANSPORT: 'by public transport',
  CAR: 'by car',
}

/** Generation stages in order, shown as a progress line while the plan is not final. */
const PROGRESS_STEPS: GenerationStatus[] = ['PENDING', 'GENERATING', 'OPTIMIZING', 'REVIEWING', 'DONE']

const ISSUE_LABELS: Record<PlanItemIssueType, string> = {
  NOT_FOUND: 'Place not found',
  CLOSED_AT_VISIT_TIME: 'Closed at visit time',
  OVER_CAPACITY: 'Too busy',
}

const PROVIDER_LABELS: Record<LlmProvider, string> = {
  OPENAI: 'OpenAI',
  ANTHROPIC: 'Anthropic',
}

const POLL_INTERVAL_MS = 3000

const VARIANT_OPTIONS: { label: string; value: PlanVariantType }[] = [
  { label: 'Optimized', value: 'OPTIMIZED' },
  { label: 'Initial', value: 'INITIAL' },
]

const plans = ref<PlanSummary[]>([])
const plansLoading = ref(false)
const plansError = ref('')

const selectedPlanId = ref<number | null>(null)
const plan = ref<PlanDetails | null>(null)
const planLoading = ref(false)
const planError = ref('')

const variantType = ref<PlanVariantType>('OPTIMIZED')

const providers = ref<Provider[]>([])
const provider = ref<LlmProvider | null>(null)
const generating = ref(false)
const generateError = ref('')

const generationInProgress = computed(() => plans.value.some((summary) => !isFinalStatus(summary.status)))

const poll = useTimeoutFn(() => loadPlan({ silent: true }), POLL_INTERVAL_MS, { immediate: false })

const plansRequest = useLatestRequest()
const planRequest = useLatestRequest()

const providerOptions = computed(() =>
  providers.value.map((option) => ({
    value: option.provider,
    label: `${PROVIDER_LABELS[option.provider]} · ${option.model}`,
  })),
)

/** Plans come newest first; numbers count from the oldest so a plan keeps its number when new ones are added. */
const planTabs = computed(() =>
  plans.value.map((summary, index) => ({
    id: summary.id,
    label: `Plan ${plans.value.length - index} · ${PROVIDER_LABELS[summary.provider]}`,
    title: `${formatDateTime(summary.createdAt)} · ${summary.model} · ${STATUS_LABELS[summary.status]}`,
    icon: isFinalStatus(summary.status) ? null : 'pi pi-spin pi-spinner',
  })),
)

type StepState = 'done' | 'active' | 'pending' | 'canceled'

const STEP_ICONS: Record<StepState, string> = {
  done: 'pi pi-check-circle',
  active: 'pi pi-spin pi-spinner',
  pending: 'pi pi-circle',
  canceled: 'pi pi-times-circle',
}

/**
 * A FAILED plan does not say at which stage it failed, so only the last step shows the failure (as "Failed") and the
 * others stay pending; the error message explains.
 */
const progressSteps = computed(() => {
  const current = plan.value
  if (!current) return []

  const currentIndex = PROGRESS_STEPS.indexOf(current.status)

  return PROGRESS_STEPS.map((status, index): { status: GenerationStatus; state: StepState } => {
    if (current.status === 'FAILED') {
      return status === 'DONE' ? { status: 'FAILED', state: 'canceled' } : { status, state: 'pending' }
    }
    if (current.status === 'DONE' || index < currentIndex) return { status, state: 'done' }
    return { status, state: index === currentIndex ? 'active' : 'pending' }
  })
})

const variant = computed(() =>
  variantType.value === 'OPTIMIZED' ? plan.value?.optimized ?? null : plan.value?.initial ?? null,
)

const days = computed(() => {
  const byDay = new Map<string, PlanItem[]>()
  for (const item of variant.value?.items ?? []) {
    byDay.set(item.dayDate, [...(byDay.get(item.dayDate) ?? []), item])
  }
  return [...byDay].map(([date, dayItems]) => ({ date, items: dayItems }))
})

async function loadProviders() {
  try {
    providers.value = await getProviders()
    provider.value = providers.value[0]?.provider ?? null
  } catch {
    generateError.value = 'Could not load AI providers.'
  }
}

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
  if (!provider.value) return

  generating.value = true
  generateError.value = ''

  try {
    const summary = await generatePlan(CURRENT_USER_ID, { tripId: props.tripId, provider: provider.value })
    plans.value = [summary, ...plans.value]
    selectedPlanId.value = summary.id
  } catch (error) {
    generateError.value = error instanceof Error ? error.message : 'Could not start plan generation.'
  } finally {
    generating.value = false
  }
}

loadProviders()
watch(() => props.tripId, loadPlans, { immediate: true })
watch(selectedPlanId, () => loadPlan())
</script>

<template>
  <Card class="trip-plan">
    <template #title>
      <div class="plan-heading">
        <span>Plan</span>
        <div class="plan-actions">
          <Select
            v-model="provider"
            :options="providerOptions"
            option-label="label"
            option-value="value"
            aria-label="AI provider"
            size="small"
          />
          <Button
            type="button"
            :label="plans.length ? 'Generate new plan' : 'Generate plan'"
            icon="pi pi-sparkles"
            size="small"
            :loading="generating"
            :disabled="plansLoading || generationInProgress || !provider"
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

      <p v-else-if="!plans.length" class="text-muted">No plans generated for this trip yet. Pick an AI provider and generate one.</p>

      <Message v-else-if="planError" severity="error" :closable="false">
        {{ planError }}
        <Button type="button" label="Try again" link size="small" @click="loadPlan()" />
      </Message>

      <template v-else-if="plan">
        <div class="plan-info">
          <span class="text-muted">
            {{ PROVIDER_LABELS[plan.provider] }} · {{ plan.model }} · {{ formatDateTime(plan.createdAt) }}
          </span>
        </div>

        <ol class="progress-steps">
          <li
            v-for="step in progressSteps"
            :key="step.status"
            class="progress-step"
            :class="`progress-step--${step.state}`"
          >
            <i :class="STEP_ICONS[step.state]" aria-hidden="true"></i>
            {{ STATUS_LABELS[step.status] }}
          </li>
        </ol>

        <Message v-if="plan.status === 'FAILED'" severity="error" icon="pi pi-times-circle" :closable="false">
          This plan could not be generated. Generate a new plan to try again, possibly with another AI provider.
        </Message>

        <p v-else-if="plan.status !== 'DONE'" class="text-muted">
          This can take a minute, the plan will appear here when it's ready.
        </p>

        <template v-else>
          <div class="plan-toolbar">
            <SelectButton
              v-model="variantType"
              :options="VARIANT_OPTIONS"
              option-label="label"
              option-value="value"
              :allow-empty="false"
            />
            <Tag
              v-if="variant?.review"
              :value="`Score ${variant.review.overallScore}/10`"
              icon="pi pi-star"
              severity="secondary"
              rounded
            />
          </div>

          <p v-if="variant?.review" class="plan-review text-muted">{{ variant.review.summary }}</p>

          <p v-if="!days.length" class="text-muted">This plan has no activities.</p>

          <section v-for="day in days" :key="day.date" class="plan-day">
            <h3 class="day-title">
              <time :datetime="day.date">{{ formatDate(day.date, 'EEEE, d MMM') }}</time>
            </h3>
            <ol class="timeline">
              <template v-for="item in day.items" :key="item.id">
                <li v-if="item.travelMinutes" class="timeline-travel" :class="{ 'timeline-travel--overlap': item.travelMinutes < 0 }">
                  <template v-if="item.travelMinutes > 0">
                    <i class="pi pi-arrow-down" aria-hidden="true"></i>
                    {{ formatDuration(item.travelMinutes) }} {{ TRAVEL_SUFFIXES[travelMode] }}
                  </template>
                  <template v-else>
                    <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
                    Overlaps by {{ formatDuration(-item.travelMinutes) }}
                  </template>
                </li>
                <li class="timeline-stop">
                  <span class="stop-time">
                    <template v-if="item.startTime">
                      {{ formatTime(item.startTime) }}<template v-if="item.endTime"> – {{ formatTime(item.endTime) }}</template>
                    </template>
                  </span>
                  <div class="stop-main">
                    <span class="stop-name">{{ item.name }}</span>
                    <div class="stop-meta">
                      <span v-if="item.durationMinutes && item.durationMinutes > 0" class="meta-value">{{ formatDuration(item.durationMinutes) }}</span>
                      <Tag
                        v-for="issue in item.issues"
                        :key="issue"
                        :value="ISSUE_LABELS[issue]"
                        icon="pi pi-exclamation-triangle"
                        severity="warn"
                        rounded
                      />
                    </div>
                  </div>
                </li>
              </template>
            </ol>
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

.plan-info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: tokens.$space-xs;
  margin-bottom: tokens.$space-sm;
  font-size: tokens.$font-size-sm;
}

.progress-steps {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: tokens.$space-xs;
  margin: 0 0 tokens.$space-md;
  padding: 0;
  font-size: tokens.$font-size-sm;
  list-style: none;
}

.progress-step {
  display: flex;
  align-items: center;
  gap: .375rem;
  color: var(--p-text-muted-color);

  // Connector between steps
  & + &::before {
    width: 1.5rem;
    margin-right: tokens.$space-xs;
    border-top: 1px solid var(--p-content-border-color);
    content: '';
  }
}

.progress-step--done {
  color: var(--p-text-color);

  i {
    color: var(--p-primary-color);
  }
}

.progress-step--canceled {
  color: var(--p-red-500);
}

.progress-step--active {
  color: var(--p-text-color);
  font-weight: 600;

  i {
    color: var(--p-primary-color);
  }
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
  align-items: center;
  justify-content: space-between;
  gap: tokens.$space-md;
  margin-bottom: tokens.$space-sm;
}

.trip-plan .plan-review {
  margin-bottom: tokens.$space-md;
}

.plan-day + .plan-day {
  margin-top: tokens.$space-md;
}

.day-title {
  margin: 0 0 tokens.$space-xs;
  font-size: tokens.$font-size-base;
}

.timeline {
  display: flex;
  flex-direction: column;
  gap: tokens.$space-sm;
  margin: 0;
  padding: 0;
  list-style: none;
}

// Time column · content; travel rows are indented to the content column
.timeline-stop {
  display: grid;
  grid-template-columns: 7.5rem minmax(0, 1fr);
  column-gap: tokens.$space-md;
  align-items: baseline;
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

.timeline-travel {
  display: flex;
  align-items: center;
  gap: .375rem;
  margin-left: calc(7.5rem + #{tokens.$space-md});
  color: var(--p-text-muted-color);
  font-size: tokens.$font-size-sm;

  i {
    font-size: .75rem;
  }
}

.timeline-travel--overlap {
  color: var(--p-orange-600);
}
</style>
