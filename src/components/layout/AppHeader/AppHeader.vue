<script setup lang="ts">
import Toolbar from 'primevue/toolbar'
import { RouterLink } from 'vue-router'
</script>

<template>
  <Toolbar class="topbar" aria-label="Main header">
    <template #start>
      <RouterLink class="brand" :to="{ name: 'trips' }" aria-label="Trip it! home">
        <i class="pi pi-map brand-icon" aria-hidden="true"></i>
        Trip it!
      </RouterLink>
    </template>
  </Toolbar>
</template>

<style scoped lang="scss">
@use '../../../assets/tokens' as tokens;

.topbar {
  width: min(tokens.$page-max-width, calc(100% - tokens.$page-inset));
  margin: 0 auto;
  padding-block: tokens.$space-md;
  padding-inline: 0;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: tokens.$space-xs;
  text-decoration: none;
  color: var(--p-primary-color);
  font-size: tokens.$font-size-xl;
  font-weight: 750;
  letter-spacing: -.05em;
}
</style>
