# Agent Block Syntax Options

## Current Implementation

**Current syntax:** 5 backticks with "agent" language identifier
`````agent
Your prompt here
`````

**Pros:**
- ✅ Uses standard markdown code block syntax
- ✅ Works with Obsidian's markdown processor
- ✅ Easy to type and remember
- ✅ Visually distinct from regular code blocks

**Cons:**
- ❌ 5 backticks might be hard to count/remember
- ❌ Could conflict if someone uses 5 backticks for other purposes

---

## Alternative Options

### Option 1: 3 Backticks with Custom Language

**Syntax:**
```agent
Your prompt here
```

**Implementation:**
- Use Obsidian's `registerMarkdownCodeBlockProcessor('agent', ...)`
- Already supported in current code!

**Pros:**
- ✅ Standard 3 backticks (familiar)
- ✅ Works with Obsidian's built-in processor
- ✅ Easy to type
- ✅ No counting needed

**Cons:**
- ❌ Could conflict with actual "agent" code highlighting
- ❌ Less visually distinct
- ❌ Might be confused with regular code blocks

**Code change needed:**
```typescript
// Change regex from:
/`````agent\n([\s\S]*?)`````/g
// To:
/```agent\n([\s\S]*?)```/g

// And update registerMarkdownCodeBlockProcessor to use 'agent'
```

---

### Option 2: HTML Comments

**Syntax:**
```markdown
<!--agent
Your prompt here
-->
```

**Pros:**
- ✅ Standard HTML comment syntax
- ✅ Won't render in preview
- ✅ Easy to parse
- ✅ Familiar to developers

**Cons:**
- ❌ Not markdown-native
- ❌ Less visible in edit mode
- ❌ Might be filtered by some markdown processors

**Implementation:**
```typescript
private blockRegex = /<!--agent\n([\s\S]*?)-->/g;
```

---

### Option 3: Custom Markdown Extension (Fenced Divs)

**Syntax:**
```markdown
:::agent
Your prompt here
:::
```

**Pros:**
- ✅ Uses markdown extension syntax
- ✅ Visually distinct
- ✅ Can have attributes: `:::agent {.class}`
- ✅ Familiar to users of markdown extensions

**Cons:**
- ❌ Requires custom parser (not standard)
- ❌ Might conflict with other extensions
- ❌ Less familiar to basic markdown users

**Implementation:**
```typescript
private blockRegex = /:::agent\n([\s\S]*?):::/g;
```

---

### Option 4: Frontmatter + Special Marker

**Syntax:**
```markdown
---
agent-block: true
---

## Agent Action

[AGENT_START]
Your prompt here
[AGENT_END]
```

**Pros:**
- ✅ Very explicit
- ✅ Can have metadata in frontmatter
- ✅ Won't conflict with anything

**Cons:**
- ❌ More verbose
- ❌ Requires frontmatter
- ❌ Less elegant

---

### Option 5: Callout-style Syntax

**Syntax:**
```markdown
> [!agent]
> Your prompt here
```

**Pros:**
- ✅ Uses Obsidian callout syntax
- ✅ Renders nicely in preview
- ✅ Familiar to Obsidian users
- ✅ Can be styled with CSS

**Cons:**
- ❌ Requires ">" prefix on each line
- ❌ Less clean for multi-line prompts
- ❌ Might be confused with actual callouts

**Implementation:**
```typescript
private blockRegex = />\s*\[!agent\]\n((?:>\s*[^\n]*\n?)*)/g;
```

---

### Option 6: YAML Code Block with Metadata

**Syntax:**
```markdown
```yaml:agent
prompt: Your prompt here
context: optional context
```
```

**Pros:**
- ✅ Structured data
- ✅ Can include metadata
- ✅ Standard code block

**Cons:**
- ❌ More verbose
- ❌ Requires YAML parsing
- ❌ Less natural for prompts

---

### Option 7: Custom HTML Tag

**Syntax:**
```markdown
<agent-block>
Your prompt here
</agent-block>
```

**Pros:**
- ✅ Very explicit
- ✅ Can have attributes
- ✅ Won't render in preview (if filtered)

**Cons:**
- ❌ HTML in markdown (not pure markdown)
- ❌ Might be filtered by sanitizers
- ❌ Less markdown-native

---

### Option 8: Inline Command Syntax

**Syntax:**
```markdown
{{agent: Your prompt here}}
```

**Pros:**
- ✅ Very compact
- ✅ Inline with text
- ✅ Familiar to template users

**Cons:**
- ❌ Not a block (harder for multi-line)
- ❌ Less visible
- ❌ Might conflict with other syntax

---

## Recommendation Matrix

| Option | Ease of Use | Obsidian Support | Distinctiveness | Flexibility |
|--------|-------------|-----------------|-----------------|-------------|
| **Current (5 backticks)** | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐ |
| **3 backticks + agent** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐ |
| **HTML comments** | ⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐ |
| **Fenced divs** | ⭐⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| **Callout style** | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐ |
| **YAML block** | ⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ |

## Best Alternatives

### Top Pick: **3 Backticks with "agent"**

**Why:**
- Standard markdown syntax
- Already supported by Obsidian's code block processor
- Easy to type (no counting)
- Familiar to all markdown users

**Implementation:**
```typescript
// Simple change - just reduce backticks from 5 to 3
private blockRegex = /```agent\n([\s\S]*?)```/g;

// And ensure registerMarkdownCodeBlockProcessor uses 'agent'
this.registerMarkdownCodeBlockProcessor('agent', ...);
```

### Second Choice: **Callout Style**

**Why:**
- Native Obsidian feature
- Renders beautifully
- Can be styled
- Familiar to Obsidian users

**Trade-off:** Requires ">" prefix on each line

---

## Implementation Guide

### To Switch to 3 Backticks

1. **Update parser:**
```typescript
// agent-block-parser.ts
private blockRegex = /```agent\n([\s\S]*?)```/g;
```

2. **Update main.ts:**
```typescript
// Already using registerMarkdownCodeBlockProcessor('agent', ...)
// This will work automatically!
```

3. **Update documentation:**
- Change examples from 5 backticks to 3
- Update README

### To Support Multiple Syntaxes

You could support multiple formats:

```typescript
parse(content: string): AgentBlock[] {
    const blocks: AgentBlock[] = [];
    
    // Try 5 backticks first (current)
    const fiveBackticks = /`````agent\n([\s\S]*?)`````/g;
    // Try 3 backticks
    const threeBackticks = /```agent\n([\s\S]*?)```/g;
    // Try callout
    const callout = />\s*\[!agent\]\n((?:>\s*[^\n]*\n?)*)/g;
    
    // Parse all formats and merge
    // ...
}
```

---

## User Preference

**Question for you:** Which syntax feels most natural for your workflow?

1. **3 backticks** - Standard, easy, familiar
2. **5 backticks** - Current, very distinct
3. **Callout** - Native Obsidian, renders nicely
4. **Other** - Something else?

I can implement whichever you prefer, or support multiple formats!

