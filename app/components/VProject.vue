<template>
  <details class="group">
    <summary
      class="grid cursor-pointer list-none grid-cols-[1fr_1.75rem] items-start gap-x-8 gap-y-2 py-7 md:grid-cols-[5fr_6fr_1.75rem] [&::-webkit-details-marker]:hidden"
    >
      <h3
        class="group-open:text-ember [summary:hover>&]:text-ember text-[clamp(2rem,4.4vw,3.5rem)] transition-colors"
      >
        {{ props.project.name }}
      </h3>
      <p class="col-span-full row-start-2 md:col-span-1 md:row-start-auto">
        {{ props.project.description }}
      </p>
      <svg
        class="mt-3 size-5"
        viewBox="0 0 20 20"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      >
        <path d="M0 10h20" />
        <path d="M10 0v20" class="group-open:hidden" />
      </svg>
    </summary>

    <div class="grid gap-x-8 gap-y-6 pb-10 md:grid-cols-[5fr_6fr_1.75rem]">
      <div class="grid content-start gap-4.5">
        <p class="text-ash">{{ props.project.stack }}</p>
        <div class="flex flex-wrap gap-3">
          <v-button
            v-if="props.project.architecture"
            :to="props.project.architecture"
          >
            Full architecture
          </v-button>
          <v-button
            v-if="props.project.website"
            :to="`https://${props.project.website}`"
          >
            {{ props.project.website }}
          </v-button>
        </div>
      </div>
      <div class="grid content-start gap-5.5">
        <div v-for="{ text, title } in props.project.highlights" :key="title">
          <h4 class="mb-1 font-semibold">{{ title }}</h4>
          <p class="text-ash">{{ text }}</p>
        </div>
      </div>
    </div>
  </details>
</template>

<script setup lang="ts">
import type { ProjectsCollectionItem } from "@nuxt/content";

const props = defineProps<{
	project: ProjectsCollectionItem;
}>();
</script>
