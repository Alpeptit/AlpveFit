const a = { post: async (url, body, opts) => (globalThis.__ASSISTANT_MOCK && String(url).startsWith("https://assistant.mock.test/") ? globalThis.__ASSISTANT_MOCK(url, body, opts) : /recaptcha/.test(url) ? { data: { success: true, score: 0.9 } } : { data: {} }), get: async () => ({ data: {} }), create() { return a; } };
export default a;
