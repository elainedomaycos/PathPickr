# PathPickr

PathPickr is a React career guidance prototype for Filipino students. It uses six in-app specialist agents powered by Claude.

The app also has a local demo mode. If `VITE_ANTHROPIC_API_KEY` is missing or still set to the placeholder, the full app flow uses built-in mock agent responses so no billing is needed.

## Setup

Create a `.env` file or set these variables in your shell before starting Vite:

```bash
VITE_ANTHROPIC_API_KEY=<your-anthropic-api-key>
VITE_ANTHROPIC_MODEL=claude-sonnet-4-20250514
```

Then run:

```bash
npm install
npm run dev
```

Note: this demo calls Claude directly from the browser, so the API key is exposed to the frontend runtime. For production, put the Claude call behind a server endpoint.
