<script setup lang="ts">
import TripDetails from '@/components/trips/TripDetails/TripDetails.vue'

defineProps<{ id: number }>()
</script>

<template>
  <TripDetails :id="id" />
</template>
