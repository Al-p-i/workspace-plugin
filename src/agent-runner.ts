import { TFile, Vault } from 'obsidian';
import { AgentBlock } from './agent-block-parser';

export interface AgentRequest {
	prompt: string;
	context: string;
	filePath: string;
	metadata: Record<string, any>;
}

export interface AgentResult {
	status: 'success' | 'error';
	output: string;
	summary: string;
	actions?: string[];
	error?: string;
	timestamp: string;
	duration?: number;
}

export class AgentRunner {
	private agentApiUrl: string;
	private agentApiKey: string;
	private vault: Vault;

	constructor(settings: { agentApiUrl: string; agentApiKey: string }, vault: Vault) {
		this.agentApiUrl = settings.agentApiUrl;
		this.agentApiKey = settings.agentApiKey;
		this.vault = vault;
	}

	async execute(request: AgentRequest): Promise<AgentResult> {
		const startTime = Date.now();

		try {
			// For now, we'll use a file-based approach
			// In the future, this can call an actual agent API
			const result = await this.callAgentService(request);
			const duration = Date.now() - startTime;

			return {
				status: 'success',
				output: result.output,
				summary: result.summary || this.extractSummary(result.output),
				actions: result.actions,
				timestamp: new Date().toISOString(),
				duration: Math.round(duration / 1000) // seconds
			};
		} catch (error) {
			const duration = Date.now() - startTime;
			return {
				status: 'error',
				output: '',
				summary: `Error: ${error instanceof Error ? error.message : String(error)}`,
				error: error instanceof Error ? error.message : String(error),
				timestamp: new Date().toISOString(),
				duration: Math.round(duration / 1000)
			};
		}
	}

	private async callAgentService(request: AgentRequest): Promise<{
		output: string;
		summary?: string;
		actions?: string[];
	}> {
		// Option 1: Call HTTP API if configured
		if (this.agentApiUrl && !this.agentApiUrl.includes('file://')) {
			return this.callHttpAgent(request);
		}

		// Option 2: File-based bridge (for Cursor or local agents)
		return this.callFileBasedAgent(request);
	}

	private async callHttpAgent(request: AgentRequest): Promise<{
		output: string;
		summary?: string;
		actions?: string[];
	}> {
		try {
			const response = await fetch(`${this.agentApiUrl}/agent/execute`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'Authorization': this.agentApiKey ? `Bearer ${this.agentApiKey}` : ''
				},
				body: JSON.stringify({
					prompt: request.prompt,
					context: request.context,
					file_path: request.filePath,
					metadata: request.metadata
				})
			});

			if (!response.ok) {
				throw new Error(`Agent API error: ${response.statusText}`);
			}

			const data = await response.json();
			return {
				output: data.output || data.result || '',
				summary: data.summary,
				actions: data.actions
			};
		} catch (error) {
			// Fallback to file-based if HTTP fails
			return this.callFileBasedAgent(request);
		}
	}

	private async callFileBasedAgent(request: AgentRequest): Promise<{
		output: string;
		summary?: string;
		actions?: string[];
	}> {
		const requestsDir = '.agent-requests';
		const resultsDir = '.agent-results';
		
		// Ensure directories exist
		const requestsFolder = this.vault.getAbstractFileByPath(requestsDir);
		if (!requestsFolder) {
			await this.vault.createFolder(requestsDir);
		}
		const resultsFolder = this.vault.getAbstractFileByPath(resultsDir);
		if (!resultsFolder) {
			await this.vault.createFolder(resultsDir);
		}
		
		// Create request file
		const timestamp = Date.now();
		const requestFile = `${requestsDir}/${timestamp}.json`;
		
		try {
			await this.vault.create(requestFile, JSON.stringify(request, null, 2));
		} catch (error) {
			// File might already exist, try to overwrite
			const existingFile = this.vault.getAbstractFileByPath(requestFile);
			if (existingFile && existingFile instanceof TFile) {
				await this.vault.modify(existingFile, JSON.stringify(request, null, 2));
			} else {
				throw new Error(`Failed to create request file: ${error}`);
			}
		}
		
		// Wait for result (poll)
		const resultFile = `${resultsDir}/${timestamp}.json`;
		const maxWait = 60000; // 60 seconds
		const pollInterval = 1000; // 1 second
		const startTime = Date.now();
		
		while (Date.now() - startTime < maxWait) {
			const file = this.vault.getAbstractFileByPath(resultFile);
			if (file && file instanceof TFile) {
				try {
					const content = await this.vault.read(file);
					const result = JSON.parse(content);
					
					// Clean up request file
					const reqFile = this.vault.getAbstractFileByPath(requestFile);
					if (reqFile && reqFile instanceof TFile) {
						await this.vault.delete(reqFile);
					}
					
					return {
						output: result.output || '',
						summary: result.summary,
						actions: result.actions || []
					};
				} catch (error) {
					// Result file might be incomplete, continue waiting
					await new Promise(resolve => setTimeout(resolve, pollInterval));
					continue;
				}
			}
			await new Promise(resolve => setTimeout(resolve, pollInterval));
		}
		
		// Clean up request file on timeout
		const reqFile = this.vault.getAbstractFileByPath(requestFile);
		if (reqFile && reqFile instanceof TFile) {
			await this.vault.delete(reqFile);
		}
		
		throw new Error('Agent execution timeout - no result file created within 60 seconds');
	}

	private extractSummary(output: string): string {
		// Try to extract a summary from the output
		// Look for common patterns like "Summary:", first paragraph, etc.
		const summaryMatch = output.match(/Summary[:\s]+([^\n]+)/i);
		if (summaryMatch && summaryMatch[1]) return summaryMatch[1].trim();

		// Take first sentence or first 100 chars
		const sentences = output.split(/[.!?]/);
		const firstSentence = sentences[0];
		if (firstSentence && firstSentence.length > 0 && firstSentence.length < 150) {
			return firstSentence.trim();
		}

		return output.substring(0, 100).trim() + (output.length > 100 ? '...' : '');
	}
}

