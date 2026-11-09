<script setup lang="ts">
import Tag from 'primevue/tag'
import { countdownLabel, isPast } from '@/helpers/dates.ts'

defineProps<{ startDate: string }>()
</script>

<template>
  <Tag :value="countdownLabel(startDate)" :severity="isPast(startDate) ? 'secondary' : undefined" rounded />
</template>
