<template>
  <button
    type="button"
    :aria-pressed="props.pressed"
    class="aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-night border-flint min-h-11 cursor-pointer rounded-sm border px-4 text-[.9375rem] font-medium"
  >
    <slot></slot>
  </button>
</template>

<script setup lang="ts">
const props = defineProps<{
	pressed: boolean;
}>();
</script>
