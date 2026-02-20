# Connecting Real Agents

Yes, you can run real agents! The plugin supports two approaches:

1. **HTTP API** - Connect to any agent service via HTTP
2. **File-based Bridge** - Connect to local agents (like Cursor) via file system

---

## Option 1: HTTP API (Recommended)

### How It Works

The plugin makes HTTP POST requests to your agent service. Configure the API URL in settings.

### Setup Steps

1. **Start your agent service** (must expose HTTP endpoint)
2. **Configure in Obsidian:**
   - Settings → Agent Workspace
   - Set "Agent API URL" to your service endpoint (e.g., `http://localhost:8000`)
   - Set "Agent API Key" if required

### Expected API Format

Your agent service must expose a POST endpoint at `/agent/execute`:

**Request:**
```json
{
  "prompt": "Connect Kafka to the service",
  "context": "Full document context above the agent block...",
  "file_path": "projects/kafka-integration/task.md",
  "metadata": {
    "status": "IN_PROGRESS",
    "priority": "HIGH",
    "project": "kafka-integration"
  }
}
```

**Response:**
```json
{
  "status": "success",
  "output": "Full agent output and reasoning...",
  "summary": "Successfully connected to Kafka at kafka:9092",
  "actions": [
    "Created kafka-config.yml",
    "Updated service configuration",
    "Tested connection"
  ]
}
```

### Example Agent Service (Python/FastAPI)

```python
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from langchain.agents import initialize_agent
from langchain.llms import OpenAI

app = FastAPI()

class AgentRequest(BaseModel):
    prompt: str
    context: str
    file_path: str
    metadata: dict

class AgentResponse(BaseModel):
    status: str
    output: str
    summary: str
    actions: list[str]

@app.post("/agent/execute", response_model=AgentResponse)
async def execute_agent(request: AgentRequest):
    # Initialize your agent here
    # This is a simplified example
    
    try:
        # Build full prompt with context
        full_prompt = f"""
        Context:
        {request.context}
        
        Task:
        {request.prompt}
        """
        
        # Execute agent (example with LangChain)
        # result = agent.run(full_prompt)
        
        # For now, return example response
        return AgentResponse(
            status="success",
            output="Agent executed successfully. Created configuration files.",
            summary="Successfully completed the task",
            actions=["Created config file", "Updated service"]
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
```

### Example Agent Service (Node.js/Express)

```javascript
const express = require('express');
const app = express();

app.use(express.json());

app.post('/agent/execute', async (req, res) => {
  const { prompt, context, file_path, metadata } = req.body;
  
  try {
    // Execute your agent here
    // const result = await yourAgent.execute(prompt, context);
    
    res.json({
      status: 'success',
      output: 'Agent executed successfully',
      summary: 'Task completed',
      actions: ['Action 1', 'Action 2']
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      output: '',
      summary: `Error: ${error.message}`,
      actions: []
    });
  }
});

app.listen(8000, () => {
  console.log('Agent service running on http://localhost:8000');
});
```

---

## Option 2: File-Based Bridge (For Cursor/Local Agents)

### How It Works

The plugin writes request files that your local agent reads, processes, and writes results back.

### Setup Steps

1. **Create request/result directories** in your vault:
   - `.agent-requests/` - Plugin writes requests here
   - `.agent-results/` - Agent writes results here

2. **Set up agent watcher** (Python example):

```python
# agent_bridge.py
import json
import time
from pathlib import Path
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

class AgentBridge:
    def __init__(self, vault_path, requests_dir='.agent-requests', results_dir='.agent-results'):
        self.vault_path = Path(vault_path)
        self.requests_dir = self.vault_path / requests_dir
        self.results_dir = self.vault_path / results_dir
        
        # Create directories
        self.requests_dir.mkdir(exist_ok=True)
        self.results_dir.mkdir(exist_ok=True)
        
        # Watch for new requests
        self.observer = Observer()
        self.observer.schedule(
            RequestHandler(self),
            str(self.requests_dir),
            recursive=False
        )
        self.observer.start()
    
    def process_request(self, request_file):
        """Process a request file and create result"""
        with open(request_file, 'r') as f:
            request = json.load(f)
        
        # Execute agent (example)
        result = self.execute_agent(request)
        
        # Write result
        result_file = self.results_dir / f"{request_file.stem}.json"
        with open(result_file, 'w') as f:
            json.dump(result, f, indent=2)

class RequestHandler(FileSystemEventHandler):
    def __init__(self, bridge):
        self.bridge = bridge
    
    def on_created(self, event):
        if event.src_path.endswith('.json'):
            time.sleep(0.1)  # Wait for file to be fully written
            self.bridge.process_request(Path(event.src_path))

# Run bridge
if __name__ == '__main__':
    bridge = AgentBridge('/path/to/your/vault')
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        bridge.observer.stop()
    bridge.observer.join()
```

3. **Update plugin to use file-based approach:**

Currently, the file-based method is a placeholder. You need to implement it in `agent-runner.ts`:

```typescript
private async callFileBasedAgent(request: AgentRequest): Promise<{
    output: string;
    summary?: string;
    actions?: string[];
}> {
    const vault = this.app.vault;
    const requestsDir = '.agent-requests';
    const resultsDir = '.agent-results';
    
    // Create request file
    const timestamp = Date.now();
    const requestFile = `${requestsDir}/${timestamp}.json`;
    await vault.create(requestFile, JSON.stringify(request, null, 2));
    
    // Wait for result (poll)
    const resultFile = `${resultsDir}/${timestamp}.json`;
    const maxWait = 60000; // 60 seconds
    const startTime = Date.now();
    
    while (Date.now() - startTime < maxWait) {
        const file = vault.getAbstractFileByPath(resultFile);
        if (file && file instanceof TFile) {
            const content = await vault.read(file);
            const result = JSON.parse(content);
            return {
                output: result.output || '',
                summary: result.summary,
                actions: result.actions
            };
        }
        await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second
    }
    
    throw new Error('Agent execution timeout');
}
```

---

## Option 3: Direct Integration (Advanced)

You can also modify the plugin to directly integrate with specific agents:

### Cursor Integration

Since Cursor doesn't expose an API, you could:
1. Use Cursor's file system access
2. Create a bridge service that Cursor can call
3. Use Cursor's command palette to trigger agent execution

### LangChain Integration

```typescript
// In agent-runner.ts, add direct LangChain support
import { ChatOpenAI } from "langchain/chat_models/openai";
import { initializeAgentExecutorWithOptions } from "langchain/agents";

private async callLangChainAgent(request: AgentRequest) {
    const model = new ChatOpenAI({ temperature: 0 });
    const tools = [/* your tools */];
    const executor = await initializeAgentExecutorWithOptions(tools, model, {
        agentType: "zero-shot-react-description",
    });
    
    const result = await executor.run(request.prompt);
    return {
        output: result,
        summary: this.extractSummary(result),
        actions: [] // Extract from agent's tool calls
    };
}
```

---

## Testing Your Setup

1. **Test HTTP API:**
   ```bash
   curl -X POST http://localhost:8000/agent/execute \
     -H "Content-Type: application/json" \
     -d '{
       "prompt": "Test prompt",
       "context": "Test context",
       "file_path": "test.md",
       "metadata": {}
     }'
   ```

2. **Test in Obsidian:**
   - Create a markdown file with an agent block
   - Run the agent block
   - Check if result file is created

---

## Current Status

✅ **HTTP API**: Fully implemented, just needs your agent service  
⚠️ **File-based**: Placeholder, needs implementation  
⚠️ **Direct integration**: Not implemented, requires custom code

---

## Next Steps

1. **Choose your approach** (HTTP API is easiest)
2. **Set up your agent service**
3. **Configure in Obsidian settings**
4. **Test with a simple agent block**

Would you like me to:
- Implement the file-based bridge fully?
- Create a complete example agent service?
- Add support for a specific agent framework?

