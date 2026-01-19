# REPO-GEN AI

AI-powered code generation platform that understands your React project structure and generates ready-to-run code.

## Features

- 🔍 **Smart Indexing**: Automatically scans and understands your project structure, components, hooks, and utilities
- 🤖 **AI Code Generation**: Generate new pages, components, and features using natural language
- 📁 **File Management**: AI writes files directly to the correct directories
- 👁️ **Live Preview**: See your changes instantly with hot reload
- 🔄 **Self-Healing**: Automatic error detection and correction

## Tech Stack

- **Frontend**: Next.js 14, React, Tailwind CSS, Shadcn/UI
- **Backend**: Node.js, Express, Socket.io
- **AI**: Google Gemini
- **Sandbox**: Docker containers

## Project Structure

```
repo-gen-ai/
├── apps/
│   ├── web/          # Next.js frontend
│   └── api/          # Node.js backend
├── packages/
│   ├── types/        # Shared TypeScript types
│   └── shared/       # Shared utilities
└── docker/
    └── sandbox/      # Docker configuration for sandboxes
```

## Getting Started

### Prerequisites

- Node.js 20+
- Docker (optional, for sandboxes)
- Gemini API key

### Installation

1. Clone the repository:
```bash
git clone https://github.com/your-username/repo-gen-ai.git
cd repo-gen-ai
```

2. Install dependencies:
```bash
npm install
```

3. Copy environment variables:
```bash
cp .env.example .env
```

4. Add your API keys to `.env`

### Development

Run all apps in development mode:
```bash
npm run dev
```

Or run individually:
```bash
# Backend only
npm run dev -w @repo-gen/api

# Frontend only
npm run dev -w @repo-gen/web
```

### Build

```bash
npm run build
```

## How It Works

1. **Session Creation**: When you start a session, the system clones the base repository and indexes its structure
2. **Knowledge Base**: The indexer scans components, hooks, utilities, and configuration files
3. **AI Processing**: Your prompts are analyzed, and the AI creates an execution plan
4. **Code Generation**: The AI generates code using your project's conventions and components
5. **Live Preview**: Changes are reflected instantly in the preview panel

## API Endpoints

### Sessions
- `POST /api/sessions` - Create new session
- `GET /api/sessions/:id` - Get session details
- `DELETE /api/sessions/:id` - Delete session

### Files
- `GET /api/files/:sessionId/tree` - Get file tree
- `GET /api/files/:sessionId/read?path=...` - Read file
- `POST /api/files/:sessionId/write` - Write file

### AI
- `POST /api/ai/prompt` - Process prompt and generate code
- `POST /api/ai/plan` - Generate plan without executing
- `POST /api/ai/execute` - Execute a plan

## License

MIT
