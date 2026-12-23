globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const API_KEY_STORAGE_KEY = 'apiKey';
  const API_PROVIDER_STORAGE_KEY = 'apiProvider';
  const AI_MODEL_STORAGE_KEY = 'aiModel';
  const AI_SCAN_ENABLED_STORAGE_KEY = 'aiScanEnabled';
  const REQUEST_TIMEOUT_MS = 30000;
  const MAX_PROMPT_LENGTH = 8000;
  const MAX_VISITS_BEFORE_TRUST = 5;

  const PROVIDERS = {
    groq: {
      name: 'Groq',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      defaultModel: 'llama-3.3-70b-versatile',
      headers: (key) => ({ 'Authorization': 'Bearer ' + key }),
      body: (key, model, messages) => ({
        model: model,
        messages: messages,
        temperature: 0.2,
        max_tokens: 1000,
      }),
      extractText: (json) => {
        try { return json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content || ''; } catch { return ''; }
      },
    },
    google: {
      name: 'Google',
      // Gemini generateContent authenticates an API key with x-goog-api-key (not Bearer),
      // and the model lives in the path, so build the endpoint per model.
      endpoint: (model) => 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
      defaultModel: 'gemini-1.5-flash',
      headers: (key) => ({ 'x-goog-api-key': key }),
      body: (key, model, messages) => {
        const sys = messages.find((m) => m.role === 'system');
        const userText = messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n');
        return {
          systemInstruction: sys ? { parts: [{ text: sys.content }] } : undefined,
          contents: [{ parts: [{ text: userText }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 1000 },
        };
      },
      extractText: (json) => {
        try { return json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts && json.candidates[0].content.parts[0] && json.candidates[0].content.parts[0].text || ''; } catch { return ''; }
      },
    },
    openai: {
      name: 'OpenAI',
      endpoint: 'https://api.openai.com/v1/chat/completions',
      defaultModel: 'gpt-4o-mini',
      headers: (key) => ({ 'Authorization': 'Bearer ' + key }),
      body: (key, model, messages) => ({
        model: model,
        messages: messages,
        temperature: 0.2,
        max_tokens: 1000,
      }),
      extractText: (json) => {
        try { return json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content || ''; } catch { return ''; }
      },
    },
  };

  const AI_SYSTEM_PROMPT = `You are a website safety analyst. Analyze the website below and determine if it is safe, suspicious, or dangerous for a visitor.

Consider:
- Domain name: does it resemble a well-known brand (typosquat), look random/numeric, or use suspicious words?
- HTTPS: is the connection secure?
- Page content: pressure language, urgent account warnings, fake discounts, countdown timers, suspicious redirects, missing policies/contact info
- Business model: too-good-to-be-true deals, requests for payment/login before delivering value
- Overall trustworthiness

Respond ONLY with a JSON object like:
{"verdict":"safe|suspicious|dangerous","confidence":0-100,"reasons":["short reason 1","short reason 2"],"summary":"one sentence summary"}

Be concise. Do not explain outside the JSON.`;


  const RATING_LABELS = {
    1: 'Safe',
    2: 'Slightly suspicious',
    3: 'Suspicious',
    4: 'Very suspicious',
    5: 'Very suspicious, known dangerous',
  };

  NS.constants = {
    API_KEY_STORAGE_KEY, API_PROVIDER_STORAGE_KEY, AI_MODEL_STORAGE_KEY, AI_SCAN_ENABLED_STORAGE_KEY,
    REQUEST_TIMEOUT_MS, MAX_PROMPT_LENGTH, MAX_VISITS_BEFORE_TRUST,
    PROVIDERS, AI_SYSTEM_PROMPT, RATING_LABELS,
  };
})(globalThis.ScamShield = globalThis.ScamShield || {});
