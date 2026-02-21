# Agent Workspace Plugin

A task-oriented workspace plugin for Obsidian that allows you to execute AI agents directly from markdown documents using agent blocks.

## Features

- **Agent Blocks**: Execute AI agents directly from markdown using ` ```agent` blocks
- **Sequential Context**: Each agent only sees content above its block (natural workflow)
- **Result Files**: Agent results stored in separate files, summaries inline
- **Clean Workflow**: Continuous writing experience with collapsible results

## Usage

### Creating Agent Blocks

In any markdown file, create an agent block using **3 backticks** with "agent" as the language:

```agent
Your prompt to the agent here
```

**Note:** Use standard markdown code block syntax with `agent` as the language identifier. This works with Obsidian's built-in code block processor.

### Running Agents

1. **Run block at cursor**: Place cursor in an agent block and use command palette: "Run Agent Block"
2. **Run all pending blocks**: Command palette: "Run All Pending Agent Blocks"

### Result Format

After execution, the plugin will:
1. Create a result file in `.agent-results/` folder
2. Update the main file with:
   - Status indicator (✅ Completed, ⏳ Running, ❌ Failed)
   - Summary of the result
   - Link to full result file

Example:

```agent
Connect Kafka to the service
```

🤖 ✅ Completed (2m ago) | [▶ Expand] [🔄 Re-run]

**Summary:** Successfully connected to Kafka at kafka:9092.

[Full result: `.agent-results/2024-01-15-10-30-connect-kafka.md`]

## Configuration

Go to **Settings → Agent Workspace** to configure:

- **Agent API URL**: URL for your agent service (leave empty for file-based agents)
- **Agent API Key**: API key for authentication (if required)
- **Results Folder**: Folder where result files are stored (default: `.agent-results`)

## Context

Each agent block receives:
- Document frontmatter (status, priority, project, etc.)
- All content above the agent block
- Summaries from previous agent blocks (if any)

This ensures a natural sequential workflow where each step builds on the previous.

## Result Files

Result files are stored in `.agent-results/` with the format:
- Filename: `{timestamp}-{slug}.md`
- Contains: Full prompt, context used, result, actions taken, raw output

## Development

### Building

```bash
npm run build
```

### Development Mode

```bash
npm run dev
```

## Example Workflow

1. Create a task file with agent blocks
2. Add context and notes
3. Run agent blocks sequentially
4. Each agent sees previous results and your notes
5. Continue until task is complete

## Future Features

- Collapsible result UI in reading mode
- Agent block templates
- Result file management
- Integration with more agent services
