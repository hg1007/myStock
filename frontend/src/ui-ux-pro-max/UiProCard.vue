<script setup lang="ts">
defineOptions({ name: "UiProCard" });
</script>

<template>
  <div class="ui-pro-card">
    <slot />
  </div>
</template>

<style scoped>
.ui-pro-card {
  padding: 0.64rem 0.72rem;
  border-radius: var(--ui-radius-sm);
  background: linear-gradient(160deg, rgba(22, 30, 43, 0.8), rgba(11, 16, 25, 0.92));
  border: 1px solid rgba(118, 144, 181, 0.24);
  box-shadow: 0 6px 15px rgba(0, 0, 0, 0.3);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.ui-pro-card:hover {
  transform: translateY(-1px);
  box-shadow: 0 10px 18px rgba(0, 0, 0, 0.34);
  border-color: rgba(131, 165, 210, 0.4);
}
</style>
