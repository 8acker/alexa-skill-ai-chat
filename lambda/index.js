"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
const Alexa = __importStar(require("ask-sdk-core"));
const openai_1 = __importDefault(require("openai"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
function isConfiguration(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function customHeaders(value) {
    if (value === undefined)
        return {};
    if (typeof value === "string") {
        const entries = value.split("\n").filter((line) => line.trim() !== "").map((line) => {
            const colon = line.indexOf(":");
            if (colon < 1) {
                throw new Error("OPENAI_CUSTOM_HEADERS must use one Header-Name: value per line.");
            }
            return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
        });
        value = Object.fromEntries(entries);
    }
    if (!isConfiguration(value)) {
        throw new Error("OPENAI_CUSTOM_HEADERS must be a header object or newline-separated header string.");
    }
    const headers = {};
    for (const [name, headerValue] of Object.entries(value)) {
        if (!/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(name) ||
            typeof headerValue !== "string" ||
            headerValue.trim() === "" ||
            !/^[\t\x20-\x7E\x80-\xFF]+$/.test(headerValue)) {
            throw new Error("OPENAI_CUSTOM_HEADERS contains an invalid header name or value.");
        }
        headers[name.toLowerCase()] = headerValue;
    }
    return headers;
}
function getClientConfiguration() {
    // Alexa-hosted skills do not expose Lambda environment variable settings.
    const configPath = (0, node_path_1.join)(__dirname, "config.json");
    const config = (0, node_fs_1.existsSync)(configPath)
        ? JSON.parse((0, node_fs_1.readFileSync)(configPath, "utf8"))
        : {};
    if (!isConfiguration(config)) {
        throw new Error("config.json must contain a JSON object.");
    }
    const settings = config;
    function setting(name) {
        const value = process.env[name] ?? settings[name];
        if (value !== undefined && (typeof value !== "string" || value.trim() === "")) {
            throw new Error(`${name} must be a non-empty string.`);
        }
        return value;
    }
    const apiKey = setting("OPENAI_API_KEY");
    const baseURL = setting("OPENAI_BASE_URL");
    const headers = customHeaders(process.env.OPENAI_CUSTOM_HEADERS ?? settings.OPENAI_CUSTOM_HEADERS);
    const headerCredential = Object.values(headers)[0];
    if (!apiKey && !headerCredential) {
        throw new Error("Set OPENAI_API_KEY or OPENAI_CUSTOM_HEADERS in the Lambda environment or private lambda/config.json.");
    }
    if (!apiKey && !baseURL) {
        throw new Error("Header-only authentication requires OPENAI_BASE_URL for your custom provider.");
    }
    return {
        // The SDK requires a credential even for gateways using only custom headers.
        // Reuse a configured header value internally, but suppress its Bearer header.
        apiKey: apiKey ?? headerCredential,
        defaultHeaders: { ...(!apiKey ? { authorization: null } : {}), ...headers },
        baseURL,
        model: setting("MODEL_NAME") ?? "gpt-6.1-sol",
    };
}
async function chat(userMessage) {
    const { model, ...clientConfiguration } = getClientConfiguration();
    const openai = new openai_1.default(clientConfiguration);
    const response = await openai.chat.completions.create({
        model,
        messages: [
            {
                role: "system",
                content: "Du bist ein hilfreicher KI-Assistent. Du unterhältst dich über Alexa mit dem Benutzer. Antworte bitte knapp.",
            },
            {
                role: "user",
                content: userMessage,
            },
        ],
        max_tokens: 300,
    });
    return response.choices[0]?.message?.content ?? "Entschuldigung, ich konnte keine Antwort erhalten.";
}
const HOW_TO_ASK = "Stelle eine Frage, indem du zuerst „ich habe eine Frage“ sagst und dann deine Frage stellst. Zum Beispiel: „Ich habe eine Frage, wie hoch ist der Mount Fuji?“";
// Launch request handler
const LaunchRequestHandler = {
    canHandle(handlerInput) {
        return (Alexa.getRequestType(handlerInput.requestEnvelope) === "LaunchRequest");
    },
    handle(handlerInput) {
        const speakOutput = "Willkommen beim KI-Chat. " + HOW_TO_ASK;
        return handlerInput.responseBuilder
            .speak(speakOutput)
            .reprompt(HOW_TO_ASK)
            .getResponse();
    },
};
// Chat intent handler
const ChatIntentHandler = {
    canHandle(handlerInput) {
        return (Alexa.getRequestType(handlerInput.requestEnvelope) === "IntentRequest" &&
            Alexa.getIntentName(handlerInput.requestEnvelope) === "ChatIntent");
    },
    async handle(handlerInput) {
        const userMessage = Alexa.getSlotValue(handlerInput.requestEnvelope, "message") ?? "";
        if (!userMessage) {
            return handlerInput.responseBuilder
                .speak("Das habe ich nicht verstanden. Bitte versuche es noch einmal.")
                .reprompt("Hast du noch eine Frage?")
                .getResponse();
        }
        try {
            const aiResponse = await chat(userMessage);
            return handlerInput.responseBuilder
                .speak(aiResponse)
                .reprompt("Hast du noch eine andere Frage?")
                .getResponse();
        }
        catch (error) {
            console.error("AI API error:", error);
            return handlerInput.responseBuilder
                .speak("Entschuldigung, es ist ein Fehler aufgetreten. Bitte versuche es noch einmal.")
                .reprompt("Hast du noch eine Frage?")
                .getResponse();
        }
    },
};
// Help intent handler
const HelpIntentHandler = {
    canHandle(handlerInput) {
        return (Alexa.getRequestType(handlerInput.requestEnvelope) === "IntentRequest" &&
            Alexa.getIntentName(handlerInput.requestEnvelope) === "AMAZON.HelpIntent");
    },
    handle(handlerInput) {
        return handlerInput.responseBuilder
            .speak(HOW_TO_ASK)
            .reprompt(HOW_TO_ASK)
            .getResponse();
    },
};
// Fallback intent handler (unrecognized utterance)
const FallbackIntentHandler = {
    canHandle(handlerInput) {
        return (Alexa.getRequestType(handlerInput.requestEnvelope) === "IntentRequest" &&
            Alexa.getIntentName(handlerInput.requestEnvelope) === "AMAZON.FallbackIntent");
    },
    handle(handlerInput) {
        return handlerInput.responseBuilder
            .speak("Das habe ich nicht verstanden. " + HOW_TO_ASK)
            .reprompt(HOW_TO_ASK)
            .getResponse();
    },
};
// Cancel and Stop intent handler
const CancelAndStopIntentHandler = {
    canHandle(handlerInput) {
        return (Alexa.getRequestType(handlerInput.requestEnvelope) === "IntentRequest" &&
            (Alexa.getIntentName(handlerInput.requestEnvelope) ===
                "AMAZON.CancelIntent" ||
                Alexa.getIntentName(handlerInput.requestEnvelope) ===
                    "AMAZON.StopIntent"));
    },
    handle(handlerInput) {
        return handlerInput.responseBuilder
            .speak("Du kannst jederzeit mit mir sprechen. Auf Wiedersehen.")
            .getResponse();
    },
};
// Session ended request handler
const SessionEndedRequestHandler = {
    canHandle(handlerInput) {
        return (Alexa.getRequestType(handlerInput.requestEnvelope) ===
            "SessionEndedRequest");
    },
    handle(handlerInput) {
        console.log("Session ended:", JSON.stringify(handlerInput.requestEnvelope, null, 2));
        return handlerInput.responseBuilder.getResponse();
    },
};
// Error handler
const ErrorHandler = {
    canHandle() {
        return true;
    },
    handle(handlerInput, error) {
        console.error("Error handled:", error.message);
        return handlerInput.responseBuilder
            .speak("Entschuldigung, es ist ein Fehler aufgetreten.")
            .reprompt("Bitte versuche es noch einmal.")
            .getResponse();
    },
};
const skill = Alexa.SkillBuilders.custom()
    .addRequestHandlers(LaunchRequestHandler, ChatIntentHandler, HelpIntentHandler, FallbackIntentHandler, CancelAndStopIntentHandler, SessionEndedRequestHandler)
    .addErrorHandlers(ErrorHandler)
    .create();
// Lambda handler export
// Node.js 24 and later Lambda does not support callback format (.lambda()), so return an async function
const handler = async (event, context) => skill.invoke(event, context);
exports.handler = handler;
