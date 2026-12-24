import type { MinimarkNode } from "@nuxt/content";

function getText(node: MinimarkNode): string {
	if (typeof node === "string") return node;
	const [, , ...children] = node;
	return children.map(getText).join("");
}

export function getFirstSentence(nodes: MinimarkNode[]): string {
	const paragraph = nodes.find(([tag]) => tag === "p");
	if (!paragraph) return "";
	return getText(paragraph)
		.replace(/\s+/g, " ")
		.replace(/(?<=\.) .*$/, "");
}
