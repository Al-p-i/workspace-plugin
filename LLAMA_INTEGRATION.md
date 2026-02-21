# Local Llama Integration

Yes! You can use local Llama models with the Agent Workspace plugin. Here are several approaches:

---

## Option 1: Ollama (Easiest - Recommended)

Ollama is the easiest way to run local Llama models. It provides a simple API similar to OpenAI.

### Setup Ollama

1. **Install Ollama:**
   - macOS: `brew install ollama` or download from https://ollama.ai
   - Linux: `curl -fsSL https://ollama.ai/install.sh | sh`
   - Windows: Download installer from https://ollama.ai

2. **Pull a model:**
   ```bash
   ollama pull llama2        # Llama 2 7B
   ollama pull llama2:13b    # Llama 2 13B
   ollama pull mistral       # Mistral 7B (often better)
   ollama pull codellama     # Code Llama (for coding tasks)
   ```

3. **Test Ollama:**
   ```bash
   ollama run llama2 "Hello, how are you?"
   ```

### Python Service for Ollama

```python
# llama_agent_service.py
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import requests
import os
import re

app = FastAPI()

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configuration
OLLAMA_URL = os.getenv('OLLAMA_URL', 'http://localhost:11434')
OLLAMA_MODEL = os.getenv('OLLAMA_MODEL', 'llama2')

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

def extract_summary(text: str) -> str:
    if "Summary:" in text:
        summary_part = text.split("Summary:")[1].split("\n")[0].strip()
        if summary_part:
            return summary_part
    sentences = text.split('.')
    if sentences and sentences[0].strip():
        return sentences[0].strip() + '.'
    return text[:100].strip() + '...' if len(text) > 100 else text.strip()

def extract_actions(text: str) -> list[str]:
    actions = []
    numbered = re.findall(r'\d+\.\s*([^\n]+)', text)
    if numbered:
        actions.extend([a.strip() for a in numbered[:5]])
    bullets = re.findall(r'[-*]\s*([^\n]+)', text)
    if bullets and not actions:
        actions.extend([b.strip() for b in bullets[:5]])
    return actions if actions else ["Task executed"]

@app.post("/agent/execute", response_model=AgentResponse)
async def execute_agent(request: AgentRequest):
    try:
        full_prompt = f"""You are an AI agent helping with tasks in an Obsidian workspace.

Context from the document:
{request.context}

Current task:
{request.prompt}

Respond with the direct output or answer. For simple questions (e.g. factual, retrieval), give only the answer. For multi-step tasks you may add a brief summary and the key result; avoid boilerplate like "List of actions taken" unless the task explicitly asks for it. Be specific and concise."""

        # Call Ollama API
        response = requests.post(
            f"{OLLAMA_URL}/api/generate",
            json={
                "model": OLLAMA_MODEL,
                "prompt": full_prompt,
                "stream": False,
                "options": {
                    "temperature": 0.7,
                    "num_predict": 2000
                }
            }
        )
        
        response.raise_for_status()
        result = response.json()
        output = result.get('response', '')

        summary = extract_summary(output)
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

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv('PORT', 8000))
    print(f"Llama Agent Service running on http://localhost:{port}")
    print(f"Using Ollama model: {OLLAMA_MODEL}")
    print(f"Ollama URL: {OLLAMA_URL}")
    uvicorn.run(app, host="0.0.0.0", port=port)
```

**Run:**
```bash
pip install fastapi uvicorn requests
export OLLAMA_MODEL=llama2  # or mistral, codellama, etc.
python llama_agent_service.py
```

---

## Option 2: llama.cpp with Python

If you want more control or don't want to use Ollama:

```python
# llama_cpp_service.py
from fastapi import FastAPI
from pydantic import BaseModel
from llama_cpp import Llama
import os

app = FastAPI()

# Load model (adjust path to your model)
MODEL_PATH = os.getenv('LLAMA_MODEL_PATH', './models/llama-2-7b-chat.gguf')
llm = Llama(model_path=MODEL_PATH, n_ctx=2048)

class AgentRequest(BaseModel):
    prompt: str
    context: str
    file_path: str
    metadata: dict

@app.post("/agent/execute")
async def execute_agent(request: AgentRequest):
    full_prompt = f"""Context: {request.context}\n\nTask: {request.prompt}"""
    
    response = llm(
        full_prompt,
        max_tokens=2000,
        temperature=0.7,
        stop=["\n\n"]
    )
    
    output = response['choices'][0]['text']
    # Extract summary and actions...
    return {
        "status": "success",
        "output": output,
        "summary": extract_summary(output),
        "actions": extract_actions(output)
    }
```

**Setup:**
```bash
pip install llama-cpp-python fastapi uvicorn
# Download a GGUF model from HuggingFace
python llama_cpp_service.py
```

---

## Option 3: Transformers (HuggingFace)

For full control with transformers library:

```python
# transformers_service.py
from fastapi import FastAPI
from pydantic import BaseModel
from transformers import AutoTokenizer, AutoModelForCausalLM
import torch

app = FastAPI()

# Load model (this requires significant RAM/VRAM)
MODEL_NAME = "meta-llama/Llama-2-7b-chat-hf"  # or your local path
tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)
model = AutoModelForCausalLM.from_pretrained(
    MODEL_NAME,
    torch_dtype=torch.float16,
    device_map="auto"
)

@app.post("/agent/execute")
async def execute_agent(request: AgentRequest):
    full_prompt = f"Context: {request.context}\n\nTask: {request.prompt}"
    
    inputs = tokenizer(full_prompt, return_tensors="pt")
    outputs = model.generate(
        inputs.input_ids,
        max_length=2000,
        temperature=0.7,
        do_sample=True
    )
    
    output = tokenizer.decode(outputs[0], skip_special_tokens=True)
    # Process output...
```

**Note:** This requires significant RAM/VRAM and model download.

---

## Option 4: vLLM (Fast Inference Server)

For production use with better performance:

```python
# vllm_service.py
from fastapi import FastAPI
from vllm import LLM, SamplingParams

app = FastAPI()

# Initialize vLLM
llm = LLM(model="meta-llama/Llama-2-7b-chat-hf")
sampling_params = SamplingParams(temperature=0.7, max_tokens=2000)

@app.post("/agent/execute")
async def execute_agent(request: AgentRequest):
    full_prompt = f"Context: {request.context}\n\nTask: {request.prompt}"
    
    outputs = llm.generate([full_prompt], sampling_params)
    output = outputs[0].outputs[0].text
    # Process output...
```

---

## Recommended: Ollama Setup

**Why Ollama?**
- ✅ Easiest to set up
- ✅ Handles model management
- ✅ Good performance
- ✅ Simple API
- ✅ Works on CPU and GPU
- ✅ Many models available

**Quick Start:**

1. **Install and pull model:**
   ```bash
   brew install ollama  # or download
   ollama pull mistral  # or llama2, codellama, etc.
   ```

2. **Use the Python service:**
   ```bash
   cd examples
   pip install fastapi uvicorn requests
   export OLLAMA_MODEL=mistral
   python llama_ollama_service.py
   ```

3. **Configure Obsidian:**
   - Settings → Agent Workspace
   - Agent API URL: `http://localhost:8000`

---

## Model Recommendations

- **Mistral 7B**: Best balance of quality and speed
- **Llama 2 7B**: Good general purpose
- **Code Llama**: Best for coding tasks
- **Llama 2 13B**: Better quality, slower
- **Mixtral 8x7B**: Best quality, requires more resources

---

## Performance Tips

1. **Use GPU if available** - Much faster
2. **Use quantized models** - Smaller, faster (Q4, Q5)
3. **Adjust context size** - Smaller = faster
4. **Use streaming** - For better UX (can be added)

---

## Cost Comparison

- **Local Llama**: Free! (just electricity)
- **ChatGPT API**: ~$0.03-0.06 per request
- **Local setup**: One-time cost of hardware

Local is free but requires:
- RAM/VRAM (8GB+ for 7B models, 16GB+ for 13B)
- CPU/GPU processing time
- Storage for models (4-8GB per model)

