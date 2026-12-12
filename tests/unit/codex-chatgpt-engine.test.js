import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.setConfig({ testTimeout: 30000 });

describe("old sharing row detector", () => {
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
});

describe("CodexExecutor legacy shape", () => {
  const credentials = () => ({
    accessToken: "sharing-token",
    connectionId: "conn-1",
    providerSessionId: "session-abc",
    providerSpecificData: { authMethod: "codex-legacy", workspaceId: "ws-1" },
  });

  it("builds legacy session headers in core order with the aligned fingerprint", async () => {
    const { CodexExecutor } = await import("../../open-sse/executors/codex.js");
    const { getCodexUserAgent } = await import("../../open-sse/config/appConstants.js");
    const executor = new CodexExecutor();
    const headers = executor.buildHeaders(credentials(), true, null, "gpt-6.2-sol", { input: [] });
    expect(Object.keys(headers)).toEqual(["originator", "User-Agent", "Content-Type", "Authorization", "Accept", "session-id", "thread-id", "x-client-request-id", "x-codex-window-id", "x-codex-exclude", "ChatGPT-Account-ID"]);
    expect(headers.originator).toBe("codex_cli_rs");
    expect(headers["User-Agent"]).toBe(getCodexUserAgent());
    expect(headers.Authorization).toBe("Bearer sharing-token");
    expect(headers["session-id"]).toBe("session-abc");
    expect(headers["thread-id"]).toBe("session-abc");
    expect(headers["x-client-request-id"]).toBe("session-abc");
    expect(headers["x-codex-window-id"]).toBe("session-abc:0");
    expect(headers["x-codex-exclude"]).toBe("tools,usage.attribution");
    expect(headers["session_id"]).toBeUndefined();
    expect(headers.version).toBeUndefined();
    expect(headers["ChatGPT-Account-ID"]).toBe("ws-1");
  });

  it("throws re-authentication for old sharing rows", async () => {
    const { CodexExecutor } = await import("../../open-sse/executors/codex.js");
    const executor = new CodexExecutor();
    const oldRow = { accessToken: "at", connectionId: "conn-1", providerSpecificData: { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing" } };
    expect(() => executor.buildHeaders(oldRow, true, null, "gpt-6.2-sol", { input: [] })).toThrow(/re-authentication/i);
    await expect(executor.execute({ model: "gpt-6.2-sol", body: { input: [] }, stream: true, credentials: oldRow })).rejects.toThrow(/re-authentication/i);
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

describe("legacy consumers refuse old sharing rows", () => {
  const originalFetch = global.fetch;
  beforeEach(() => { vi.resetModules(); });
  afterEach(() => { global.fetch = originalFetch; });

  it("getCodexUsage short-circuits for sharing connections without upstream call", async () => {
    const fetchMock = vi.fn();
    global.fetch = fetchMock;
    const { getCodexUsage } = await import("../../open-sse/services/usage/codex.js");
    const result = await getCodexUsage("token", null, { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing" });
    expect(result).toEqual({ message: "Codex usage unavailable; reconnect this connection" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("getCodexRateLimitResetCredits refuses sharing connections without upstream call", async () => {
    const fetchMock = vi.fn();
    global.fetch = fetchMock;
    const { getCodexRateLimitResetCredits } = await import("../../open-sse/services/usage/codex.js");
    await expect(
      getCodexRateLimitResetCredits("token", null, { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing" }),
    ).rejects.toThrow("Codex usage unavailable; reconnect this connection");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("consumeCodexRateLimitResetCredit refuses sharing connections without upstream call", async () => {
    const fetchMock = vi.fn();
    global.fetch = fetchMock;
    const { consumeCodexRateLimitResetCredit } = await import("../../open-sse/services/usage/codex.js");
    await expect(
      consumeCodexRateLimitResetCredit("token", "redeem-1", null, { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing" }),
    ).rejects.toThrow("Codex usage unavailable; reconnect this connection");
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
    expect(text).toContain("re-authentication");
  });

  it("image adapter cannot use sharing credentials", async () => {
    const adapter = (await import("../../open-sse/handlers/imageProviders/codex.js")).default;
    expect(adapter.canUseCredentials({ accessToken: "token", providerSpecificData: { clientId: "oaiapp_x" } })).toBe(false);
  });
});
