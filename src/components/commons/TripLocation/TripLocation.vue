<script setup lang="ts">
defineProps<{ city: string, country: string }>()
</script>

<template>
  <span class="trip-location text-muted">
    <i class="pi pi-map-marker" aria-hidden="true"></i>
    {{ city }}, {{ country }}
  </span>
</template>

<style scoped lang="scss">
.trip-location {
  display: inline-flex;
  align-items: center;
  gap: .375rem;
  font-size: .75rem;
  font-weight: 600;
  letter-spacing: .08em;
  text-transform: uppercase;

  .pi { font-size: .75rem; }
}
</style>
