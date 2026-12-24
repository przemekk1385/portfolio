<template>
  <div>
    <h3 class="mb-1.5 text-[1.75rem]">{{ props.title }}</h3>
    <p><slot></slot></p>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
	title: string;
}>();
</script>
