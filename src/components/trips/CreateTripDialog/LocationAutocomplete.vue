<script setup lang="ts">
import {ref} from 'vue'
import AutoComplete, {type AutoCompleteCompleteEvent} from 'primevue/autocomplete'
import {autocompleteLocations, formatLocation, type LocationSuggestion} from '@/services/locations.ts'

const props = defineProps<{ modelValue: string | LocationSuggestion | null, invalid?: boolean }>()

const emit = defineEmits<{
  'update:modelValue': [value: string | LocationSuggestion | null]
  'search-error': [message: string]
}>()

const suggestions = ref<LocationSuggestion[]>([])

async function searchLocations(event: AutoCompleteCompleteEvent) {
  const userInput = event.query.trim()
  emit('search-error', '')

  if (userInput.length < 2 || userInput.length > 100) return

  try {
    suggestions.value = await autocompleteLocations(userInput)
  } catch {
    emit('search-error', 'Could not load locations. Try again.')
  }
}
</script>

<template>
  <AutoComplete
      :model-value="props.modelValue"
      input-id="trip-place-id"
      :suggestions="suggestions"
      :option-label="formatLocation"
      placeholder="Warsaw, Poland"
      :maxlength="100"
      :force-selection="true"
      :delay="300"
      :min-length="2"
      :invalid="props.invalid"
      @complete="searchLocations"
      @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<style scoped lang="scss">
.p-autocomplete,
.p-autocomplete :deep(.p-autocomplete-input) {
  width: 100%;
}
</style>
