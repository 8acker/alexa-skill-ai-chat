# Alexa Skill - AI Chat Basic

An Alexa chat skill powered by an OpenAI-compatible API.

## Structure

```
alexa-skill-ai-chat-basic/
├── lambda/                          # Lambda function (TypeScript)
│   ├── src/
│   │   └── index.ts                 # Main skill code
│   ├── package.json
│   └── tsconfig.json
├── skill-package/                   # Alexa skill configuration
│   ├── interactionModels/
│   │   └── custom/
│   │       └── de-DE.json           # German interaction model
│   ├── skill.json                   # Skill manifest (excluded from Git)
│   └── skill.json.example           # Skill manifest template
├── ask-resources.json               # ASK CLI deployment configuration
├── .env.example                     # Environment variables sample
└── README.md
```

## Requirements

- Node.js 24 (matching the Lambda runtime `nodejs24.x`)
- [ASK CLI](https://developer.amazon.com/ja-JP/docs/alexa/smapi/quick-start-alexa-skills-kit-command-line-interface.html) (used for deployment)

## Setup

### 1. Prepare skill.json

`skill-package/skill.json` is excluded from Git because AWS account information is written during deployment.
Create it by copying the template:

```bash
cp skill-package/skill.json.example skill-package/skill.json
```

### 2. Install dependencies

```bash
cd lambda
npm install
```

### 3. Build

```bash
npm run build
```

### 4. Set environment variables

Set the following environment variables for the Lambda function:

| Variable | Description | Example |
|----------|-------------|---------|
| `OPENAI_API_KEY` | API key | `sk-...` |
| `OPENAI_BASE_URL` | API endpoint URL | `https://api.example.com/v1` |
| `MODEL_NAME` | Model name to use | `gpt-oss-120b` |

## Usage

- Launch the skill by saying "Alexa, open AI Chat" (invocation name is "AI Chat")
- After launching, ask a question by saying "I have a question" followed by your query (e.g., "I have a question, what is the height of Mount Fuji?")
  - You can also ask using phrases like "Please tell me", "I want to know", or "Please look up"
- Say "Stop" or "Cancel" to exit
