<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { Form, FormField, type FormInstance, type FormSubmitEvent } from '@primevue/forms'
import { zodResolver } from '@primevue/forms/resolvers/zod'
import { addDays, addMonths, differenceInCalendarDays, format, min, startOfDay } from 'date-fns'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import Dialog from 'primevue/dialog'
import IftaLabel from 'primevue/iftalabel'
import InputGroup from 'primevue/inputgroup'
import InputGroupAddon from 'primevue/inputgroupaddon'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import { z } from 'zod'
import { type LocationSuggestion } from '@/services/locations.ts'
import {
  createTrip,
  CURRENT_USER_ID,
  MAX_TRAVELERS_COUNT,
  MAX_TRIP_CATEGORIES,
  MAX_TRIP_DAYS,
  TRAVEL_MODES,
  type TravelMode,
} from '@/services/trips.ts'
import CategorySelect from './CategorySelect.vue'
import LocationAutocomplete from './LocationAutocomplete.vue'

const props = defineProps<{ visible: boolean }>()
const emit = defineEmits<{
  'update:visible': [value: boolean]
  created: []
}>()

const isVisible = computed({
  get: () => props.visible,
  set: (value: boolean) => emit('update:visible', value),
})

const submitting = ref(false)
const errorMessage = ref('')
const locationSearchError = ref('')
const categoryLoadError = ref('')

const firstSelectableDate = startOfDay(new Date())
const lastSelectableDate = addMonths(firstSelectableDate, 3)

const lastSelectableEndDate = (startDate: Date | null) =>
  startDate ? min([addDays(startDate, MAX_TRIP_DAYS - 1), lastSelectableDate]) : lastSelectableDate

const initialValues = {
  title: '',
  startDate: null as Date | null,
  endDate: null as Date | null,
  budgetAmount: null as number | null,
  travelMode: null as TravelMode | null,
  travelersCount: 1 as number | null,
  location: null as string | LocationSuggestion | null,
  categoryIds: [] as number[],
}

const tripSchema = z.object({
  title: z.string().trim().min(1, 'Enter a trip name.'),
  startDate: z.date({ error: 'Choose a start date.' }),
  endDate: z.date({ error: 'Choose an end date.' }),
  budgetAmount: z.number({ error: 'Enter a budget.' })
    .int('Budget must be a whole number.')
    .min(0, 'Budget cannot be negative.')
    .max(1_000_000, 'Budget cannot exceed 1,000,000.'),
  travelMode: z.enum(['WALK', 'PUBLIC_TRANSPORT', 'CAR'], { error: 'Choose how you get around.' }),
  travelersCount: z.number({ error: 'Enter the number of travellers.' })
    .int('Travellers must be a whole number.')
    .min(1, 'At least one traveller.')
    .max(MAX_TRAVELERS_COUNT, `Up to ${MAX_TRAVELERS_COUNT} travellers.`),
  location: z.object({
    geonameId: z.number().int().positive(),
    city: z.string(),
    country: z.string(),
  }, { error: 'Choose a city.' }),
  categoryIds: z.array(z.number().int().positive())
    .min(1, 'Choose at least one category.')
    .max(MAX_TRIP_CATEGORIES, `Choose up to ${MAX_TRIP_CATEGORIES} categories.`),
}).refine(({ startDate, endDate }) => endDate >= startDate, {
  path: ['endDate'],
  message: 'End date cannot be before the start date.',
  when: ({ issues }) => !issues.some(({ path }) => path?.[0] === 'startDate' || path?.[0] === 'endDate'),
}).refine(({ startDate, endDate }) => differenceInCalendarDays(endDate, startDate) < MAX_TRIP_DAYS, {
  path: ['endDate'],
  message: `Trip cannot be longer than ${MAX_TRIP_DAYS} days.`,
  when: ({ issues }) => !issues.some(({ path }) => path?.[0] === 'startDate' || path?.[0] === 'endDate'),
})

const resolver = zodResolver(tripSchema)

const formRef = useTemplateRef<FormInstance>('formRef')

watch(() => formRef.value?.states.startDate?.value, () => {
  if (formRef.value?.states.endDate?.value) formRef.value.validate('endDate')
})

async function submitTrip(event: FormSubmitEvent) {
  if (!event.valid) return

  const { values } = event

  submitting.value = true
  errorMessage.value = ''

  try {
    await createTrip({
      userId: CURRENT_USER_ID,
      title: values.title.trim(),
      startDate: format(values.startDate, 'yyyy-MM-dd'),
      endDate: format(values.endDate, 'yyyy-MM-dd'),
      budgetAmount: values.budgetAmount,
      travelMode: values.travelMode,
      travelersCount: values.travelersCount,
      geonameId: values.location.geonameId,
      categoryIds: [...new Set<number>(values.categoryIds)],
    })

    emit('created')
    isVisible.value = false
    event.reset()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Something went wrong. Please try again.'
  } finally {
    submitting.value = false
  }
}

function handleLocationSearchError(message: string) {
  locationSearchError.value = message
}

function handleCategoryLoadError(message: string) {
  categoryLoadError.value = message
}

</script>

<template>
  <Dialog class="create-trip-dialog" v-model:visible="isVisible" modal :draggable="false" :pt="{ root: { 'aria-labelledby': 'create-trip-title' } }">
    <template #header>
      <div>
        <h2 id="create-trip-title" class="dialog-title">Create a trip</h2>
        <p class="modal-copy text-muted">Tell us where and when you're going, and we'll put together a plan for you.</p>
      </div>
    </template>

    <Form ref="formRef" v-slot="form" class="trip-form" :resolver="resolver" :initial-values="initialValues" :validate-on-blur="true" @submit="submitTrip">
      <div class="form-fields">
        <FormField v-slot="field" class="form-field form-field--full" name="title">
          <IftaLabel>
            <InputText id="trip-title" v-bind="field.props" placeholder="A weekend in Lisbon" />
            <label for="trip-title">Trip name</label>
          </IftaLabel>
          <Message v-if="field.invalid" severity="error" size="small" variant="simple">{{ field.error?.message }}</Message>
        </FormField>
        <FormField v-slot="field" class="form-field" name="location">
          <IftaLabel>
            <LocationAutocomplete :model-value="field.value ?? null" :invalid="field.invalid" @update:model-value="field.props.onChange({ value: $event })" @search-error="handleLocationSearchError" />
            <label for="trip-place-id">City</label>
          </IftaLabel>
          <Message v-if="locationSearchError || field.invalid" severity="error" size="small"
                   variant="simple">{{ locationSearchError || field.error?.message }}</Message>
        </FormField>
        <FormField v-slot="field" class="form-field" name="budgetAmount">
          <InputGroup>
            <InputGroupAddon><i class="pi pi-wallet" aria-hidden="true"></i></InputGroupAddon>
            <IftaLabel>
              <InputNumber v-bind="field.props" input-id="trip-budget" mode="decimal" locale="en-US"
                           :min-fraction-digits="0" :max-fraction-digits="0"
                           :min="0" :max="1000000"
                           placeholder="500" />
              <label for="trip-budget">Budget in local currency</label>
            </IftaLabel>
          </InputGroup>
          <Message v-if="field.invalid" severity="error" size="small" variant="simple">{{ field.error?.message }}</Message>
        </FormField>
        <FormField v-slot="field" class="form-field" name="startDate">
          <IftaLabel>
            <DatePicker v-bind="field.props" input-id="trip-start" date-format="yy-mm-dd" placeholder="Select date" show-icon icon-display="input" :min-date="firstSelectableDate" :max-date="lastSelectableDate" />
            <label for="trip-start">Starts</label>
          </IftaLabel>
          <Message v-if="field.invalid" severity="error" size="small" variant="simple">{{ field.error?.message }}</Message>
        </FormField>
        <FormField v-slot="field" class="form-field" name="endDate">
          <IftaLabel>
            <DatePicker v-bind="field.props" input-id="trip-end" date-format="yy-mm-dd" placeholder="Select date" show-icon icon-display="input" :min-date="form.startDate?.value ?? firstSelectableDate" :max-date="lastSelectableEndDate(form.startDate?.value ?? null)" />
            <label for="trip-end">Ends</label>
          </IftaLabel>
          <Message v-if="field.invalid" severity="error" size="small" variant="simple">{{ field.error?.message }}</Message>
        </FormField>
        <FormField v-slot="field" class="form-field" name="travelMode">
          <IftaLabel>
            <Select v-bind="field.props" input-id="trip-travel-mode" :options="TRAVEL_MODES" option-label="label" option-value="value" placeholder="Select" />
            <label for="trip-travel-mode">Getting around</label>
          </IftaLabel>
          <Message v-if="field.invalid" severity="error" size="small" variant="simple">{{ field.error?.message }}</Message>
        </FormField>
        <FormField v-slot="field" class="form-field" name="travelersCount">
          <IftaLabel>
            <InputNumber v-bind="field.props" input-id="trip-travelers" show-buttons :min="1" :max="MAX_TRAVELERS_COUNT" />
            <label for="trip-travelers">Travellers</label>
          </IftaLabel>
          <Message v-if="field.invalid" severity="error" size="small" variant="simple">{{ field.error?.message }}</Message>
        </FormField>
        <FormField v-slot="field" class="form-field form-field--full" name="categoryIds">
          <IftaLabel>
            <CategorySelect :model-value="field.value ?? []" :invalid="field.invalid" @update:model-value="field.props.onChange({ value: $event })" @load-error="handleCategoryLoadError" />
            <label for="trip-categories">Categories (up to {{ MAX_TRIP_CATEGORIES }})</label>
          </IftaLabel>
          <Message v-if="categoryLoadError || field.invalid" severity="error" size="small"
                   variant="simple">{{ categoryLoadError || field.error?.message }}</Message>
        </FormField>
        <Message v-if="errorMessage" class="form-error" severity="error" :closable="false">{{ errorMessage }}</Message>
      </div>
      <Button class="form-submit" type="submit" fluid :disabled="submitting || !form.valid"
              :loading="submitting" label="Create Trip" icon="pi pi-arrow-up-right" icon-pos="right" />
    </Form>
  </Dialog>
</template>

<style scoped lang="scss">
@use '../../../assets/tokens' as tokens;

:global(.create-trip-dialog) {
  width: min(52rem, calc(100vw - 2rem));
  min-height: min(36rem, calc(100vh - 2rem));
}

:global(.create-trip-dialog .p-dialog-content) {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.dialog-title {
  margin: tokens.$space-xs 0 0;
}

.modal-copy {
  margin: tokens.$space-xs 0 tokens.$space-md;
  font-size: tokens.$font-size-sm;
}

.trip-form {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.form-fields {
  display: grid;
  gap: tokens.$space-xs tokens.$space-sm;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.form-field {
  display: grid;
  grid-template-rows: auto minmax(1.75rem, auto);
  align-content: start;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
}

.form-field--full { grid-column: 1 / -1; }

.trip-form :deep(.p-multiselect-label) {
  flex-wrap: wrap;
  white-space: normal;
}

.trip-form :deep(.p-iftalabel),
.trip-form :deep(.p-inputtext),
.trip-form :deep(.p-datepicker),
.trip-form :deep(.p-inputnumber),
.trip-form :deep(.p-multiselect),
.trip-form :deep(.p-select) {
  width: 100%;
}

.trip-form :deep(.p-inputtext),
.trip-form :deep(.p-select-label),
.trip-form :deep(.p-multiselect-label) {
  line-height: 1.25rem;
}

.trip-form :deep(.p-message) { margin: .375rem 0 0; }

.form-error { grid-column: 1 / -1; }

.form-submit { margin-top: auto; }

@media (max-width: 640px) {
  .form-fields { grid-template-columns: minmax(0, 1fr); }
}
</style>
