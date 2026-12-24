<template>
  <v-section id="work" class="bg-soot">
    <div class="grid gap-8 md:grid-cols-[5fr_6fr]">
      <div class="grid content-start gap-5">
        <v-h2>At work, from device to cloud</v-h2>
        <p>
          <b>Glamox</b>, Full-stack Software Engineer<br />
          <span class="text-ash">March 2024 to now, Kraków</span>
        </p>
        <p class="text-ash">
          I work across the company's IoT platform, from on-site device software
          to the cloud backend, with a focus on security and CI/CD.
        </p>
      </div>
      <div class="grid content-start gap-6.5">
        <v-story title="Gateways that prove who they are">
          I contribute to the next generation of wireless gateways, which pass
          data from on-site devices towards the cloud. My main focus is their
          link to the access point, where both sides identify each other with
          certificates.
        </v-story>
        <v-story title="Certificates for every device">
          I co-developed the certificate authority that issues and revokes
          device identities, later moved to post-quantum cryptography. Private
          keys stay in the devices' security chips.
        </v-story>
        <v-story title="One codebase instead of 14">
          Consolidation of 14 separately maintained parts of the access point
          software into one codebase with a single build and release process, so
          one change now ships everywhere at once. Signed offline updates
          followed, for sites without internet access.
        </v-story>
      </div>
    </div>

    <ul
      class="border-rule mt-14 grid gap-x-8 gap-y-6 border-t pt-7 md:grid-cols-3"
    >
      <li
        v-for="{ company, description, role } in previousJobs"
        :key="company"
        class="grid content-start gap-0.5"
      >
        <b>{{ company }}</b>
        <span>{{ role }}</span>
        <span class="text-ash">{{ description }}</span>
      </li>
    </ul>
  </v-section>
</template>

<script setup lang="ts">
const previousJobs = [
	{
		company: "Solvbot",
		description: "Legal-tech software for law firms",
		role: "Python Developer, 2023 to 2024",
	},
	{
		company: "Merixstudio",
		description: "Scheduling, e-commerce and business intelligence projects",
		role: "Python Developer, 2022",
	},
	{
		company: "Netguru",
		description:
			"Moving a point-of-sale integration from a monolith to AWS Lambda",
		role: "Python Web Developer, 2021 to 2022",
	},
];
</script>
