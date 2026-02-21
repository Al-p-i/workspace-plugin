# Example Agent Services

This directory contains example implementations for connecting the Agent Workspace plugin to real AI agents.

## Local Llama Service (Ollama) - Recommended for Local Use

**Setup:**
```bash
# 1. Install Ollama
brew install ollama  # macOS, or download from https://ollama.ai

# 2. Pull a model
ollama pull mistral  # or llama2, codellama, etc.

# 3. Install Python dependencies
pip install fastapi uvicorn requests

# 4. Run the service
export OLLAMA_MODEL=mistral  # or your preferred model
python llama_ollama_service.py
```

**Configure in Obsidian:**
- Settings → Agent Workspace
- Agent API URL: `http://localhost:8000`

**Why Ollama?**
- ✅ Free and local (no API costs)
- ✅ Easy to set up
- ✅ Good performance
- ✅ Many models available (Mistral, Llama 2, Code Llama, etc.)
- ✅ Works on CPU and GPU

## ChatGPT Service

### Python Version

**Setup:**
```bash
cd examples
pip install fastapi uvicorn openai python-dotenv
export OPENAI_API_KEY="your-api-key-here"
python chatgpt_service.py
```

**Or use a .env file:**
```bash
echo "OPENAI_API_KEY=your-api-key-here" > .env
python chatgpt_service.py
```

### Node.js Version

**Setup:**
```bash
cd examples
npm install express openai dotenv cors
echo "OPENAI_API_KEY=your-api-key-here" > .env
node chatgpt_service.js
```

### Configuration

After starting the service, configure in Obsidian:
- Settings → Agent Workspace
- Agent API URL: `http://localhost:8000`
- Leave API Key empty (unless you add auth to the service)

### Environment Variables

- `OPENAI_API_KEY` (required): Your OpenAI API key
- `OPENAI_MODEL` (optional): Model to use (default: `gpt-4`, can use `gpt-3.5-turbo` for cheaper)
- `OPENAI_MAX_TOKENS` (optional): Max tokens in response (default: 2000)
- `PORT` (optional): Port to run on (default: 8000)

### Testing

Test the service:
```bash
curl -X POST http://localhost:8000/agent/execute \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "Create a summary of Kafka integration",
    "context": "Project: kafka-integration\nStatus: In Progress",
    "file_path": "test.md",
    "metadata": {}
  }'
```

Then test in Obsidian by creating an agent block and running it!

