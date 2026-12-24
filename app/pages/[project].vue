<template>
  <div>
    <the-nav />
    <main v-if="data" class="pt-6 pb-24">
      <v-container>
        <div
          class="grid grid-cols-1 gap-x-16 lg:grid-cols-[minmax(0,1fr)_16rem]"
        >
          <article
            class="prose prose-invert prose-h1:text-[clamp(2.75rem,8vw,6rem)] prose-h2:text-4xl prose-h3:text-2xl prose-headings:leading-none prose-headings:font-extrabold prose-headings:text-ink prose-a:text-ember prose-li:max-w-[62ch] prose-strong:text-ink prose-code:text-ink prose-code:font-normal prose-code:wrap-anywhere prose-code:before:content-none prose-code:after:content-none max-w-none text-[1.0625rem]"
          >
            <ContentRenderer
              :value="data"
              :components="{ a: MdcLink, pre: MdcDiagram }"
            />
          </article>
          <aside class="hidden lg:block">
            <nav
              aria-label="On this page"
              class="border-rule sticky top-6 mt-4 border-l"
            >
              <ul>
                <li v-for="{ id, text } in data.body.toc?.links" :key="id">
                  <NuxtLink
                    :to="`#${id}`"
                    class="text-ash hover:text-ember block px-4 py-1.5 text-sm"
                  >
                    {{ text }}
                  </NuxtLink>
                </li>
              </ul>
            </nav>
          </aside>
        </div>
      </v-container>
    </main>
    <the-footer />
  </div>
</template>

<script setup lang="ts">
import { MdcDiagram, MdcLink } from "#components";

const route = useRoute();
const { data } = await useAsyncData(route.path, () =>
	queryCollection("architecture")
		.path(`/${route.params.project}/architecture`)
		.first(),
);

if (!data.value) {
	throw createError({
		fatal: true,
		statusCode: 404,
		statusMessage: "Page Not Found",
	});
}

const { titleTemplate } = useTitle();
const title = titleTemplate(data.value.title);
const description = getFirstSentence(data.value.body.value);

useSeoMeta({
	description,
	ogDescription: description,
	ogTitle: title,
	title,
});
</script>
