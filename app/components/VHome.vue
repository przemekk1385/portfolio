<template>
  <v-section class="bg-ember text-night relative overflow-hidden">
    <svg
      class="absolute top-1/2 -right-45 size-225 -translate-y-1/2 opacity-10"
      viewBox="0 0 900 900"
      fill="none"
      stroke="currentColor"
      stroke-width="26"
      aria-hidden="true"
    >
      <circle
        v-for="radius in [60, 150, 240, 330, 420]"
        :key="radius"
        cx="450"
        cy="450"
        :r="radius"
      />
    </svg>
    <div class="relative grid items-center gap-x-16 gap-y-10 md:grid-cols-2">
      <div class="grid gap-5">
        <v-h2>At home, the hardware is mine too</v-h2>
        <p>
          parrot-ha runs presence sensing, lighting and heating around Home
          Assistant. ESP32 boards with my own C++ components stand in for the
          lamps' radio remotes.
        </p>
        <p>
          It replaced parrot, a Raspberry Pi service built on a protocol I
          reverse-engineered from radio captures.
        </p>
        <div class="flex flex-wrap gap-x-4 underline underline-offset-4">
          <NuxtLink
            v-for="name in ['parrot-ha', 'parrot']"
            :key="name"
            :to="`/${name}`"
            class="hover:text-white"
          >
            {{ name }} architecture
          </NuxtLink>
        </div>
      </div>
      <div class="grid gap-5">
        <v-story title="A lamp that gets watched">
          One lamp flickers at certain settings. Its board measures the light,
          spots the flicker and shifts the colour temperature slightly to get
          rid of it.
        </v-story>
        <v-story title="Heating that outlives its gateway">
          The gateway to the radiator valves sometimes drops out, so the
          schedule lives on the valves. Home Assistant only writes and checks
          it.
        </v-story>
        <v-story title="Back on its own after a power cut">
          The community integration could hang until Home Assistant was
          restarted. I wrote a smaller one that keeps retrying until the lamp
          answers.
        </v-story>
      </div>
    </div>
  </v-section>
</template>
