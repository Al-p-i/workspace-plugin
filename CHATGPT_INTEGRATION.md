# ChatGPT API Integration

Yes! You can use the ChatGPT API with the Agent Workspace plugin. Here are two ways to do it:

---

## Option 1: Simple HTTP Service (Recommended)

Create a simple HTTP service that wraps the ChatGPT API.

### Python Implementation (FastAPI)

```python
# chatgpt_agent_service.py
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from openai import OpenAI
import os

app = FastAPI()

# Initialize OpenAI client
client = OpenAI(api_key=os.getenv('OPENAI_API_KEY'))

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
    try:
        # Build full prompt with context
        full_prompt = f"""You are an AI agent helping with tasks in an Obsidian workspace.

Context from the document:
{request.context}

Current task:
{request.prompt}

Respond with the direct output or answer. For simple questions (e.g. factual, retrieval), give only the answer. For multi-step tasks you may add a brief summary and the key result; avoid boilerplate like "List of actions taken" unless the task explicitly asks for it. Be specific and concise."""

        # Call ChatGPT API
        response = client.chat.completions.create(
            model="gpt-4",  # or "gpt-3.5-turbo" for faster/cheaper
            messages=[
                {"role": "system", "content": "You are a helpful AI agent that executes tasks in an Obsidian workspace. Respond with the direct output or answer; avoid unnecessary structure unless the task asks for it."},
                {"role": "user", "content": full_prompt}
            ],
            temperature=0.7,
            max_tokens=2000
        )

        output = response.choices[0].message.content

        # Extract summary (first paragraph or first sentence)
        summary = extract_summary(output)
        
        # Extract actions (look for numbered lists or bullet points)
        actions = extract_actions(output)

        return AgentResponse(
            status="success",
            output=output,
            summary=summary,
            actions=actions
        )
    except Exception as e:
        return AgentResponse(
            status="error",
            output="",
            summary=f"Error: {str(e)}",
            actions=[]
        )

def extract_summary(text: str) -> str:
    """Extract summary from ChatGPT output"""
    # Look for "Summary:" header
    if "Summary:" in text:
        summary_part = text.split("Summary:")[1].split("\n")[0].strip()
        if summary_part:
            return summary_part
    
    # Take first sentence
    sentences = text.split('.')
    if sentences:
        return sentences[0].strip() + '.'
    
    # Fallback: first 100 chars
    return text[:100].strip() + '...' if len(text) > 100 else text.strip()

def extract_actions(text: str) -> list[str]:
    """Extract actions from ChatGPT output"""
    actions = []
    
    # Look for numbered lists
    import re
    numbered = re.findall(r'\d+\.\s*([^\n]+)', text)
    if numbered:
        actions.extend([a.strip() for a in numbered[:5]])  # Max 5 actions
    
    # Look for bullet points
    bullets = re.findall(r'[-*]\s*([^\n]+)', text)
    if bullets and not actions:
        actions.extend([b.strip() for b in bullets[:5]])
    
    return actions if actions else ["Task executed"]

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
```

### Setup Steps

1. **Install dependencies:**
   ```bash
   pip install fastapi uvicorn openai python-dotenv
   ```

2. **Set your API key:**
   ```bash
   export OPENAI_API_KEY="your-api-key-here"
   ```
   Or create a `.env` file:
   ```
   OPENAI_API_KEY=your-api-key-here
   ```

3. **Run the service:**
   ```bash
   python chatgpt_agent_service.py
   ```

4. **Configure in Obsidian:**
   - Settings → Agent Workspace
   - Agent API URL: `http://localhost:8000`
   - Leave API Key empty (or use it for additional auth if needed)

### Node.js Implementation

```javascript
// chatgpt_agent_service.js
const express = require('express');
const OpenAI = require('openai');
require('dotenv').config();

const app = express();
app.use(express.json());

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

app.post('/agent/execute', async (req, res) => {
  const { prompt, context, file_path, metadata } = req.body;
  
  try {
    const fullPrompt = `You are an AI agent helping with tasks in an Obsidian workspace.

Context from the document:
${context}

Current task:
${prompt}

Respond with the direct output or answer. For simple questions (e.g. factual, retrieval), give only the answer. For multi-step tasks you may add a brief summary and the key result; avoid boilerplate like "List of actions taken" unless the task explicitly asks for it. Be specific and concise.`;

    const response = await openai.chat.completions.create({
      model: 'gpt-4', // or 'gpt-3.5-turbo'
      messages: [
        {
          role: 'system',
          content: 'You are a helpful AI agent that executes tasks in an Obsidian workspace. Respond with the direct output or answer; avoid unnecessary structure unless the task asks for it.'
        },
        {
          role: 'user',
          content: fullPrompt
        }
      ],
      temperature: 0.7,
      max_tokens: 2000
    });

    const output = response.choices[0].message.content;
    const summary = extractSummary(output);
    const actions = extractActions(output);

    res.json({
      status: 'success',
      output: output,
      summary: summary,
      actions: actions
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

function extractSummary(text) {
  if (text.includes('Summary:')) {
    const summaryPart = text.split('Summary:')[1].split('\n')[0].trim();
    if (summaryPart) return summaryPart;
  }
  const sentences = text.split('.');
  if (sentences[0]) {
    return sentences[0].trim() + '.';
  }
  return text.substring(0, 100).trim() + (text.length > 100 ? '...' : '');
}

function extractActions(text) {
  const actions = [];
  const numbered = text.match(/\d+\.\s*([^\n]+)/g);
  if (numbered) {
    actions.push(...numbered.slice(0, 5).map(a => a.replace(/^\d+\.\s*/, '').trim()));
  }
  const bullets = text.match(/[-*]\s*([^\n]+)/g);
  if (bullets && actions.length === 0) {
    actions.push(...bullets.slice(0, 5).map(b => b.replace(/^[-*]\s*/, '').trim()));
  }
  return actions.length > 0 ? actions : ['Task executed'];
}

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
  console.log(`ChatGPT Agent Service running on http://localhost:${PORT}`);
});
```

**Setup:**
```bash
npm install express openai dotenv
node chatgpt_agent_service.js
```

---

## Option 2: Direct Integration in Plugin (Advanced)

You could also modify the plugin to call ChatGPT directly, but this requires:
- Bundling the OpenAI SDK
- Managing API keys in the plugin
- Handling CORS issues

The HTTP service approach is cleaner and more flexible.

---

## Enhanced Version with Tools

For more powerful agents, you can add tools/functions:

```python
from openai import OpenAI

# Define tools (functions) the agent can use
tools = [
    {
        "type": "function",
        "function": {
            "name": "read_file",
            "description": "Read a file from the Obsidian vault",
            "parameters": {
                "type": "object",
                "properties": {
                    "file_path": {
                        "type": "string",
                        "description": "Path to the file"
                    }
                },
                "required": ["file_path"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "write_file",
            "description": "Write content to a file",
            "parameters": {
                "type": "object",
                "properties": {
                    "file_path": {"type": "string"},
                    "content": {"type": "string"}
                },
                "required": ["file_path", "content"]
            }
        }
    }
]

# Call with tools
response = client.chat.completions.create(
    model="gpt-4",
    messages=[...],
    tools=tools,
    tool_choice="auto"
)
```

---

## Cost Considerations

- **GPT-4**: More capable, ~$0.03 per 1K input tokens, ~$0.06 per 1K output tokens
- **GPT-3.5-turbo**: Faster/cheaper, ~$0.0015 per 1K input tokens, ~$0.002 per 1K output tokens

For most tasks, GPT-3.5-turbo is sufficient and much cheaper.

---

## Security

1. **Never commit API keys** - Use environment variables
2. **Add authentication** - Add API key auth to your service if exposing it
3. **Rate limiting** - Add rate limiting to prevent abuse
4. **Input validation** - Validate requests before calling ChatGPT

---

## Quick Start

1. **Create the service file** (Python or Node.js)
2. **Set API key**: `export OPENAI_API_KEY="sk-..."`
3. **Run service**: `python chatgpt_agent_service.py`
4. **Configure Obsidian**: Settings → Agent API URL → `http://localhost:8000`
5. **Test**: Create an agent block and run it!

---

## Example Agent Block

```agent
Create a summary of the Kafka integration project. Include:
- Main components
- Current status
- Next steps
```

The ChatGPT agent will process this and return a structured response!

