export function useProjects() {
	const technology = ref<string | null>(null);
	const { data: allItems } = useAsyncData("projects", () =>
		queryCollection("projects").all(),
	);

	const technologies = computed(() => [
		...new Set(allItems.value?.flatMap(({ technologies }) => technologies)),
	]);
	const items = computed(
		() =>
			allItems.value?.filter(
				({ technologies }) =>
					!technology.value || technologies.includes(technology.value),
			) || [],
	);

	return { items, technologies, technology };
}
