import { App, Editor, MarkdownView, Notice, Plugin, TFile } from 'obsidian';
import { DEFAULT_SETTINGS, AgentWorkspaceSettings, AgentWorkspaceSettingTab } from './settings';
import { AgentBlockParser, AgentBlock } from './agent-block-parser';
import { AgentRunner, AgentRequest } from './agent-runner';
import { registerAgentHighlight } from './agent-highlight';

export default class AgentWorkspacePlugin extends Plugin {
	settings: AgentWorkspaceSettings;
	parser: AgentBlockParser;
	runner: AgentRunner;

	async onload() {
		await this.loadSettings();

		this.parser = new AgentBlockParser();
		this.runner = new AgentRunner(
			{
				agentApiUrl: this.settings.agentApiUrl,
				agentApiKey: this.settings.agentApiKey
			},
			this.app.vault
		);

		// Register command to run agent block at cursor
		this.addCommand({
			id: 'run-agent-block',
			name: 'Run Agent Block',
			editorCallback: (editor: Editor, view: MarkdownView) => {
				this.runAgentBlockAtCursor(editor, view);
			}
		});

		// Register command to run all pending agent blocks
		this.addCommand({
			id: 'run-all-agent-blocks',
			name: 'Run All Pending Agent Blocks',
			editorCallback: (editor: Editor, view: MarkdownView) => {
				this.runAllPendingBlocks(editor, view);
			}
		});

		// Note: No longer using code block processor for @agent mentions
		// Agent blocks are now inline mentions: @agent prompt text

		// Register DOM event listener for auto-trigger on Enter after @agent
		this.registerDomEvent(document, 'keydown', (evt: KeyboardEvent) => {
			if (evt.key === 'Enter' && !evt.shiftKey && !evt.ctrlKey && !evt.metaKey) {
				const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
				if (activeView && activeView.editor) {
					// Small delay to allow Enter to complete
					setTimeout(() => {
						this.handleEnterKeyPress(activeView.editor!);
					}, 50);
				}
			}
		});

		// Add settings tab
		this.addSettingTab(new AgentWorkspaceSettingTab(this.app, this));

		// Highlight @agent in reading view and editor
		registerAgentHighlight(this);

		new Notice('Agent Workspace plugin loaded');
	}

	onunload() {
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	async runAgentBlockAtCursor(editor: Editor, view: MarkdownView) {
		const cursor = editor.getCursor();
		const content = editor.getValue();
		const blocks = this.parser.parse(content);

		// Find block at cursor position
		const block = blocks.find(b =>
			cursor.line >= b.startLine && cursor.line <= b.endLine
		);

		if (!block) {
			new Notice('No agent block found at cursor position');
			return;
		}

		if (block.status === 'running') {
			new Notice('Agent block is already running');
			return;
		}

		await this.executeAgentBlock(block, view.file!, editor);
	}

	async runAllPendingBlocks(editor: Editor, view: MarkdownView) {
		const content = editor.getValue();
		const blocks = this.parser.parse(content);
		const pendingBlocks = blocks.filter(b => b.status === 'pending' || b.status === 'failed');

		if (pendingBlocks.length === 0) {
			new Notice('No pending agent blocks found');
			return;
		}

		new Notice(`Running ${pendingBlocks.length} agent block(s)...`);

		for (const block of pendingBlocks) {
			await this.executeAgentBlock(block, view.file!, editor);
		}
	}

	async executeAgentBlock(block: AgentBlock, taskFile: TFile, editor: Editor) {
		// Don't show status - agent will execute silently

		try {
			// Build context (content above only)
			const fullContent = editor.getValue();
			const context = this.buildContext(fullContent, block);

		// Extract metadata
		const metadata = this.extractMetadata(fullContent);

		// Execute agent
		const result = await this.runner.execute({
			prompt: block.content,
			context: context,
			filePath: taskFile.path,
			metadata: metadata
		});

		// Update main file with result (inline, no separate file)
		await this.updateMainFileWithResult(block, result, editor);

			new Notice('Agent block completed');
		} catch (error) {
			new Notice(`Agent execution failed: ${error instanceof Error ? error.message : String(error)}`);
		}
	}

	buildContext(content: string, currentBlock: AgentBlock): string {
		// Extract content above the current block only
		const lines = content.split('\n');
		const contextLines: string[] = [];

		// Add frontmatter if exists
		if (lines[0] === '---') {
			const endFrontmatter = lines.indexOf('---', 1);
			if (endFrontmatter > 0) {
				contextLines.push(...lines.slice(0, endFrontmatter + 1));
			}
		}

		// Add content before current block
		contextLines.push(...lines.slice(0, currentBlock.startLine));

		// Previous agent blocks are included in the content above

		return contextLines.join('\n');
	}

	extractMetadata(content: string): Record<string, any> {
		const metadata: Record<string, any> = {};

		// Extract YAML frontmatter
		if (content.startsWith('---')) {
			const endFrontmatter = content.indexOf('---', 3);
			if (endFrontmatter > 0) {
				const frontmatter = content.slice(4, endFrontmatter);
				const lines = frontmatter.split('\n');
				for (const line of lines) {
					const match = line.match(/^(\w+):\s*(.+)$/);
					if (match && match[1] && match[2]) {
						const key = match[1].trim();
						let value: any = match[2].trim();

						// Try to parse as boolean or number
						if (value === 'true') value = true;
						else if (value === 'false') value = false;
						else if (!isNaN(Number(value))) value = Number(value);

						metadata[key] = value;
					}
				}
			}
		}

		return metadata;
	}


	async updateMainFileWithResult(
		block: AgentBlock,
		result: any,
		editor: Editor
	) {
		const content = editor.getValue();
		const afterBlock = content.substring(block.endPos);
		
		// Remove existing result section if present
		// Match callout: > [!agent] ... until we hit a blank line (callout ends at blank line in Obsidian)
		let cleanedAfter = afterBlock;
		
		// Match the entire callout block: from > [!agent] to the blank line after closing ```
		// Pattern: \n\n> [!agent]\n> ```\n> content\n> ```\n\n (blank line ends callout)
		const calloutPattern = /(\n\n> \[!agent\]\n> ```\n(?:> [^\n]*\n)*?> ```\n\n)/;
		const calloutMatch = afterBlock.match(calloutPattern);
		if (calloutMatch) {
			cleanedAfter = afterBlock.substring(calloutMatch[0].length);
		} else {
			// Fallback: match any callout starting with > [!agent] until blank line
			// In Obsidian, callouts end at blank lines
			const fallbackPattern = /(\n\n> \[!agent\]\n(?:> [^\n]*\n)+?)(\n\n)/;
			const fallbackMatch = afterBlock.match(fallbackPattern);
			if (fallbackMatch && fallbackMatch[0]) {
				cleanedAfter = afterBlock.substring(fallbackMatch[0].length);
			}
		}

		// Create result section: callout with code block
		// Ensure callout is properly closed with a blank line after (blank line ends callout in Obsidian)
		const resultSection = `\n\n> [!agent]\n` +
			`> \`\`\`\n` +
			`> ${result.output.split('\n').join('\n> ')}\n` +
			`> \`\`\`\n\n`;

		// Add result section after the agent mention
		const newContent = content.substring(0, block.endPos) + resultSection + cleanedAfter.trimStart();
		editor.setValue(newContent);
	}


	handleEnterKeyPress(editor: Editor) {
		try {
			const cursor = editor.getCursor();
			const content = editor.getValue();
			const lines = content.split('\n');
			
			// Check previous line (since Enter just created a new line)
			// If cursor is at line 0, there's no previous line
			if (cursor.line === 0) return;
			
			const checkLineNumber = cursor.line - 1;
			const checkLine = lines[checkLineNumber];
			
			// Check if line contains @agent with some text after it
			if (checkLine && checkLine.match(/@agent\s+.+$/)) {
				// Get the active markdown view
				const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
				if (activeView && activeView.editor === editor) {
					// Find the agent block at this line
					const blocks = this.parser.parse(content);
					const block = blocks.find(b => b.startLine === checkLineNumber);
					
					if (block && block.status !== 'running' && block.status !== 'completed') {
						// Trigger agent execution
						const file = activeView.file;
						if (file) {
							this.executeAgentBlock(block, file, editor);
						}
					}
				}
			}
		} catch (error) {
			// Silently fail - don't interrupt user's typing
			console.error('Error handling Enter key press:', error);
		}
	}

}
