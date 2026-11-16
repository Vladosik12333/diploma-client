<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useTimeoutFn } from '@vueuse/core'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Tag from 'primevue/tag'
import { formatDate, formatDateTime, formatTime } from '@/helpers/dates.ts'
import { formatDuration, formatMoney } from '@/helpers/format.ts'
import { useLatestRequest } from '@/helpers/requests.ts'
import {
  generatePlan,
  getPlan,
  getTripPlans,
  isFinalStatus,
  type GenerationStatus,
  type LlmProvider,
  type PlanDetails,
  type PlanItem,
  type PlanItemIssue,
  type PlanSummary,
  type PlanVariantType,
} from '@/services/plans.ts'
import { CURRENT_USER_ID } from '@/services/trips.ts'

const props = defineProps<{ tripId: number; currency: string }>()

const STATUS_LABELS: Record<GenerationStatus, string> = {
  PENDING: 'Queued',
  GENERATING: 'Generating',
  OPTIMIZING: 'Optimizing',
  REVIEWING: 'Reviewing',
  DONE: 'Ready',
  FAILED: 'Failed',
}

const ISSUE_LABELS: Record<PlanItemIssue, string> = {
  NOT_FOUND: 'Place not found',
  CLOSED_AT_VISIT_TIME: 'Closed at visit time',
  OVER_CAPACITY: 'Too busy',
}

const PROVIDER_OPTIONS: { label: string; value: LlmProvider }[] = [
  { label: 'OpenAI', value: 'OPENAI' },
  { label: 'Anthropic', value: 'ANTHROPIC' },
]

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

const provider = ref<LlmProvider>('OPENAI')
const generating = ref(false)
const generateError = ref('')

const generationInProgress = computed(() => plans.value.some((summary) => !isFinalStatus(summary.status)))

const poll = useTimeoutFn(() => loadPlan({ silent: true }), POLL_INTERVAL_MS, { immediate: false })

const plansRequest = useLatestRequest()
const planRequest = useLatestRequest()

const planOptions = computed(() =>
  plans.value.map((summary) => ({
    value: summary.id,
    label: `${formatDateTime(summary.createdAt)} · ${summary.model} · ${STATUS_LABELS[summary.status]}`,
  })),
)

const variant = computed(() =>
  variantType.value === 'OPTIMIZED' ? plan.value?.optimized ?? null : plan.value?.initial ?? null,
)

const days = computed(() => {
  const byDay = new Map<string, PlanItem[]>()
  const items = [...(variant.value?.items ?? [])].sort((a, b) =>
    a.dayDate.localeCompare(b.dayDate) || a.position - b.position)
  for (const item of items) {
    byDay.set(item.dayDate, [...(byDay.get(item.dayDate) ?? []), item])
  }
  return [...byDay].map(([date, dayItems]) => ({ date, items: dayItems }))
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
    const summary = await generatePlan(CURRENT_USER_ID, { tripId: props.tripId, provider: provider.value })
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
          <Select
            v-if="plans.length > 1"
            v-model="selectedPlanId"
            :options="planOptions"
            option-label="label"
            option-value="value"
            aria-label="Choose plan"
            size="small"
          />
          <Select
            v-model="provider"
            :options="PROVIDER_OPTIONS"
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
        <Message v-if="plan.status === 'FAILED'" severity="error" :closable="false">
          Plan generation failed.
        </Message>

        <Message v-else-if="plan.status !== 'DONE'" severity="info" icon="pi pi-spin pi-spinner" :closable="false">
          {{ STATUS_LABELS[plan.status] }}… This can take a minute, the plan will appear here when it's ready.
        </Message>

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
            <ol class="day-items">
              <li v-for="item in day.items" :key="item.id" class="plan-item">
                <span class="item-time text-muted">
                  <template v-if="item.startTime">
                    {{ formatTime(item.startTime) }}<template v-if="item.endTime"> – {{ formatTime(item.endTime) }}</template>
                  </template>
                </span>
                <div class="item-main">
                  <span class="item-name">{{ item.name }}</span>
                  <span v-if="item.address" class="item-address text-muted">{{ item.address }}</span>
                  <div class="item-meta">
                    <Tag v-if="item.category" :value="item.category" severity="secondary" rounded />
                    <span v-if="item.estimatedDurationMin" class="text-muted">
                      <i class="pi pi-clock" aria-hidden="true"></i> {{ formatDuration(item.estimatedDurationMin) }}
                    </span>
                    <span v-if="item.estimatedCost" class="text-muted">
                      <i class="pi pi-wallet" aria-hidden="true"></i> {{ formatMoney(item.estimatedCost, currency) }}
                    </span>
                    <Tag v-if="item.issue" :value="ISSUE_LABELS[item.issue]" icon="pi pi-exclamation-triangle" severity="warn" rounded />
                  </div>
                </div>
              </li>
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

.day-items {
  display: flex;
  flex-direction: column;
  gap: tokens.$space-sm;
  margin: 0;
  padding: 0;
  list-style: none;
}

.plan-item {
  display: grid;
  grid-template-columns: 7rem minmax(0, 1fr);
  gap: tokens.$space-sm;
}

.item-time {
  font-size: tokens.$font-size-sm;
  font-variant-numeric: tabular-nums;
}

.item-main {
  display: flex;
  flex-direction: column;
  gap: .25rem;
}

.item-name {
  font-weight: 600;
}

.item-address {
  font-size: tokens.$font-size-sm;
}

.item-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: tokens.$space-xs;
  font-size: tokens.$font-size-sm;
}
</style>
