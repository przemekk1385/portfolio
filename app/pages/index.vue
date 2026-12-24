<template>
  <div>
    <v-header />
    <main>
      <v-work />
      <v-projects />
      <v-home />
    </main>
    <the-footer />
  </div>
</template>

<script setup lang="ts">
const title = "Przemysław Kaliś | Full-stack software engineer";
const description =
	"Full-stack software engineer at Glamox. IoT platform work from the devices on site to the cloud, and the systems I build outside my day job.";

useSeoMeta({
	description,
	ogDescription: description,
	ogTitle: title,
	title,
});
</script>
