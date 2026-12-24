<template>
  <header
    class="relative overflow-hidden pb-12 md:flex md:min-h-[min(100svh,51.25rem)] md:items-center md:py-10"
  >
    <img
      src="/images/portrait.jpg"
      alt="Portrait of Przemysław Kaliś"
      width="1252"
      height="1365"
      fetchpriority="high"
      class="aspect-[1/.95] w-full mask-[linear-gradient(#000_75%,transparent)] object-cover object-top md:absolute md:right-[max(0px,calc(50vw-43.75rem))] md:bottom-0 md:aspect-auto md:h-full md:w-[62%] md:mask-[linear-gradient(90deg,transparent,#000_22%,#000_85%,transparent)]"
    />
    <div class="relative -mt-14 w-full px-[max(5vw,1.25rem)] md:mt-0">
      <div class="mx-auto max-w-310">
        <h1 class="text-[clamp(3.25rem,8.6vw,7.5rem)] leading-[.9]">
          Przemysław<br />Kaliś
        </h1>
        <p class="mt-6 mb-8 max-w-[34ch] text-[clamp(1.0625rem,1.6vw,1.25rem)]">
          Full-stack software engineer at Glamox, working on an IoT platform
          from the devices on site to the cloud behind them.
        </p>
        <div class="flex flex-wrap gap-3">
          <v-button to="#work" primary>See my work</v-button>
          <v-button to="https://www.linkedin.com/in/przemyslaw-kalis/">
            LinkedIn
          </v-button>
          <v-button to="https://github.com/przemekk1385">GitHub</v-button>
        </div>
      </div>
    </div>
  </header>
</template>
