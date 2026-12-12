import { describe, it, expect, vi } from "vitest";

vi.setConfig({ testTimeout: 30000 });

describe("ChatGPT sharing classification", () => {
  it("classifies every upstream non-retryable sharing code", async () => {
    const { CHATGPT_NON_RETRYABLE_CODES, containsNonRetryableSharingCode } = await import("../../open-sse/shared/chatgptSharing.js");
    expect(CHATGPT_NON_RETRYABLE_CODES).toHaveLength(8);
    for (const code of CHATGPT_NON_RETRYABLE_CODES) {
      expect(containsNonRetryableSharingCode(JSON.stringify({ error: { code } }))).toBe(true);
    }
    expect(containsNonRetryableSharingCode("rate limit exceeded")).toBe(false);
    expect(containsNonRetryableSharingCode("")).toBe(false);
    expect(containsNonRetryableSharingCode(null)).toBe(false);
  });
});

describe("parseChatGPTModels", () => {
  it("filters hidden and unsupported models and expands tier variants", async () => {
    const { parseChatGPTModels } = await import("../../open-sse/shared/chatgptModels.js");
    const models = parseChatGPTModels({
      models: [
        { slug: "gpt-6.2-sol", display_name: "GPT 6.2 Sol", visibility: "list", supported_in_api: true, context_window: 1050000, service_tiers: [{ id: "priority" }, { id: "ultrafast" }, { id: "flex" }] },
        { slug: "gpt-6.2-astra", display_name: "GPT 6.2 Astra", visibility: "list", supported_in_api: true, service_tiers: [] },
        { slug: "gpt-hidden", visibility: "hidden", supported_in_api: true },
        { slug: "gpt-unsupported", visibility: "list", supported_in_api: false },
        { display_name: "No slug", visibility: "list", supported_in_api: true },
      ],
    });
    expect(models.map((m) => m.id)).toEqual(["gpt-6.2-sol", "gpt-6.2-sol-ultrafast", "gpt-6.2-sol-fast", "gpt-6.2-astra"]);
    const fast = models.find((m) => m.id === "gpt-6.2-sol-fast");
    expect(fast).toMatchObject({ upstreamModelId: "gpt-6.2-sol", serviceTier: "priority", service_tier: "priority" });
    const ultrafast = models.find((m) => m.id === "gpt-6.2-sol-ultrafast");
    expect(ultrafast).toMatchObject({ upstreamModelId: "gpt-6.2-sol", serviceTier: "ultrafast" });
    expect(models[0]).toMatchObject({ id: "gpt-6.2-sol", name: "GPT 6.2 Sol", contextLength: 1050000 });
  });

  it("does not expand variants unless the tier is offered", async () => {
    const { parseChatGPTModels } = await import("../../open-sse/shared/chatgptModels.js");
    const models = parseChatGPTModels({ models: [{ slug: "gpt-6-luna", visibility: "list", supported_in_api: true, service_tiers: [{ id: "flex" }] }] });
    expect(models.map((m) => m.id)).toEqual(["gpt-6-luna"]);
  });

  it("fallback catalog excludes gpt-5.5 and includes fast variants", async () => {
    const { CHATGPT_FALLBACK_MODELS, CHATGPT_FALLBACK_MODEL_IDS } = await import("../../open-sse/shared/chatgptModels.js");
    const ids = CHATGPT_FALLBACK_MODELS.map((m) => m.id);
    expect(ids).toEqual(CHATGPT_FALLBACK_MODEL_IDS);
    expect(ids).not.toContain("gpt-5.5");
    expect(ids).not.toContain("gpt-5.5-fast");
    expect(ids).toContain("gpt-6.2-sol-fast");
    expect(ids).toContain("gpt-5.6-terra");
  });

  it("resolves the chatgpt resource and fetches models with bearer auth", async () => {
    const { fetchChatGPTModels, getChatGPTResource } = await import("../../open-sse/shared/chatgptModels.js");
    expect(getChatGPTResource()).toBe("https://api.openai.com/v1");
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ models: [{ slug: "gpt-6.2-sol", display_name: "GPT 6.2 Sol", visibility: "list", supported_in_api: true, service_tiers: [{ id: "priority" }] }] }),
    }));
    const models = await fetchChatGPTModels("sharing-token", { fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const call = fetchImpl.mock.calls[0];
    expect(call[0]).toBe("https://api.openai.com/v1/models");
    expect(call[1].headers.Authorization).toBe("Bearer sharing-token");
    expect(models.map((m) => m.id)).toEqual(["gpt-6.2-sol", "gpt-6.2-sol-fast"]);
  });
});

describe("chatgpt registry entry", () => {
  it("carries the token-sharing oauth contract and llm-only transport", async () => {
    const registry = (await import("../../open-sse/providers/registry/chatgpt.js")).default;
    const chatgptWeb = (await import("../../open-sse/providers/registry/chatgpt-web.js")).default;
    const { CHATGPT_FALLBACK_MODEL_IDS } = await import("../../open-sse/shared/chatgptModels.js");
    expect(registry.id).toBe("chatgpt");
    expect(registry.alias).toBe("cgpt");
    expect(registry.uiAlias).toBe("cgpt");
    expect(registry.uiAlias).not.toBe(chatgptWeb.uiAlias);
    expect(registry.display.textIcon).not.toBe(chatgptWeb.display.textIcon);
    expect(registry.display.name).toBe("ChatGPT");
    expect(registry.category).toBe("oauth");
    expect(registry.transport).toMatchObject({
      baseUrl: "https://api.openai.com/v1/responses",
      format: "openai-responses",
      forceStream: true,
    });
    expect(registry.transport.headers).toEqual({});
    expect(registry.serviceKinds).toEqual(["llm"]);
    expect(registry.imageConfig).toBeUndefined();
    expect(registry.sttConfig).toBeUndefined();
    expect(registry.transport.usage).toBeUndefined();
    expect(registry.models.map((m) => m.id)).toEqual(CHATGPT_FALLBACK_MODEL_IDS);
    expect(registry.oauth).toEqual({
      authorityFlow: "chatgpt_token_sharing",
      authorizeUrl: "https://auth.openai.com/api/accounts/authorize",
      tokenUrl: "https://auth.openai.com/api/accounts/oauth/token",
      revokeUrl: "https://auth.openai.com/api/accounts/oauth/revoke",
      clientId: "dynamic_agent_client",
      scope: "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct",
      resource: "https://api.openai.com/v1",
      tokenSharingScope: "chatgpt.tokens.use.direct",
      agentNameHint: "9Router",
      codeChallengeMethod: "S256",
      callbackPath: "/auth/callback",
      refreshLeadMs: 600000,
    });
  });
});

describe("ChatGPTExecutor shape", () => {
  const credentials = () => ({
    accessToken: "sharing-token",
    connectionId: "conn-1",
    providerSessionId: "session-abc",
    providerSpecificData: { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing", workspaceId: "ws-1" },
  });

  it("builds session headers from the request session and strips legacy identity headers", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const executor = new ChatGPTExecutor();
    expect(executor.provider).toBe("chatgpt");
    expect(executor.buildUrl("gpt-6.2-sol", true)).toBe("https://api.openai.com/v1/responses");
    const headers = executor.buildHeaders(credentials(), true, null, "gpt-6.2-sol", { input: [] });
    expect(headers.Authorization).toBe("Bearer sharing-token");
    expect(headers["session-id"]).toBe("session-abc");
    expect(headers["thread-id"]).toBe("session-abc");
    expect(headers["x-client-request-id"]).toBe("session-abc");
    expect(headers["session_id"]).toBeUndefined();
    expect(headers["originator"]).toBeUndefined();
    expect(headers["Originator"]).toBeUndefined();
    expect(headers["User-Agent"]).toBeUndefined();
    expect(headers["user-agent"]).toBeUndefined();
    expect(headers["version"]).toBeUndefined();
    expect(headers["Version"]).toBeUndefined();
    expect(headers["ChatGPT-Account-ID"]).toBeUndefined();
    expect(headers["ChatGPT-Account-Id"]).toBeUndefined();
    expect(headers["chatgpt-account-id"]).toBeUndefined();
    expect(headers["x-openai-internal-codex-responses-lite"]).toBeUndefined();
    expect(headers["x-codex-window-id"]).toBeUndefined();
    expect(headers["x-codex-exclude"]).toBeUndefined();
  });

  it("transforms body with store false, merged include, and prompt cache key from session", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const executor = new ChatGPTExecutor();
    const body = executor.transformRequest("gpt-6.2-sol", {
      model: "gpt-6.2-sol",
      input: [{ type: "message", role: "system", content: [{ type: "input_text", text: "hi" }] }],
      include: ["other"],
    }, true, credentials());
    expect(body.store).toBe(false);
    expect(body.model).toBe("gpt-6.2-sol");
    expect(body.prompt_cache_key).toBe("session-abc");
    expect(body.include).toEqual(expect.arrayContaining(["other", "reasoning.encrypted_content"]));
    expect(body.instructions).toBeUndefined();
    expect(body.input[0].role).toBe("developer");
  });

  it("strips fast and ultrafast suffixes to the base model with service_tier", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const executor = new ChatGPTExecutor();
    const fastBody = executor.transformRequest("gpt-6.2-sol-fast", { model: "gpt-6.2-sol-fast", input: [{ type: "message", role: "user", content: [{ type: "input_text", text: "hi" }] }] }, true, credentials());
    expect(fastBody.model).toBe("gpt-6.2-sol");
    expect(fastBody.service_tier).toBe("priority");
    const ultraBody = executor.transformRequest("gpt-6.2-sol-ultrafast", { model: "gpt-6.2-sol-ultrafast", input: [{ type: "message", role: "user", content: [{ type: "input_text", text: "hi" }] }] }, true, credentials());
    expect(ultraBody.model).toBe("gpt-6.2-sol");
    expect(ultraBody.service_tier).toBe("ultrafast");
  });

  it("rejects compact requests with a clear unsupported error", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const executor = new ChatGPTExecutor();
    expect(() => executor.transformRequest("gpt-6.2-sol", { model: "gpt-6.2-sol", _compact: true, input: [] }, true, credentials())).toThrow(/Compact requests are not supported/i);
  });

  it("threads providerSessionId onto credentials in execute", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const executor = new ChatGPTExecutor();
    const creds = credentials();
    delete creds.providerSessionId;
    executor.prefetchImages = async () => { throw new Error("sentinel-prefetch"); };
    await expect(executor.execute({ model: "gpt-6.2-sol", body: { input: [] }, stream: true, credentials: creds, providerSessionId: "threaded-session" })).rejects.toThrow(/sentinel-prefetch/i);
    expect(creds.providerSessionId).toBe("threaded-session");
  });
});

describe("ChatGPTExecutor guard", () => {
  it("throws re-authentication for legacy-shaped credentials", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const executor = new ChatGPTExecutor();
    const legacy = { accessToken: "at", connectionId: "conn-1", providerSpecificData: { authMethod: "codex-legacy", workspaceId: "ws-1" } };
    await expect(executor.execute({ model: "gpt-6.2-sol", body: { input: [] }, stream: true, credentials: legacy })).rejects.toThrow(/re-authentication/i);
  });

  it("throws re-authentication when reauthRequired is set on credentials or providerSpecificData", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const executor = new ChatGPTExecutor();
    const base = () => ({ accessToken: "at", connectionId: "conn-1", providerSpecificData: { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing" } });
    await expect(executor.execute({ model: "gpt-6.2-sol", body: { input: [] }, stream: true, credentials: { ...base(), reauthRequired: true } })).rejects.toThrow(/re-authentication/i);
    const psdReauth = base();
    psdReauth.providerSpecificData = { ...psdReauth.providerSpecificData, reauthRequired: true };
    await expect(executor.execute({ model: "gpt-6.2-sol", body: { input: [] }, stream: true, credentials: psdReauth })).rejects.toThrow(/re-authentication/i);
  });
});

describe("ChatGPTExecutor sharing-code handling", () => {
  const mockResponse = (body, opts) => {
    const { ok = false, status = 403, contentType = "application/json" } = opts || {};
    return {
      ok,
      status,
      headers: { get: (name) => (String(name).toLowerCase() === "content-type" ? contentType : null) },
      clone: () => ({ text: async () => body }),
    };
  };

  it("vetoes upstream retry when the cloned body carries a sharing code", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const executor = new ChatGPTExecutor();
    const sharing = mockResponse(JSON.stringify({ error: { code: "subscription_sharing_user_not_eligible" } }));
    await expect(executor.beforeUpstreamRetry(sharing, {})).resolves.toBe(false);
    const other = mockResponse(JSON.stringify({ error: { code: "rate_limit_exceeded" } }), { status: 429 });
    await expect(executor.beforeUpstreamRetry(other, {})).resolves.toBe(true);
  });

  it("allows retry for streaming responses without consuming the body", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const executor = new ChatGPTExecutor();
    const streaming = mockResponse("event: response.created\ndata: {}\n\n", { ok: true, status: 200, contentType: "text/event-stream" });
    streaming.clone = () => { throw new Error("stream body must not be cloned"); };
    await expect(executor.beforeUpstreamRetry(streaming, {})).resolves.toBe(true);
  });

  it("treats a bootstrap frame carrying a sharing code as terminal, not overload", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const executor = new ChatGPTExecutor();
    const frame = 'event: response.failed\ndata: {"type":"response.failed","response":{"error":{"code":"server_is_overloaded","message":"subscription_sharing_user_not_eligible"}}}\n\n';
    const response = new Response(frame, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    const peek = await executor._peekSseTransientError(response, false);
    expect(peek.matched).toBeNull();
    expect(peek.sharingLimit).toBe(false);
    expect(peek.sharingLimitCode).toBeNull();
    const text = await new Response(peek.replacementBody).text();
    expect(text).toContain("subscription_sharing_user_not_eligible");
  });

  it("still classifies a plain overload bootstrap frame as overload", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const executor = new ChatGPTExecutor();
    const frame = 'event: error\ndata: {"type":"error","error":{"code":"server_is_overloaded","message":"server_is_overloaded"}}\n\n';
    const response = new Response(frame, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    const peek = await executor._peekSseTransientError(response, false);
    expect(peek.matched).toBe("server_is_overloaded");
    expect(peek.sharingLimit).toBe(false);
  });

  const createdFrame = 'event: response.created\ndata: {"type":"response.created","response":{"id":"resp_1"}}\n\n';
  const sharingLimitFrame = (code) => `event: error\ndata: ${JSON.stringify({ type: "error", error: { type: "rate_limit_error", code, message: "Subscription sharing usage limit exceeded" } })}\n\n`;
  const sharingCreds = (overrides = {}) => ({
    accessToken: "sharing-token",
    connectionId: "conn-1",
    providerSessionId: "session-abc",
    providerSpecificData: { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing" },
    ...overrides,
  });
  const sseOk = (body) => new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } });

  it("classifies a bootstrap sharing usage-limit frame as sharingLimit, not terminal", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const executor = new ChatGPTExecutor();
    const response = sseOk(createdFrame + sharingLimitFrame("subscription_sharing_usage_limit_exceeded"));
    const peek = await executor._peekSseTransientError(response, false);
    expect(peek.sharingLimit).toBe(true);
    expect(peek.sharingLimitCode).toBe("subscription_sharing_usage_limit_exceeded");
    expect(peek.matched).toBeNull();
    expect(peek.message).toContain("Subscription sharing usage limit exceeded");
    expect(peek.replacementBody).toBeNull();
  });

  it("classifies the workplace sharing-limit bootstrap frame as sharingLimit", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const executor = new ChatGPTExecutor();
    const response = sseOk(createdFrame + sharingLimitFrame("subscription_sharing_workplace_individual_usage_limit_exceeded"));
    const peek = await executor._peekSseTransientError(response, false);
    expect(peek.sharingLimit).toBe(true);
    expect(peek.sharingLimitCode).toBe("subscription_sharing_workplace_individual_usage_limit_exceeded");
    expect(peek.matched).toBeNull();
    expect(peek.replacementBody).toBeNull();
  });

  it("passes a completed non-SSE JSON body mentioning a sharing-limit code through unchanged", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const { BaseExecutor } = await import("../../open-sse/executors/base.js");
    const body = JSON.stringify({ id: "resp_1", status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "The error code was subscription_sharing_usage_limit_exceeded" }] }] });
    const executor = new ChatGPTExecutor();
    const peekResponse = new Response(body, { status: 200, headers: { "Content-Type": "application/json" } });
    const peek = await executor._peekSseTransientError(peekResponse, false);
    expect(peek.sharingLimit).toBe(false);
    expect(peek.sharingLimitCode).toBeNull();
    expect(peek.matched).toBeNull();
    expect(await new Response(peek.replacementBody).text()).toBe(body);
    const base = vi.spyOn(BaseExecutor.prototype, "execute").mockResolvedValueOnce({ response: new Response(body, { status: 200, headers: { "Content-Type": "application/json" } }) });
    try {
      const { response } = await executor.execute({
        model: "gpt-6.2-sol",
        body: { input: [{ type: "message", role: "user", content: [{ type: "input_text", text: "hi" }] }] },
        stream: false,
        clientRequestedStreaming: false,
        credentials: sharingCreds(),
        log: { warn: vi.fn(), debug: vi.fn() },
      });
      expect(response.status).toBe(200);
      expect(await response.text()).toBe(body);
      expect(base).toHaveBeenCalledTimes(1);
    } finally {
      base.mockRestore();
    }
  });

  it("returns 429 JSON with the sharing code and makes exactly one upstream call, including single-account", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const { BaseExecutor } = await import("../../open-sse/executors/base.js");
    for (const [code, creds] of [
      ["subscription_sharing_usage_limit_exceeded", sharingCreds({ availableAccountCount: 2 })],
      ["subscription_sharing_usage_limit_exceeded", sharingCreds({ availableAccountCount: 1 })],
      ["subscription_sharing_workplace_individual_usage_limit_exceeded", sharingCreds({ availableAccountCount: 2 })],
      ["subscription_sharing_workplace_individual_usage_limit_exceeded", sharingCreds({ availableAccountCount: 1 })],
    ]) {
      const executor = new ChatGPTExecutor();
      executor.config = { ...executor.config, retry: { 503: { attempts: 3, delayMs: 0 } } };
      const base = vi.spyOn(BaseExecutor.prototype, "execute").mockResolvedValueOnce({ response: sseOk(createdFrame + sharingLimitFrame(code)) });
      try {
        const { response } = await executor.execute({
          model: "gpt-6.2-sol",
          body: { input: [{ type: "message", role: "user", content: [{ type: "input_text", text: "hi" }] }] },
          stream: true,
          credentials: creds,
          log: { warn: vi.fn(), debug: vi.fn() },
        });
        expect(response.status).toBe(429);
        const body = await response.json();
        expect(body.error.code).toBe(code);
        expect(body.error.type).toBe("rate_limit_error");
        expect(body.error.message).toContain("Subscription sharing usage limit exceeded");
        expect(base).toHaveBeenCalledTimes(1);
      } finally {
        base.mockRestore();
      }
    }
  });

  it("still returns 503 for a plain overload bootstrap frame at execute level", async () => {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const { BaseExecutor } = await import("../../open-sse/executors/base.js");
    const executor = new ChatGPTExecutor();
    const frame = 'event: error\ndata: {"type":"error","error":{"code":"server_is_overloaded","message":"server_is_overloaded"}}\n\n';
    const base = vi.spyOn(BaseExecutor.prototype, "execute").mockResolvedValueOnce({ response: sseOk(createdFrame + frame) });
    try {
      const { response } = await executor.execute({
        model: "gpt-6.2-sol",
        body: { input: [{ type: "message", role: "user", content: [{ type: "input_text", text: "hi" }] }] },
        stream: true,
        credentials: sharingCreds({ availableAccountCount: 2 }),
        log: { warn: vi.fn(), debug: vi.fn() },
      });
      expect(response.status).toBe(503);
      expect(base).toHaveBeenCalledTimes(1);
    } finally {
      base.mockRestore();
    }
  });
});
