# Connecting Antigravity, Claude, Gemini & ChatGPT to MiroM01

MiroM01 ships with a **local, token-efficient MCP Server** (`mcp/miro-mcp.mjs`) that reads and writes boards via **MiroM01-DSL** (~80–90% fewer tokens than raw JSON) and computes clean layouts locally with `elkjs`.

## 1. Start the Local Backend

Make sure the MiroM01 backend is running on `http://127.0.0.1:3101`:

```bash
npm run backend
```

## 2. Connect Your AI Tool via MCP (stdio)

### Antigravity / Claude Desktop / Claude Code / Gemini CLI

Add to your MCP config (`~/.gemini/antigravity/mcp_config.json`, `claude_desktop_config.json`, or `~/.gemini/settings.json`):

```json
{
  "mcpServers": {
    "mirom01": {
      "command": "node",
      "args": ["--no-warnings", "/media/Drive-E/Miro/mcp/miro-mcp.mjs"],
      "env": {
        "MIRO_BACKEND_URL": "http://127.0.0.1:3101"
      }
    }
  }
}
```

Or via Claude Code CLI:

```bash
claude mcp add mirom01 -- node --no-warnings /media/Drive-E/Miro/mcp/miro-mcp.mjs
```

### Optional Streamable HTTP Transport

```bash
npm run mcp:http
# Exposes POST http://127.0.0.1:3102/mcp
```

## 3. Using ChatGPT / Claude / Gemini Web (No MCP Needed)

Open any board in MiroM01 and click the **AI Bridge** button in the top-left bar:
1. Click **Copy Board as Compact DSL** (or **Copy Selection**).
2. Paste into ChatGPT, Claude, or Gemini web and ask it to add/refactor nodes using MiroM01-DSL.
3. Paste the returned DSL into **Apply AI Patch** — MiroM01 auto-layouts new elements and applies updates in one undoable step.
