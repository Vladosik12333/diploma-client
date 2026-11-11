<script setup lang="ts">
import Tag from 'primevue/tag'
import { countdownLabel, isPast } from '@/helpers/dates.ts'

defineProps<{ startDate: string; endDate: string }>()
</script>

<template>
  <Tag :value="countdownLabel(startDate, endDate)" :severity="isPast(endDate) ? 'secondary' : undefined" rounded />
</template>
