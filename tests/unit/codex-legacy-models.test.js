import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  fetchLegacyCodexModels,
  parseLegacyCodexModels,
  toLegacyCatalog,
  primeLegacyCatalog,
  resolveLegacyCatalog,
  isLegacyConnectionEligibleForModel,
  resolveLegacyEligibleConnectionIds,
  clearLegacyCodexCatalogCache,
  buildLegacyModelsUrl,
  getCodexCliVersion,
} from "../../open-sse/shared/codexLegacyModels.js";
import { getCodexUserAgent } from "../../open-sse/config/appConstants.js";

const STATIC_IDS = ["gpt-6.2-sol", "gpt-6.2-astra"];

function catalogResponse(models) {
  return { ok: true, status: 200, json: async () => ({ models }), text: async () => "" };
}

function modelEntry(slug, overrides = {}) {
  return { slug, display_name: slug, visibility: "list", supported_in_api: true, ...overrides };
}

function legacyConn(overrides = {}) {
  return {
    id: "legacy-1",
    provider: "codex",
    accessToken: "at-legacy",
    refreshToken: "rt-legacy",
    providerSpecificData: { authMethod: "codex-legacy", workspaceId: "ws-1", chatgptAccountId: "ws-1" },
    ...overrides,
  };
}

beforeEach(() => {
  clearLegacyCodexCatalogCache();
});

describe("legacy Codex models fetch", () => {
  it("requests the codex backend catalog with client_version and core headers", async () => {
    let seen;
    const fetchImpl = vi.fn(async (url, init) => {
      seen = { url, init };
      return catalogResponse([modelEntry("gpt-6.3-astra")]);
    });
    const models = await fetchLegacyCodexModels({ accessToken: "at-1", accountId: "acct-1", fetchImpl });
    expect(models.map((m) => m.id)).toEqual(["gpt-6.3-astra"]);
    expect(seen.url).toBe("https://chatgpt.com/backend-api/codex/models?client_version=" + getCodexCliVersion());
    expect(buildLegacyModelsUrl()).toBe(seen.url);
    expect(seen.init.method).toBe("GET");
    expect(seen.init.headers.Authorization).toBe("Bearer at-1");
    expect(seen.init.headers["ChatGPT-Account-ID"]).toBe("acct-1");
    expect(seen.init.headers.originator).toBe("codex_cli_rs");
    expect(seen.init.headers["User-Agent"]).toBe(getCodexUserAgent(getCodexCliVersion()));
    expect(Object.keys(seen.init.headers)).toEqual(["originator", "User-Agent", "Authorization", "Accept", "ChatGPT-Account-ID"]);
  });

  it("throws with status on upstream failure", async () => {
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}), text: async () => "" }));
    await expect(fetchLegacyCodexModels({ accessToken: "at-1", fetchImpl })).rejects.toMatchObject({ status: 401 });
  });

  it("parses core model entries and picker-filters by visibility", () => {
    const parsed = parseLegacyCodexModels([
      modelEntry("gpt-6.3-astra"),
      modelEntry("gpt-hidden", { visibility: "hide" }),
      modelEntry("gpt-noapi", { supported_in_api: false }),
      modelEntry("gpt-6.3-astra"),
      { nope: true },
    ]);
    expect(parsed.map((m) => m.id)).toEqual(["gpt-6.3-astra", "gpt-hidden", "gpt-noapi"]);
    const catalog = toLegacyCatalog(parsed);
    expect(catalog.pickerModels.map((m) => m.id)).toEqual(["gpt-6.3-astra"]);
    expect(catalog.eligibleIds.has("gpt-6.3-astra")).toBe(true);
    expect(catalog.eligibleIds.has("gpt-hidden")).toBe(true);
    expect(catalog.eligibleIds.has("gpt-noapi")).toBe(false);
  });
});

describe("codex user agent builder", () => {
  it("formats the core UA with injected platform, arch, release and terminal", () => {
    expect(getCodexUserAgent("1.2.3", { platform: "win32", arch: "x64", release: "11", env: { WT_SESSION: "x" } })).toBe("codex_cli_rs/1.2.3 (Windows 11; x86_64) WindowsTerminal");
    expect(getCodexUserAgent("2.0.0", { platform: "darwin", arch: "arm64", release: "15.2", env: { TERM_PROGRAM: "iTerm.app", TERM_PROGRAM_VERSION: "3.5" } })).toBe("codex_cli_rs/2.0.0 (macOS 15.2; arm64) iTerm.app/3.5");
    expect(getCodexUserAgent("0.167.1", { platform: "linux", arch: "x64", release: "6.8", env: {} })).toBe("codex_cli_rs/0.167.1 (Linux 6.8; x86_64) unknown");
    expect(getCodexUserAgent("0.167.1", { platform: "linux", arch: "ia32", release: "6.8", env: { TERM: "xterm-256color" } })).toBe("codex_cli_rs/0.167.1 (Linux 6.8; x86) xterm-256color");
  });

  it("flows the same version into client_version and the UA", async () => {
    let seen;
    const fetchImpl = vi.fn(async (url, init) => { seen = { url, init }; return catalogResponse([modelEntry("gpt-6.3-astra")]); });
    await fetchLegacyCodexModels({ accessToken: "at-1", cliVersion: "9.9.9", fetchImpl });
    expect(seen.url).toContain("?client_version=9.9.9");
    expect(seen.init.headers["User-Agent"]).toBe(getCodexUserAgent("9.9.9"));
  });
});
describe("dynamic legacy guard", () => {
  it("allows a 6.3-class model when the live catalog contains it", async () => {
    const fetchImpl = vi.fn(async () => catalogResponse([modelEntry("gpt-6.3-astra"), modelEntry("gpt-6.2-sol")]));
    await expect(isLegacyConnectionEligibleForModel(legacyConn(), "gpt-6.3-astra", STATIC_IDS, { fetchImpl })).resolves.toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("blocks a model the live catalog excludes", async () => {
    const conn = legacyConn({ id: "legacy-excluded" });
    primeLegacyCatalog(conn, parseLegacyCodexModels([modelEntry("gpt-6.2-sol")]));
    await expect(isLegacyConnectionEligibleForModel(conn, "gpt-6.3-astra", STATIC_IDS)).resolves.toBe(false);
  });

  it("falls back to the static list when the fetch fails", async () => {
    const fetchImpl = vi.fn(async () => { throw new Error("network down"); });
    await expect(isLegacyConnectionEligibleForModel(legacyConn(), "gpt-6.2-sol", STATIC_IDS, { fetchImpl })).resolves.toBe(true);
    await expect(isLegacyConnectionEligibleForModel(legacyConn({ id: "legacy-fallback-2" }), "gpt-6.3-astra", STATIC_IDS, { fetchImpl })).resolves.toBe(false);
  });

  it("caches the catalog per connection", async () => {
    const fetchImpl = vi.fn(async () => catalogResponse([modelEntry("gpt-6.3-astra")]));
    const conn = legacyConn();
    const first = await resolveLegacyCatalog(conn, { fetchImpl });
    const second = await resolveLegacyCatalog(conn, { fetchImpl });
    expect(first).toBe(second);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("resolves eligible legacy connection ids and skips sharing connections", async () => {
    const fetchImpl = vi.fn(async () => catalogResponse([modelEntry("gpt-6.3-astra")]));
    const sharing = legacyConn({ id: "sharing-1", providerSpecificData: { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing" } });
    const eligible = await resolveLegacyEligibleConnectionIds([legacyConn(), sharing], "gpt-6.3-astra", STATIC_IDS, { fetchImpl });
    expect([...eligible]).toEqual(["legacy-1"]);
  });
});
