<template>
  <div
    v-if="svg"
    ref="container"
    class="not-prose border-rule bg-soot my-8 overflow-x-auto rounded-sm border p-5 md:[&_svg]:h-auto md:[&_svg]:max-w-full"
    role="region"
    aria-label="Architecture diagram"
    tabindex="0"
    v-html="svg"
  />
  <pre v-else class="bg-soot">{{ props.code }}</pre>
</template>

<script setup lang="ts">
const props = defineProps<{
	code: string;
}>();

const id = useId();
const svg = ref<string | null>(null);
const container = useTemplateRef("container");

onMounted(async () => {
	const { default: mermaid } = await import("mermaid");
	const fontFamily = getComputedStyle(document.body).fontFamily;
	await document.fonts.load(`16px ${fontFamily}`);

	mermaid.initialize({
		flowchart: { useMaxWidth: false },
		startOnLoad: false,
		theme: "base",
		themeVariables: {
			clusterBkg: "#020101",
			clusterBorder: "#57534d",
			darkMode: true,
			edgeLabelBackground: "#0f0c0b",
			fontFamily,
			lineColor: "#aaa39e",
			primaryBorderColor: "#ff5130",
			primaryColor: "#2b2725",
			primaryTextColor: "#f4f1ee",
			titleColor: "#aaa39e",
		},
	});
	svg.value = (await mermaid.render(`diagram-${id}`, props.code)).svg;
	await nextTick();
	if (container.value) {
		const { clientWidth, scrollWidth } = container.value;
		container.value.scrollLeft = (scrollWidth - clientWidth) / 2;
	}
});
</script>
