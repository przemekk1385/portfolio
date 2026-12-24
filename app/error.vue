<template>
  <div class="flex min-h-svh flex-col">
    <the-nav />
    <main class="flex grow items-center px-[max(5vw,1.25rem)] py-12">
      <div class="mx-auto w-full max-w-310">
        <h1 class="text-[clamp(3.25rem,8.6vw,7.5rem)] leading-[.9]">
          {{ message }}
        </h1>
        <p class="text-ash mt-6 mb-8">
          The projects and everything else are on the home page.
        </p>
        <v-button to="/" primary>Go to the home page</v-button>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import type { NuxtError } from "#app";

const props = defineProps<{
	error: NuxtError;
}>();

const message = computed(() =>
	props.error.statusCode === 404
		? "This page doesn't exist"
		: "Something went wrong",
);

useHead({
	title: () => `${message.value} | Przemysław Kaliś`,
});
</script>
