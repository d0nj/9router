import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.setConfig({ testTimeout: 30000 });

const originalFetch = global.fetch;

describe("Codex Refresh Token", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    global.fetch = originalFetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  function mockResponse(payload) {
    return {
      ok: true,
      json: () => Promise.resolve(payload),
      text: () => Promise.resolve(JSON.stringify(payload)),
    };
  }

  describe("refreshCodexToken", () => {
    it("posts the legacy JSON grant with core headers, rotates tokens and returns idToken", async () => {
      const { refreshCodexToken } = await import("../../open-sse/services/tokenRefresh.js");
      const fetchMock = vi.fn().mockResolvedValue(mockResponse({
        access_token: "new-access",
        refresh_token: "rotated-refresh-token",
        id_token: "legacy-id-token",
        expires_in: 3600,
      }));
      global.fetch = fetchMock;
      const result = await refreshCodexToken("old-refresh-token-a", null);
      expect(result.refreshToken).toBe("rotated-refresh-token");
      expect(result.accessToken).toBe("new-access");
      expect(result.idToken).toBe("legacy-id-token");
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(String(url)).toBe("https://auth.openai.com/oauth/token");
      expect(init.method).toBe("POST");
      expect(Object.keys(init.headers)).toEqual(["originator", "User-Agent", "Content-Type", "Accept"]);
      expect(init.headers.originator).toBe("codex_cli_rs");
      expect(init.headers["User-Agent"]).toMatch(/^codex_cli_rs\//);
      expect(JSON.parse(init.body)).toEqual({ client_id: "app_EMoamEEZ73f0CkXaXp7hrann", grant_type: "refresh_token", refresh_token: "old-refresh-token-a", refresh_reason: "proactive_expiry" });
    });

    it("keeps old refresh_token when the server omits a rotated one", async () => {
      const { refreshCodexToken } = await import("../../open-sse/services/tokenRefresh.js");
      global.fetch = vi.fn().mockResolvedValue(mockResponse({ access_token: "new-access", expires_in: 3600 }));
      const result = await refreshCodexToken("old-refresh-token-b", null);
      expect(result.refreshToken).toBe("old-refresh-token-b");
      expect(result.expiresIn).toBe(3600);
    });

    it("returns null without an upstream call when no refresh token is given", async () => {
      const { refreshCodexToken } = await import("../../open-sse/services/tokenRefresh.js");
      const fetchMock = vi.fn().mockRejectedValue(new Error("must not be called"));
      global.fetch = fetchMock;
      const result = await refreshCodexToken(null, null);
      expect(result).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("maps invalid_grant to a permanent unrecoverable error", async () => {
      const { refreshCodexToken } = await import("../../open-sse/services/tokenRefresh.js");
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        text: () => Promise.resolve(JSON.stringify({ error: "invalid_grant" })),
        json: () => Promise.resolve({}),
      });
      const result = await refreshCodexToken("revoked-refresh-d", null);
      expect(result).toEqual({ error: "unrecoverable_refresh_error", code: "invalid_grant" });
    });
  });
  describe("CodexExecutor credential lifecycle", () => {
    it("merges legacy PSD, keeps idToken and stamps expiry", async () => {
      const { CodexExecutor } = await import("../../open-sse/executors/codex.js");
      global.fetch = vi.fn().mockResolvedValue(mockResponse({
        access_token: "new-access",
        refresh_token: "rotated-refresh-token",
        expires_in: 3600,
        id_token: "rotated-id-token",
      }));
      const executor = new CodexExecutor();
      const result = await executor.refreshCredentials({
        connectionId: "codex-1",
        refreshToken: "old-refresh-token-e",
        idToken: "old-id-token",
        providerSpecificData: { authMethod: "codex-legacy", workspaceId: "ws-1" },
      }, null);
      expect(result.accessToken).toBe("new-access");
      expect(result.refreshToken).toBe("rotated-refresh-token");
      expect(result.idToken).toBe("rotated-id-token");
      expect(result.providerSpecificData).toMatchObject({ authMethod: "codex-legacy", workspaceId: "ws-1" });
      expect(result.providerSpecificData.clientId).toBeUndefined();
      expect(result.providerSpecificData.reauthRequired).toBeUndefined();
      expect(result.lastRefreshAt).toBeTruthy();
      expect(result.expiresAt).toBeTruthy();
    });

    it("preserves stored scopes when refresh omits scope", async () => {
      const { CodexExecutor } = await import("../../open-sse/executors/codex.js");
      global.fetch = vi.fn().mockResolvedValue(mockResponse({ access_token: "new-access", refresh_token: "rotated", expires_in: 3600 }));
      const executor = new CodexExecutor();
      const result = await executor.refreshCredentials({
        connectionId: "codex-2",
        refreshToken: "old-refresh-token-f",
        providerSpecificData: { authMethod: "codex-legacy", scopes: ["openid"] },
      }, null);
      expect(result.providerSpecificData.scopes).toEqual(["openid"]);
    });

    it("needs refresh when access token is within the lead window", async () => {
      const { CodexExecutor } = await import("../../open-sse/executors/codex.js");
      const executor = new CodexExecutor();
      const soon = new Date(Date.now() + 60 * 1000).toISOString();
      const farFuture = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      expect(executor.needsRefresh({ refreshToken: "refresh-token", expiresAt: soon })).toBe(true);
      expect(executor.needsRefresh({ refreshToken: "refresh-token", expiresAt: farFuture })).toBe(false);
    });

    it("should de-duplicate concurrent refreshes for the same Codex connection", async () => {
      const { refreshProviderCredentials } = await import("../../open-sse/services/oauthCredentialManager.js");
      const fetchMock = vi.fn().mockResolvedValue(mockResponse({
        access_token: "new-access",
        refresh_token: "rotated-refresh-token",
        expires_in: 3600,
      }));
      global.fetch = fetchMock;
      const credentials = {
        connectionId: "codex-single-flight",
        refreshToken: "old-refresh-token-g",
        providerSpecificData: { authMethod: "codex-legacy", workspaceId: "ws-1" },
      };
      const [first, second] = await Promise.all([
        refreshProviderCredentials("codex", credentials, null),
        refreshProviderCredentials("codex", credentials, null),
      ]);
      expect(first.accessToken).toBe("new-access");
      expect(second.accessToken).toBe("new-access");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("legacy Codex refresh", () => {
    it("posts JSON legacy grant with the legacy client, rotates tokens and returns idToken", async () => {
      const { refreshCodexToken } = await import("../../open-sse/services/tokenRefresh.js");
      const fetchMock = vi.fn().mockResolvedValue(mockResponse({
        access_token: "legacy-access",
        refresh_token: "legacy-rotated",
        id_token: "legacy-id-token",
        expires_in: 3600,
      }));
      global.fetch = fetchMock;
      const result = await refreshCodexToken("legacy-refresh-1", null);
      expect(result).toMatchObject({ accessToken: "legacy-access", refreshToken: "legacy-rotated", idToken: "legacy-id-token", expiresIn: 3600 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(String(url)).toBe("https://auth.openai.com/oauth/token");
      expect(init.headers).toEqual(expect.objectContaining({ originator: "codex_cli_rs", "Content-Type": "application/json", Accept: "application/json" }));
      expect(init.headers["User-Agent"]).toMatch(/^codex_cli_rs\//);
      expect(JSON.parse(init.body)).toEqual({ client_id: "app_EMoamEEZ73f0CkXaXp7hrann", grant_type: "refresh_token", refresh_token: "legacy-refresh-1", refresh_reason: "proactive_expiry" });
    });

    it("executor refresh for legacy rotates idToken and keeps legacy PSD without clientId", async () => {
      const { CodexExecutor } = await import("../../open-sse/executors/codex.js");
      global.fetch = vi.fn().mockResolvedValue(mockResponse({
        access_token: "legacy-access-2",
        refresh_token: "legacy-rotated-2",
        id_token: "legacy-id-2",
        expires_in: 3600,
      }));
      const executor = new CodexExecutor();
      const result = await executor.refreshCredentials({
        connectionId: "codex-legacy-1",
        refreshToken: "legacy-refresh-2",
        idToken: "old-id",
        providerSpecificData: { authMethod: "codex-legacy", workspaceId: "ws-1", chatgptAccountId: "ws-1" },
      }, null);
      expect(result.accessToken).toBe("legacy-access-2");
      expect(result.refreshToken).toBe("legacy-rotated-2");
      expect(result.idToken).toBe("legacy-id-2");
      expect(result.providerSpecificData.clientId).toBeUndefined();
      expect(result.providerSpecificData.authMethod).toBe("codex-legacy");
      expect(result.providerSpecificData.workspaceId).toBe("ws-1");
      expect(result.providerSpecificData.chatgptAccountId).toBe("ws-1");
    });

  });

  describe("getRefreshLeadMs (early refresh config)", () => {
    it("should return provider-specific lead time for OAuth providers", async () => {
      const { getRefreshLeadMs } = await import("../../open-sse/services/tokenRefresh.js");
      expect(getRefreshLeadMs("codex")).toBe(10 * 60 * 1000);
      expect(getRefreshLeadMs("claude")).toBe(4 * 60 * 60 * 1000);
      expect(getRefreshLeadMs("iflow")).toBe(24 * 60 * 60 * 1000);
      expect(getRefreshLeadMs("kimi")).toBe(5 * 60 * 1000);
      expect(getRefreshLeadMs("kimi-coding")).toBe(5 * 60 * 1000);
      expect(getRefreshLeadMs("antigravity")).toBe(5 * 60 * 1000);
    });

    it("should fallback to default buffer for unknown providers", async () => {
      const { getRefreshLeadMs, TOKEN_EXPIRY_BUFFER_MS } = await import("../../open-sse/services/tokenRefresh.js");
      expect(getRefreshLeadMs("unknown-provider")).toBe(TOKEN_EXPIRY_BUFFER_MS);
      expect(getRefreshLeadMs("openai")).toBe(TOKEN_EXPIRY_BUFFER_MS);
    });

    it("codex lead should be greater than default buffer", async () => {
      const { getRefreshLeadMs, TOKEN_EXPIRY_BUFFER_MS } = await import("../../open-sse/services/tokenRefresh.js");
      expect(getRefreshLeadMs("codex")).toBeGreaterThan(TOKEN_EXPIRY_BUFFER_MS);
    });
  });
});
