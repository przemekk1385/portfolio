<template>
  <NuxtLink
    :to="props.to"
    class="hover:border-ink hover:bg-ink hover:text-night inline-flex min-h-11.5 items-center rounded-sm border px-5 font-semibold"
    :class="
      props.primary ? 'border-ember bg-ember text-night' : 'border-stone-600'
    "
  >
    <slot></slot>
  </NuxtLink>
</template>

<script setup lang="ts">
const props = defineProps<{
	primary?: boolean;
	to: string;
}>();
</script>
