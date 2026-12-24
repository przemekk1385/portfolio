import { defineCollection, defineContentConfig, z } from "@nuxt/content";

export default defineContentConfig({
	collections: {
		architecture: defineCollection({
			source: {
				cwd: import.meta.dirname,
				// The dev server watches all of cwd and crashes on node_modules (EMFILE)
				exclude: [".*/**", "node_modules/**"],
				include: "*/ARCHITECTURE.md",
			},
			type: "page",
		}),
		projects: defineCollection({
			source: "projects/**.yml",
			type: "data",
			schema: z.object({
				name: z.string(),
				description: z.string(),
				stack: z.string(),
				technologies: z.array(z.string()),
				architecture: z.string().optional(),
				website: z.string().optional(),
				highlights: z.array(
					z.object({
						title: z.string(),
						text: z.string(),
					}),
				),
			}),
		}),
	},
});
