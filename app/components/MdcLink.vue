<template>
  <NuxtLink :to="to"><slot></slot></NuxtLink>
</template>

<script setup lang="ts">
const props = defineProps<{
	href: string;
}>();

const to = computed(() =>
	props.href.replace(/^\.\.\/([\w-]+)\/ARCHITECTURE$/, "/$1"),
);
</script>
