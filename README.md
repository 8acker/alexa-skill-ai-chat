# Alexa Skill - AI Chat Basic

A German Alexa chat skill powered by an OpenAI-compatible API.

## Structure

```
alexa-skill-ai-chat/
├── lambda/
│   ├── index.js                     # Compiled handler, tracked for Git imports
│   ├── src/index.ts                 # TypeScript source
│   ├── package.json
│   ├── config.json.example          # Private API configuration template
│   └── tsconfig.json
├── skill-package/
│   ├── interactionModels/
│   │   └── custom/
│   │       └── de-DE.json           # German interaction model
│   └── skill.json                   # Portable manifest, no AWS account details
├── ask-resources.json               # Optional self-managed Lambda deployment
└── README.md
```

## Import into Alexa

This repository uses Alexa's [supported Node.js skill package format](https://developer.amazon.com/en-US/docs/alexa/hosted-skills/alexa-hosted-skills-git-import.html).

1. Push these files to the public Git repository you will import. Alexa cannot see uncommitted local changes.
2. In the Alexa developer console, create a **Custom** skill with **German (DE)** as the default language and **Alexa-hosted (Node.js)** as the hosting method.
3. Choose **Import skill** and enter `https://github.com/8acker/alexa-skill-ai-chat.git` (or your public fork's `.git` URL).
4. After import, configure the API credentials below, then use **Save** and **Deploy** in the Code tab. Build the interaction model in the Build tab and enable development testing in the Test tab.

The repository only includes `de-DE`; selecting English or another default language will not work. The importer requires a JavaScript handler named `index.js` and a skill manifest. It does not compile `src/index.ts`, so the generated `lambda/index.js` must remain in Git.

Icons and in-skill product files are not required for this development import. Add store artwork, privacy/compliance information, and any required privacy policy before submitting the skill for certification.

## Development

Use Node.js 24 for local development and the self-managed Lambda runtime in `ask-resources.json`. The hosted Node.js runtime is managed by Alexa.

```bash
cd lambda
npm ci
npm run build
npm test
```

After changing TypeScript, rebuild and include the updated `lambda/index.js` in the same commit. Alexa imports the compiled file, not your local build tools.

For deployment to your own AWS account, use the [ASK CLI](https://developer.amazon.com/en-US/docs/alexa/smapi/quick-start-alexa-skills-kit-command-line-interface.html) and `ask-resources.json`. Its handler is `index.handler`. Deployment may add an account-specific Lambda endpoint to `skill-package/skill.json`; do not commit that deployment-specific change back into the public import template.

## API configuration

For **Alexa-hosted** skills, create a private `config.json` beside `index.js` in the Code tab, using `lambda/config.json.example` as the template. Set your real API key and a model available from your provider. Change `OPENAI_BASE_URL` to your custom OpenAI-compatible API's base URL:

```json
{
  "OPENAI_API_KEY": "your-private-api-key",
  "OPENAI_BASE_URL": "https://your-provider.example/v1",
  "MODEL_NAME": "your-provider-model"
}
```

Use the provider's API base URL, including any required path such as `/v1`, not the full `/chat/completions` endpoint. The SDK appends `/chat/completions`. Save and deploy the hosted code after changing configuration.

### Custom headers and subscription-key authentication

For a gateway that authenticates with an Azure API Management subscription key, omit `OPENAI_API_KEY` and configure the header instead:

```json
{
  "OPENAI_BASE_URL": "https://your-gateway.example/v1",
  "MODEL_NAME": "your-provider-model",
  "OPENAI_CUSTOM_HEADERS": {
    "Ocp-Apim-Subscription-Key": "your-private-subscription-key"
  }
}
```

Header-only authentication requires a custom base URL and sends no automatic `Authorization: Bearer` header. If your gateway requires both a Bearer API key and a subscription key, configure both `OPENAI_API_KEY` and `OPENAI_CUSTOM_HEADERS`. Custom headers override SDK defaults, including `Authorization`, case-insensitively.

In private `config.json`, `OPENAI_CUSTOM_HEADERS` accepts an object as above or a string. As an environment variable, use the SDK's newline-separated `Header-Name: value` format, for example `Ocp-Apim-Subscription-Key: your-private-subscription-key`. Separate multiple headers with actual newline characters. The environment variable replaces the configured header object.

Do not put real credentials in this public repository. `lambda/config.json` is ignored by Git; the example contains placeholders only. The private hosted file is stored with your hosted skill code, so restrict access to that skill and do not copy it to a public repository.

For a **self-managed AWS Lambda**, set environment variables instead. Environment variables take precedence over the private configuration file.

| Variable | Description |
|----------|-------------|
| `OPENAI_API_KEY` | Bearer API key; optional when using custom-header authentication |
| `OPENAI_BASE_URL` | Optional API base URL; defaults to OpenAI's endpoint |
| `OPENAI_CUSTOM_HEADERS` | Custom request headers; may contain private credentials |
| `MODEL_NAME` | Model supported by your provider; defaults to `gpt-6.1-sol` |

The skill can launch and provide help before credentials are configured; chat requests require valid credentials and a model. Questions are sent to the configured API provider.

## Usage

- Say "Alexa, öffne k. i. chat".
- Ask "ich habe eine frage wie hoch ist der Mount Fuji".
- Other question prefixes are "sag mir", "ich möchte wissen", and "suche nach".
- Say "Stopp" or "Abbrechen" to exit.
