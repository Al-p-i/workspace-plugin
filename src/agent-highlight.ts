import type { Plugin } from "obsidian";
import { Decoration, EditorView } from "@codemirror/view";

const AGENT_TOKEN = "@agent";
const AGENT_TOKEN_LEN = AGENT_TOKEN.length;

/**
 * Wrap every occurrence of @agent in text nodes inside `el` with
 * <span class="agent-invocation">@agent</span> for reading view styling.
 */
function wrapAgentInReadingView(el: HTMLElement): void {
	const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
		acceptNode(node: Text) {
			return node.textContent?.includes(AGENT_TOKEN)
				? NodeFilter.FILTER_ACCEPT
				: NodeFilter.FILTER_REJECT;
		},
	});

	const toReplace: { node: Text; replacement: DocumentFragment }[] = [];
	let textNode: Text | null;
	while ((textNode = walker.nextNode() as Text | null)) {
		if (!textNode?.textContent) continue;
		const parts = textNode.textContent.split(/(@agent)/g);
		if (parts.length <= 1) continue;
		const fragment = document.createDocumentFragment();
		for (const part of parts) {
			if (part === AGENT_TOKEN) {
				const span = document.createElement("span");
				span.className = "agent-invocation";
				span.textContent = AGENT_TOKEN;
				fragment.appendChild(span);
			} else {
				fragment.appendChild(document.createTextNode(part));
			}
		}
		toReplace.push({ node: textNode, replacement: fragment });
	}

	for (const { node, replacement } of toReplace) {
		node.parentNode?.replaceChild(replacement, node);
	}
}

/**
 * Extension that decorates every @agent in the editor with class "agent-invocation".
 */
function agentHighlightExtension() {
	const mark = Decoration.mark({ class: "agent-invocation" });
	return EditorView.decorations.of((view: EditorView) => {
		const doc = view.state.doc.toString();
		const ranges: ReturnType<typeof mark.range>[] = [];
		const re = /@agent/g;
		let m: RegExpExecArray | null;
		while ((m = re.exec(doc)) !== null) {
			ranges.push(mark.range(m.index, m.index + AGENT_TOKEN_LEN));
		}
		return Decoration.set(ranges, true);
	});
}

/**
 * Register reading-view highlighting (post-processor) and editor highlighting (extension).
 */
export function registerAgentHighlight(plugin: Plugin): void {
	plugin.registerMarkdownPostProcessor((el) => {
		wrapAgentInReadingView(el);
	});
	plugin.registerEditorExtension(agentHighlightExtension());
}
