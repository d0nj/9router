import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.setConfig({ testTimeout: 30000 });

describe("ChatGPT sharing classification", () => {
  it("detects sharing connections by authMethod or clientId", async () => {
    const { isChatGPTSharingConnection, isLegacyCodexConnection } = await import("../../open-sse/shared/chatgptSharing.js");
    expect(isChatGPTSharingConnection({ provider: "codex", providerSpecificData: { authMethod: "chatgpt-token-sharing" } })).toBe(true);
    expect(isChatGPTSharingConnection({ provider: "codex", providerSpecificData: { clientId: "oaiapp_x" } })).toBe(true);
    expect(isChatGPTSharingConnection({ provider: "codex", providerSpecificData: { workspaceId: "ws" } })).toBe(false);
  });

  it("marks non-sharing codex connections as legacy", async () => {
    const { isLegacyCodexConnection } = await import("../../open-sse/shared/chatgptSharing.js");
    expect(isLegacyCodexConnection({ provider: "codex", authType: "access_token", providerSpecificData: {} })).toBe(true);
    expect(isLegacyCodexConnection({ provider: "codex", authType: "oauth", providerSpecificData: { clientId: "oaiapp_x" } })).toBe(false);
    expect(isLegacyCodexConnection({ provider: "claude", providerSpecificData: {} })).toBe(false);
  });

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
});

describe("CodexExecutor ChatGPT shape", () => {
  const credentials = () => ({
    accessToken: "sharing-token",
    connectionId: "conn-1",
    providerSessionId: "session-abc",
    providerSpecificData: { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing", workspaceId: "ws-1" },
  });

  it("builds session headers from the request session and strips legacy identity headers", async () => {
    const { CodexExecutor } = await import("../../open-sse/executors/codex.js");
    const executor = new CodexExecutor();
    const headers = executor.buildHeaders(credentials(), true, null, "gpt-6.2-sol", { input: [] });
    expect(headers.Authorization).toBe("Bearer sharing-token");
    expect(headers["session-id"]).toBe("session-abc");
    expect(headers["thread-id"]).toBe("session-abc");
    expect(headers["x-client-request-id"]).toBe("session-abc");
    expect(headers["session_id"]).toBeUndefined();
    expect(headers["originator"]).toBeUndefined();
    expect(headers["User-Agent"]).toBeUndefined();
    expect(headers["version"]).toBeUndefined();
    expect(headers["ChatGPT-Account-ID"]).toBeUndefined();
    expect(headers["x-openai-internal-codex-responses-lite"]).toBeUndefined();
  });

  it("transforms body with store false, merged include, and prompt cache key from session", async () => {
    const { CodexExecutor } = await import("../../open-sse/executors/codex.js");
    const executor = new CodexExecutor();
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
    const { CodexExecutor } = await import("../../open-sse/executors/codex.js");
    const executor = new CodexExecutor();
    const fastBody = executor.transformRequest("gpt-6.2-sol-fast", { model: "gpt-6.2-sol-fast", input: [{ type: "message", role: "user", content: [{ type: "input_text", text: "hi" }] }] }, true, credentials());
    expect(fastBody.model).toBe("gpt-6.2-sol");
    expect(fastBody.service_tier).toBe("priority");
    const ultraBody = executor.transformRequest("gpt-6.2-sol-ultrafast", { model: "gpt-6.2-sol-ultrafast", input: [{ type: "message", role: "user", content: [{ type: "input_text", text: "hi" }] }] }, true, credentials());
    expect(ultraBody.model).toBe("gpt-6.2-sol");
    expect(ultraBody.service_tier).toBe("ultrafast");
  });

  it("rejects compact requests with a clear unsupported error", async () => {
    const { CodexExecutor } = await import("../../open-sse/executors/codex.js");
    const executor = new CodexExecutor();
    expect(() => executor.transformRequest("gpt-6.2-sol", { model: "gpt-6.2-sol", _compact: true, input: [] }, true, credentials())).toThrow(/Compact requests are not supported/i);
  });
});

describe("legacy consumers refuse sharing credentials", () => {
  const originalFetch = global.fetch;
  beforeEach(() => { vi.resetModules(); });
  afterEach(() => { global.fetch = originalFetch; });

  it("getCodexUsage short-circuits for sharing connections without upstream call", async () => {
    const fetchMock = vi.fn();
    global.fetch = fetchMock;
    const { getCodexUsage } = await import("../../open-sse/services/usage/codex.js");
    const result = await getCodexUsage("token", null, { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing" });
    expect(result).toEqual({ message: "Codex usage unavailable for ChatGPT sign-in" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("getCodexRateLimitResetCredits refuses sharing connections without upstream call", async () => {
    const fetchMock = vi.fn();
    global.fetch = fetchMock;
    const { getCodexRateLimitResetCredits } = await import("../../open-sse/services/usage/codex.js");
    await expect(
      getCodexRateLimitResetCredits("token", null, { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing" }),
    ).rejects.toThrow("Codex usage unavailable for ChatGPT sign-in");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("consumeCodexRateLimitResetCredit refuses sharing connections without upstream call", async () => {
    const fetchMock = vi.fn();
    global.fetch = fetchMock;
    const { consumeCodexRateLimitResetCredit } = await import("../../open-sse/services/usage/codex.js");
    await expect(
      consumeCodexRateLimitResetCredit("token", "redeem-1", null, { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing" }),
    ).rejects.toThrow("Codex usage unavailable for ChatGPT sign-in");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("STT returns unsupported for sharing connections", async () => {
    const { transcribeCodex } = await import("../../open-sse/handlers/codexStt.js");
    const form = new FormData();
    form.set("model", "transcribe");
    const result = await transcribeCodex({
      formData: form,
      credentials: { authType: "oauth", accessToken: "token", providerSpecificData: { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing" } },
      signal: undefined,
      proxyOptions: null,
    });
    expect(result.success).toBe(false);
    const text = await result.response.text();
    expect(text).toContain("ChatGPT sign-in");
  });

  it("image adapter cannot use sharing credentials", async () => {
    const adapter = (await import("../../open-sse/handlers/imageProviders/codex.js")).default;
    expect(adapter.canUseCredentials({ accessToken: "token", providerSpecificData: { clientId: "oaiapp_x" } })).toBe(false);
  });
});
