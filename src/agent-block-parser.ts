export interface AgentBlock {
	startLine: number;
	endLine: number;
	startPos: number;
	endPos: number;
	content: string;
	status: 'pending' | 'running' | 'completed' | 'failed';
}

export class AgentBlockParser {
	private blockRegex = /@agent\s+(.+)$/gm;

	parse(content: string): AgentBlock[] {
		const blocks: AgentBlock[] = [];
		let match;

		this.blockRegex.lastIndex = 0; // Reset regex

		while ((match = this.blockRegex.exec(content)) !== null) {
			if (!match[1]) continue; // Skip if no content captured
			
			const startPos = match.index;
			const endPos = match.index + match[0].length;
			const startLine = content.substring(0, startPos).split('\n').length - 1;
			const endLine = content.substring(0, endPos).split('\n').length - 1;

			// Check for existing result after block
			const resultInfo = this.findResultInfo(content, endPos);

			blocks.push({
				startLine,
				endLine,
				startPos,
				endPos,
				content: match[1].trim(),
				status: resultInfo?.status || 'pending'
			});
		}

		return blocks;
	}

	private findResultInfo(content: string, afterPos: number): {
		status: AgentBlock['status'];
	} | null {
		const afterContent = content.substring(afterPos, afterPos + 500); // Check next 500 chars

		// Look for callout format with code block
		// Pattern: > [!agent] ... ``` ... ```
		const calloutMatch = afterContent.match(/> \[!agent\]/);
		if (calloutMatch) {
			// If callout is present, agent has completed
			return {
				status: 'completed'
			};
		}

		return null;
	}

	findBlockAtLine(content: string, lineNumber: number): AgentBlock | null {
		const blocks = this.parse(content);
		return blocks.find(b => lineNumber >= b.startLine && lineNumber <= b.endLine) || null;
	}

	findBlockAtPosition(content: string, position: number): AgentBlock | null {
		const blocks = this.parse(content);
		return blocks.find(b => position >= b.startPos && position <= b.endPos) || null;
	}
}

