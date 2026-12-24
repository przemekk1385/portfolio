export function useTitle() {
	const siteTitle = "Przemysław Kaliś";

	const titleTemplate = (pageTitle: string): string =>
		`${pageTitle} | ${siteTitle}`;

	return { titleTemplate };
}
