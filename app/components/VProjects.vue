<template>
  <v-section id="projects">
    <div class="mb-9 grid gap-4">
      <v-h2>What I build outside my day job</v-h2>
      <p class="text-ash">
        AWS serverless and Python on the back end, React or Vue on the front.
        Most of the code is private, so each project comes with its
        architecture, the trade-offs behind it and the bugs worth remembering.
      </p>
    </div>

    <div
      class="mb-6 flex flex-wrap gap-2"
      role="group"
      aria-label="Filter by technology"
    >
      <v-projects-filter
        :pressed="technology === null"
        @click="technology = null"
      >
        All
      </v-projects-filter>
      <v-projects-filter
        v-for="item in technologies"
        :key="item"
        :pressed="technology === item"
        @click="technology = item"
      >
        {{ item }}
      </v-projects-filter>
    </div>

    <div class="divide-rule border-rule divide-y border-y">
      <v-project
        v-for="(item, index) in items"
        :key="item.name"
        :project="item"
        :open="index === 0"
      />
    </div>
  </v-section>
</template>

<script setup lang="ts">
const { items, technologies, technology } = useProjects();
</script>
