const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const lambdaDirectory = path.join(__dirname, "..");

function request(type, intent) {
  return {
    version: "1.0",
    session: {
      new: true,
      sessionId: "test-session",
      application: { applicationId: "test-application" },
      user: { userId: "test-user" },
    },
    request: {
      type,
      requestId: "test-request",
      timestamp: new Date().toISOString(),
      locale: "de-DE",
      ...(intent ? { intent } : {}),
    },
  };
}

function chatRequest() {
  return request("IntentRequest", {
    name: "ChatIntent",
    slots: { message: { name: "message", value: "Was ist ein Regenbogen?" } },
  });
}

function configure(t, config) {
  for (const name of ["OPENAI_API_KEY", "OPENAI_BASE_URL", "OPENAI_CUSTOM_HEADERS", "MODEL_NAME"]) {
    const original = process.env[name];
    delete process.env[name];
    t.after(() => {
      if (original === undefined) delete process.env[name];
      else process.env[name] = original;
    });
  }
  t.mock.method(fs, "existsSync", (filename) => {
    assert.equal(filename, path.join(lambdaDirectory, "config.json"));
    return config !== undefined;
  });
  t.mock.method(fs, "readFileSync", () => JSON.stringify(config));
}

test("the Git import package has a runnable handler and matching German metadata", () => {
  const pkg = require("../package.json");
  const manifest = require("../../skill-package/skill.json").manifest;
  const model = require("../../skill-package/interactionModels/custom/de-DE.json");
  assert.equal(pkg.main, "index.js");
  assert.equal(typeof require("..").handler, "function");
  assert.equal(manifest.manifestVersion, "1.0");
  assert.ok(manifest.apis.custom);
  assert.ok(manifest.publishingInformation.locales["de-DE"]);
  assert.ok(model.interactionModel.languageModel.intents.some((intent) => intent.name === "ChatIntent"));
  assert.equal(manifest.apis.custom.endpoint, undefined);
});

test("launch and help work before API credentials are configured", async (t) => {
  configure(t);
  const { handler } = require("..");
  const launch = await handler(request("LaunchRequest"));
  assert.match(launch.response.outputSpeech.ssml, /Willkommen beim KI-Chat/);
  const help = await handler(request("IntentRequest", { name: "AMAZON.HelpIntent" }));
  assert.match(help.response.outputSpeech.ssml, /ich habe eine Frage/);
  assert.equal(fs.existsSync.mock.callCount(), 0);
});

test("chat uses private hosted configuration with environment overrides", async (t) => {
  configure(t, {
    OPENAI_API_KEY: "test-private-key",
    OPENAI_BASE_URL: "https://example.invalid/v1",
    MODEL_NAME: "private-model",
  });
  process.env.MODEL_NAME = "environment-model";
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(String(url), "https://example.invalid/v1/chat/completions");
    assert.equal(new Headers(options.headers).get("authorization"), "Bearer test-private-key");
    const body = JSON.parse(options.body);
    assert.equal(body.model, "environment-model");
    assert.equal(body.messages[1].content, "Was ist ein Regenbogen?");
    return new Response(JSON.stringify({
      choices: [{ message: { role: "assistant", content: "Ein Regenbogen besteht aus Farben." } }],
    }), { headers: { "content-type": "application/json" } });
  });
  const result = await require("..").handler(chatRequest());
  assert.match(result.response.outputSpeech.ssml, /Ein Regenbogen besteht aus Farben/);
  assert.equal(globalThis.fetch.mock.callCount(), 1);
});

test("chat still supports environment-only configuration", async (t) => {
  configure(t);
  process.env.OPENAI_API_KEY = "test-environment-key";
  process.env.OPENAI_BASE_URL = "https://example.invalid/v1";
  process.env.MODEL_NAME = "environment-model";
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    assert.equal(new Headers(options.headers).get("authorization"), "Bearer test-environment-key");
    return new Response(JSON.stringify({
      choices: [{ message: { role: "assistant", content: "Antwort aus der API." } }],
    }), { headers: { "content-type": "application/json" } });
  });
  const result = await require("..").handler(chatRequest());
  assert.match(result.response.outputSpeech.ssml, /Antwort aus der API/);
});

for (const environmentHeaders of [false, true]) {
  test(`chat sends subscription headers without Bearer authentication (${environmentHeaders ? "environment" : "file"})`, async (t) => {
    configure(t, {
      OPENAI_BASE_URL: "https://example.invalid/v1",
      OPENAI_CUSTOM_HEADERS: {
        "Ocp-Apim-Subscription-Key": "private-file-subscription",
        "X-Request-Source": "alexa",
      },
    });
    if (environmentHeaders) {
      process.env.OPENAI_CUSTOM_HEADERS =
        "Ocp-Apim-Subscription-Key: private-environment-subscription\nX-Request-Source: alexa:skill";
    }
    t.mock.method(globalThis, "fetch", async (_url, options) => {
      const headers = new Headers(options.headers);
      assert.equal(headers.get("ocp-apim-subscription-key"),
        environmentHeaders ? "private-environment-subscription" : "private-file-subscription");
      assert.equal(headers.get("x-request-source"), environmentHeaders ? "alexa:skill" : "alexa");
      assert.equal(headers.get("authorization"), null);
      return new Response(JSON.stringify({
        choices: [{ message: { role: "assistant", content: "Antwort vom Gateway." } }],
      }), { headers: { "content-type": "application/json" } });
    });
    const result = await require("..").handler(chatRequest());
    assert.match(result.response.outputSpeech.ssml, /Antwort vom Gateway/);
    assert.equal(globalThis.fetch.mock.callCount(), 1);
  });
}

for (const authorization of [undefined, "Custom private-token"]) {
  test(`chat supports subscription headers with ${authorization ? "custom" : "Bearer"} authorization`, async (t) => {
    configure(t, {
      OPENAI_API_KEY: "test-bearer-key",
      OPENAI_BASE_URL: "https://example.invalid/v1",
      OPENAI_CUSTOM_HEADERS: {
        "Ocp-Apim-Subscription-Key": "test-subscription",
        ...(authorization ? { AUTHORIZATION: authorization } : {}),
      },
    });
    t.mock.method(globalThis, "fetch", async (_url, options) => {
      const headers = new Headers(options.headers);
      assert.equal(headers.get("ocp-apim-subscription-key"), "test-subscription");
      assert.equal(headers.get("authorization"), authorization ?? "Bearer test-bearer-key");
      return new Response(JSON.stringify({
        choices: [{ message: { role: "assistant", content: "Antwort vom Gateway." } }],
      }), { headers: { "content-type": "application/json" } });
    });
    const result = await require("..").handler(chatRequest());
    assert.match(result.response.outputSpeech.ssml, /Antwort vom Gateway/);
    assert.equal(globalThis.fetch.mock.callCount(), 1);
  });
}

for (const [label, config, expectedError] of [
  ["missing credentials", undefined, /Set OPENAI_API_KEY/],
  ["invalid configuration shape", [], /must contain a JSON object/],
  ["invalid setting type", { OPENAI_API_KEY: 42 }, /must be a non-empty string/],
  ["empty credentials", { OPENAI_API_KEY: " " }, /must be a non-empty string/],
  ["empty custom headers", { OPENAI_CUSTOM_HEADERS: {} }, /Set OPENAI_API_KEY or OPENAI_CUSTOM_HEADERS/],
  ["invalid custom header shape", { OPENAI_CUSTOM_HEADERS: [] }, /must be a header object/],
  ["invalid custom header string", { OPENAI_CUSTOM_HEADERS: "private-secret-without-colon" }, /must use one Header-Name/],
  ["invalid custom header value", { OPENAI_CUSTOM_HEADERS: { "Ocp-Apim-Subscription-Key": 42 } }, /invalid header name or value/],
  ["custom header injection", { OPENAI_CUSTOM_HEADERS: { "Ocp-Apim-Subscription-Key": "secret\r\nInjected: value" } }, /invalid header name or value/],
  ["invalid custom header name", { OPENAI_CUSTOM_HEADERS: { "bad header": "secret" } }, /invalid header name or value/],
  ["header authentication without endpoint", { OPENAI_CUSTOM_HEADERS: { "Ocp-Apim-Subscription-Key": "secret" } }, /requires OPENAI_BASE_URL/],
]) {
  test(`chat reports ${label} without calling the API`, async (t) => {
    configure(t, config);
    t.mock.method(console, "error", () => {});
    t.mock.method(globalThis, "fetch", () => {
      assert.fail("Invalid configuration must not call the API");
    });
    const result = await require("..").handler(chatRequest());
    assert.match(result.response.outputSpeech.ssml, /ein Fehler aufgetreten/);
    assert.match(console.error.mock.calls[0].arguments[1].message, expectedError);
    assert.equal(globalThis.fetch.mock.callCount(), 0);
  });
}
