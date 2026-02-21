/**
 * ChatGPT Agent Service for Obsidian Agent Workspace Plugin
 * 
 * This service wraps the ChatGPT API and provides an HTTP endpoint
 * that the Obsidian plugin can call.
 * 
 * Setup:
 * 1. npm install express openai dotenv cors
 * 2. Create .env file with: OPENAI_API_KEY=your-key-here
 * 3. node chatgpt_service.js
 * 
 * Then configure in Obsidian:
 * - Settings → Agent Workspace → Agent API URL: http://localhost:8000
 */

const express = require('express');
const OpenAI = require('openai');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// Initialize OpenAI client
const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) {
  console.error('ERROR: OPENAI_API_KEY environment variable not set');
  process.exit(1);
}

const openai = new OpenAI({
  apiKey: apiKey
});

// Configuration
const DEFAULT_MODEL = process.env.OPENAI_MODEL || 'gpt-4';
const MAX_TOKENS = parseInt(process.env.OPENAI_MAX_TOKENS || '2000');

function extractSummary(text) {
  // Look for "Summary:" header
  if (text.includes('Summary:')) {
    const summaryPart = text.split('Summary:')[1].split('\n')[0].trim();
    if (summaryPart) return summaryPart;
  }
  
  // Look for "## Summary" markdown header
  if (text.includes('## Summary')) {
    const summaryPart = text.split('## Summary')[1].split('\n\n')[0].trim();
    if (summaryPart) {
      return summaryPart.replace(/\n/g, ' ').trim();
    }
  }
  
  // Take first sentence
  const sentences = text.split('.');
  if (sentences[0] && sentences[0].trim()) {
    return sentences[0].trim() + '.';
  }
  
  // Fallback: first 100 chars
  return text.substring(0, 100).trim() + (text.length > 100 ? '...' : '');
}

function extractActions(text) {
  const actions = [];
  
  // Look for numbered lists (1. 2. 3.)
  const numbered = text.match(/\d+\.\s*([^\n]+)/g);
  if (numbered) {
    actions.push(...numbered.slice(0, 5).map(a => a.replace(/^\d+\.\s*/, '').trim()));
  }
  
  // Look for bullet points (- or *)
  const bullets = text.match(/[-*]\s*([^\n]+)/g);
  if (bullets && actions.length === 0) {
    actions.push(...bullets.slice(0, 5).map(b => b.replace(/^[-*]\s*/, '').trim()));
  }
  
  // Look for "Actions:" section
  if (text.includes('Actions:') || text.includes('Actions taken:')) {
    const actionMatch = text.match(/Actions[:\s]+(.*?)(?:\n\n|$)/s);
    if (actionMatch) {
      const actionText = actionMatch[1];
      const items = actionText.match(/[-*]\s*([^\n]+)/g);
      if (items) {
        return items.slice(0, 5).map(item => item.replace(/^[-*]\s*/, '').trim());
      }
    }
  }
  
  return actions.length > 0 ? actions : ['Task executed'];
}

app.get('/', (req, res) => {
  res.json({
    service: 'ChatGPT Agent Service',
    status: 'running',
    model: DEFAULT_MODEL
  });
});

app.post('/agent/execute', async (req, res) => {
  const { prompt, context, file_path, metadata } = req.body;
  
  try {
    const fullPrompt = `You are an AI agent helping with tasks in an Obsidian workspace.

Context from the document:
${context}

Current task:
${prompt}

Respond with the direct output or answer. For simple questions (e.g. factual, retrieval), give only the answer. For multi-step tasks you may add a brief summary and the key result; avoid boilerplate like "List of actions taken" unless the task explicitly asks for it. Be specific and concise. If this is a coding task, provide code examples. If this is a research task, provide findings. If this is a planning task, provide a structured plan.`;

    const response = await openai.chat.completions.create({
      model: DEFAULT_MODEL,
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
      max_tokens: MAX_TOKENS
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
    console.error('Error executing agent:', error);
    res.status(500).json({
      status: 'error',
      output: '',
      summary: `Error: ${error.message}`,
      actions: []
    });
  }
});

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
  console.log(`ChatGPT Agent Service running on http://localhost:${PORT}`);
  console.log(`Using model: ${DEFAULT_MODEL}`);
  console.log('Make sure OPENAI_API_KEY is set in .env file!');
});

