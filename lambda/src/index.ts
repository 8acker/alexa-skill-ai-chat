import * as Alexa from "ask-sdk-core";
import OpenAI from "openai";

// OpenAI-compatible client (configured via environment variables)
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY ?? "",
  baseURL: process.env.OPENAI_BASE_URL, // Use OpenAI official endpoint if not set
});

const MODEL_NAME = process.env.MODEL_NAME ?? "gpt-6.1-sol";

async function chat(userMessage: string): Promise<string> {
  const response = await openai.chat.completions.create({
    model: MODEL_NAME,
    messages: [
      {
        role: "system",
        content:
          "Du bist ein hilfreicher KI-Assistent. Du unterhältst dich über Alexa mit dem Benutzer. Antworte bitte knapp.",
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
const LaunchRequestHandler: Alexa.RequestHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === "LaunchRequest"
    );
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
const ChatIntentHandler: Alexa.RequestHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === "IntentRequest" &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === "ChatIntent"
    );
  },
  async handle(handlerInput) {
    const userMessage =
      Alexa.getSlotValue(handlerInput.requestEnvelope, "message") ?? "";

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
    } catch (error) {
      console.error("AI API error:", error);
      return handlerInput.responseBuilder
        .speak("Entschuldigung, es ist ein Fehler aufgetreten. Bitte versuche es noch einmal.")
        .reprompt("Hast du noch eine Frage?")
        .getResponse();
    }
  },
};

// Help intent handler
const HelpIntentHandler: Alexa.RequestHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === "IntentRequest" &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === "AMAZON.HelpIntent"
    );
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder
      .speak(HOW_TO_ASK)
      .reprompt(HOW_TO_ASK)
      .getResponse();
  },
};

// Fallback intent handler (unrecognized utterance)
const FallbackIntentHandler: Alexa.RequestHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === "IntentRequest" &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === "AMAZON.FallbackIntent"
    );
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder
      .speak("Das habe ich nicht verstanden. " + HOW_TO_ASK)
      .reprompt(HOW_TO_ASK)
      .getResponse();
  },
};

// Cancel and Stop intent handler
const CancelAndStopIntentHandler: Alexa.RequestHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === "IntentRequest" &&
      (Alexa.getIntentName(handlerInput.requestEnvelope) ===
        "AMAZON.CancelIntent" ||
        Alexa.getIntentName(handlerInput.requestEnvelope) ===
          "AMAZON.StopIntent")
    );
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder
      .speak("Du kannst jederzeit mit mir sprechen. Auf Wiedersehen.")
      .getResponse();
  },
};

// Session ended request handler
const SessionEndedRequestHandler: Alexa.RequestHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) ===
      "SessionEndedRequest"
    );
  },
  handle(handlerInput) {
    console.log(
      "Session ended:",
      JSON.stringify(handlerInput.requestEnvelope, null, 2)
    );
    return handlerInput.responseBuilder.getResponse();
  },
};

// Error handler
const ErrorHandler: Alexa.ErrorHandler = {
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
  .addRequestHandlers(
    LaunchRequestHandler,
    ChatIntentHandler,
    HelpIntentHandler,
    FallbackIntentHandler,
    CancelAndStopIntentHandler,
    SessionEndedRequestHandler
  )
  .addErrorHandlers(ErrorHandler)
  .create();

// Lambda handler export
// Node.js 24 and later Lambda does not support callback format (.lambda()), so return an async function
export const handler = async (
  event: Parameters<typeof skill.invoke>[0],
  context?: unknown
) => skill.invoke(event, context);
