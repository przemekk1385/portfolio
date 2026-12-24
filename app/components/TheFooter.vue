<template>
  <footer>
    <v-section>
      <div class="flex flex-wrap items-end justify-between gap-6">
        <div class="grid gap-3">
          <v-h2>Przemysław Kaliś</v-h2>
          <p class="text-ash text-sm">
            Photo:
            <NuxtLink
              to="https://bocerba.com"
              class="hover:text-ember underline underline-offset-4"
              >BoCerba Photography</NuxtLink
            >
          </p>
        </div>
        <div class="flex flex-wrap gap-3">
          <v-button to="https://www.linkedin.com/in/przemyslaw-kalis/">
            LinkedIn
          </v-button>
          <v-button to="https://github.com/przemekk1385">GitHub</v-button>
          <v-button to="https://github.com/przemekk1385/portfolio">
            Architecture docs
          </v-button>
        </div>
      </div>
    </v-section>
  </footer>
</template>
