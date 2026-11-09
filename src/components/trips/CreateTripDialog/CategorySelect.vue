<script setup lang="ts">
import { onMounted, ref } from 'vue'
import MultiSelect from 'primevue/multiselect'
import { getCategories, type Category } from '@/services/categories.ts'
import { MAX_TRIP_CATEGORIES } from '@/services/trips.ts'

const props = defineProps<{ modelValue: number[], invalid?: boolean }>()

const emit = defineEmits<{
  'update:modelValue': [value: number[]]
  'load-error': [message: string]
}>()

const categories = ref<Category[]>([])
const loading = ref(false)

async function loadCategories() {
  loading.value = true
  emit('load-error', '')

  try {
    categories.value = await getCategories()
  } catch {
    emit('load-error', 'Could not load categories. Try again.')
  } finally {
    loading.value = false
  }
}

onMounted(loadCategories)
</script>

<template>
  <MultiSelect
      input-id="trip-categories"
      :model-value="props.modelValue"
      :options="categories"
      option-label="name"
      option-value="id"
      display="chip"
      placeholder="Choose categories"
      filter
      filter-placeholder="Search categories"
      :selection-limit="MAX_TRIP_CATEGORIES"
      :show-toggle-all="false"
      :loading="loading"
      :invalid="props.invalid"
      @update:model-value="emit('update:modelValue', $event ?? [])"
  >
    <template #option="{ option }">
      <div class="category-option">
        <span>{{ option.name }}</span>
        <small v-if="option.description" class="text-muted">{{ option.description }}</small>
      </div>
    </template>
  </MultiSelect>
</template>

<style scoped lang="scss">
.p-multiselect {
  width: 100%;
}

.category-option {
  display: flex;
  flex-direction: column;
}
</style>
