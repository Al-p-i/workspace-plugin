import {App, PluginSettingTab, Setting} from "obsidian";
import AgentWorkspacePlugin from "./main";

export interface AgentWorkspaceSettings {
	agentApiUrl: string;
	agentApiKey: string;
}

export const DEFAULT_SETTINGS: AgentWorkspaceSettings = {
	agentApiUrl: '',
	agentApiKey: ''
}

export class AgentWorkspaceSettingTab extends PluginSettingTab {
	plugin: AgentWorkspacePlugin;

	constructor(app: App, plugin: AgentWorkspacePlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const {containerEl} = this;

		containerEl.empty();

		containerEl.createEl('h2', {text: 'Agent Workspace Settings'});

		new Setting(containerEl)
			.setName('Agent API URL')
			.setDesc('URL for the agent service API (leave empty for file-based agents)')
			.addText(text => text
				.setPlaceholder('http://localhost:8000')
				.setValue(this.plugin.settings.agentApiUrl)
				.onChange(async (value) => {
					this.plugin.settings.agentApiUrl = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Agent API Key')
			.setDesc('API key for authentication (if required)')
			.addText(text => text
				.setPlaceholder('Enter API key')
				.setValue(this.plugin.settings.agentApiKey)
				.onChange(async (value) => {
					this.plugin.settings.agentApiKey = value;
					await this.plugin.saveSettings();
				}));
	}
}
