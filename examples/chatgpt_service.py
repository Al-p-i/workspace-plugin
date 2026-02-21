#!/usr/bin/env python3
"""
ChatGPT Agent Service for Obsidian Agent Workspace Plugin

This service wraps the ChatGPT API and provides an HTTP endpoint
that the Obsidian plugin can call.

Setup:
1. pip install fastapi uvicorn openai python-dotenv
2. export OPENAI_API_KEY="your-key-here"
3. python chatgpt_service.py

Then configure in Obsidian:
- Settings → Agent Workspace → Agent API URL: http://localhost:8000
"""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from openai import OpenAI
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

# Initialize OpenAI client
api_key = os.getenv('OPENAI_API_KEY')
if not api_key:
    raise ValueError("OPENAI_API_KEY environment variable not set")

client = OpenAI(api_key=api_key)

# Model configuration
DEFAULT_MODEL = os.getenv('OPENAI_MODEL', 'gpt-4')
MAX_TOKENS = int(os.getenv('OPENAI_MAX_TOKENS', '2000'))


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
    """Extract summary from ChatGPT output"""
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
    """Extract actions from ChatGPT output"""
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
            # Extract list items
            items = re.findall(r'[-*]\s*([^\n]+)', action_text)
            if items:
                actions = [item.strip() for item in items[:5]]
    
    return actions if actions else ["Task executed"]


@app.get("/")
async def root():
    return {
        "service": "ChatGPT Agent Service",
        "status": "running",
        "model": DEFAULT_MODEL
    }


@app.post("/agent/execute", response_model=AgentResponse)
async def execute_agent(request: AgentRequest):
    """Execute an agent task using ChatGPT"""
    try:
        # Build full prompt with context
        full_prompt = f"""You are an AI agent helping with tasks in an Obsidian workspace.

Context from the document:
{request.context}

Current task:
{request.prompt}

Respond with the direct output or answer. For simple questions (e.g. factual, retrieval), give only the answer. For multi-step tasks you may add a brief summary and the key result; avoid boilerplate like "List of actions taken" unless the task explicitly asks for it. Be specific and concise. If this is a coding task, provide code examples. If this is a research task, provide findings. If this is a planning task, provide a structured plan."""

        # Call ChatGPT API
        response = client.chat.completions.create(
            model=DEFAULT_MODEL,
            messages=[
                {
                    "role": "system",
                    "content": "You are a helpful AI agent that executes tasks in an Obsidian workspace. Respond with the direct output or answer; avoid unnecessary structure unless the task asks for it."
                },
                {
                    "role": "user",
                    "content": full_prompt
                }
            ],
            temperature=0.7,
            max_tokens=MAX_TOKENS
        )

        output = response.choices[0].message.content

        # Extract summary and actions
        summary = extract_summary(output)
        actions = extract_actions(output)

        return AgentResponse(
            status="success",
            output=output,
            summary=summary,
            actions=actions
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
    print(f"Starting ChatGPT Agent Service on http://localhost:{port}")
    print(f"Using model: {DEFAULT_MODEL}")
    print(f"Make sure OPENAI_API_KEY is set!")
    
    uvicorn.run(app, host="0.0.0.0", port=port)

