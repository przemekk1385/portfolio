import tailwindcss from "@tailwindcss/vite";

export default defineNuxtConfig({
	app: {
		head: {
			htmlAttrs: {
				lang: "en",
			},
			link: [
				{
					rel: "apple-touch-icon",
					sizes: "180x180",
					href: "/apple-touch-icon.png",
				},
				{
					rel: "icon",
					type: "image/png",
					sizes: "32x32",
					href: "/favicon-32x32.png",
				},
			],
			meta: [
				{ name: "theme-color", content: "#020101" },
				{ name: "twitter:card", content: "summary_large_image" },
				{ property: "og:image", content: "https://iamkalis.dev/images/og.jpg" },
				{ property: "og:image:height", content: "630" },
				{ property: "og:image:width", content: "1200" },
				{ property: "og:site_name", content: "Przemysław Kaliś" },
				{ property: "og:type", content: "website" },
			],
		},
	},
	css: ["~/assets/css/tailwind.css"],
	modules: ["@nuxt/content"],
	content: {
		renderer: {
			anchorLinks: false,
		},
	},
	compatibilityDate: "2026-12-24",
	devtools: { enabled: true },
	vite: {
		plugins: [tailwindcss()],
	},
});
