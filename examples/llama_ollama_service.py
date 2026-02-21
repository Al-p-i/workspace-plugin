#!/usr/bin/env python3
"""
Local Llama Agent Service using Ollama

This service connects to Ollama (local Llama models) and provides
an HTTP endpoint for the Obsidian Agent Workspace plugin.

Setup:
1. Install Ollama: https://ollama.ai
2. Pull a model: ollama pull mistral (or llama2, codellama, etc.)
3. pip install fastapi uvicorn requests
4. python llama_ollama_service.py

Then configure in Obsidian:
- Settings → Agent Workspace → Agent API URL: http://localhost:8000
"""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import requests
import os
import re
from typing import Optional

app = FastAPI()

# Enable CORS for Obsidian
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, restrict this
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configuration
OLLAMA_URL = os.getenv('OLLAMA_URL', 'http://localhost:11434')
OLLAMA_MODEL = os.getenv('OLLAMA_MODEL', 'mistral')  # mistral, llama2, codellama, etc.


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
    """Extract summary from model output"""
    # Look for "Summary:" header
    if "Summary:" in text:
        summary_part = text.split("Summary:")[1].split("\n")[0].strip()
        if summary_part:
            return summary_part
    
    # Look for "## Summary" markdown header
    if "## Summary" in text:
        summary_part = text.split("## Summary")[1].split("\n\n")[0].strip()
        if summary_part:
            return summary_part.replace('\n', ' ').strip()
    
    # Take first sentence
    sentences = text.split('.')
    if sentences and sentences[0].strip():
        return sentences[0].strip() + '.'
    
    # Fallback: first 100 chars
    return text[:100].strip() + '...' if len(text) > 100 else text.strip()


def extract_actions(text: str) -> list[str]:
    """Extract actions from model output"""
    actions = []
    
    # Look for numbered lists (1. 2. 3.)
    numbered = re.findall(r'\d+\.\s*([^\n]+)', text)
    if numbered:
        actions.extend([a.strip() for a in numbered[:5]])  # Max 5 actions
    
    # Look for bullet points (- or *)
    bullets = re.findall(r'[-*]\s*([^\n]+)', text)
    if bullets and not actions:
        actions.extend([b.strip() for b in bullets[:5]])
    
    # Look for "Actions:" section
    if "Actions:" in text or "Actions taken:" in text:
        action_section = re.search(r'Actions[:\s]+(.*?)(?:\n\n|\Z)', text, re.DOTALL)
        if action_section:
            action_text = action_section.group(1)
            items = re.findall(r'[-*]\s*([^\n]+)', action_text)
            if items:
                actions = [item.strip() for item in items[:5]]
    
    return actions if actions else ["Task executed"]


@app.get("/")
async def root():
    """Health check endpoint"""
    try:
        # Check if Ollama is running
        response = requests.get(f"{OLLAMA_URL}/api/tags", timeout=2)
        models = response.json().get('models', [])
        model_names = [m.get('name', '') for m in models]
        
        return {
            "service": "Llama Agent Service (Ollama)",
            "status": "running",
            "ollama_url": OLLAMA_URL,
            "configured_model": OLLAMA_MODEL,
            "available_models": model_names,
            "model_available": OLLAMA_MODEL in [m.split(':')[0] for m in model_names]
        }
    except Exception as e:
        return {
            "service": "Llama Agent Service (Ollama)",
            "status": "error",
            "error": f"Cannot connect to Ollama at {OLLAMA_URL}. Make sure Ollama is running.",
            "ollama_url": OLLAMA_URL,
            "configured_model": OLLAMA_MODEL
        }


@app.post("/agent/execute", response_model=AgentResponse)
async def execute_agent(request: AgentRequest):
    """Execute an agent task using local Llama via Ollama"""
    try:
        # Build full prompt with context
        full_prompt = f"""You are an AI agent helping with tasks in an Obsidian workspace.

Context from the document:
{request.context}

Current task:
{request.prompt}

Respond with the direct output or answer. For simple questions (e.g. factual, retrieval), give only the answer. For multi-step tasks you may add a brief summary and the key result; avoid boilerplate like "List of actions taken" unless the task explicitly asks for it. Be specific and concise. If this is a coding task, provide code examples. If this is a research task, provide findings. If this is a planning task, provide a structured plan."""

        # Call Ollama API
        response = requests.post(
            f"{OLLAMA_URL}/api/generate",
            json={
                "model": OLLAMA_MODEL,
                "prompt": full_prompt,
                "stream": False,
                "options": {
                    "temperature": 0.7,
                    "num_predict": 2000,
                    "top_p": 0.9,
                    "top_k": 40
                }
            },
            timeout=120  # 2 minute timeout for large models
        )
        
        response.raise_for_status()
        result = response.json()
        output = result.get('response', '')

        if not output:
            raise ValueError("Empty response from Ollama")

        # Extract summary and actions
        summary = extract_summary(output)
        actions = extract_actions(output)

        return AgentResponse(
            status="success",
            output=output,
            summary=summary,
            actions=actions
        )
    except requests.exceptions.ConnectionError:
        return AgentResponse(
            status="error",
            output="",
            summary="Error: Cannot connect to Ollama. Make sure Ollama is running.",
            actions=[]
        )
    except requests.exceptions.Timeout:
        return AgentResponse(
            status="error",
            output="",
            summary="Error: Request to Ollama timed out. The model might be too slow or the request too large.",
            actions=[]
        )
    except Exception as e:
        error_msg = str(e)
        print(f"Error executing agent: {error_msg}")
        return AgentResponse(
            status="error",
            output="",
            summary=f"Error: {error_msg}",
            actions=[]
        )


if __name__ == "__main__":
    import uvicorn
    
    port = int(os.getenv('PORT', 8000))
    
    print("=" * 60)
    print("Llama Agent Service (Ollama)")
    print("=" * 60)
    print(f"Service URL: http://localhost:{port}")
    print(f"Ollama URL: {OLLAMA_URL}")
    print(f"Model: {OLLAMA_MODEL}")
    print()
    print("Make sure:")
    print("1. Ollama is installed and running")
    print(f"2. Model '{OLLAMA_MODEL}' is pulled: ollama pull {OLLAMA_MODEL}")
    print("3. Configure in Obsidian: Settings → Agent Workspace → Agent API URL")
    print("=" * 60)
    print()
    
    uvicorn.run(app, host="0.0.0.0", port=port)

