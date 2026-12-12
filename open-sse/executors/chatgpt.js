import { BaseExecutor } from "./base.js";
import { PROVIDERS } from "../config/providers.js";
import {
  refreshProviderCredentials,
  shouldRefreshCredentials,
} from "../services/oauthCredentialManager.js";
import { normalizeResponsesInput } from "../translator/formats/responsesApi.js";
import { fetchImageAsBase64 } from "../translator/concerns/image.js";
import { getModelUpstreamId } from "../config/providerModels.js";
import { getThinkingLevels } from "../providers/thinkingLevels.js";
import { DEFAULT_RETRY_CONFIG, HTTP_STATUS, resolveRetryEntry } from "../config/runtimeConfig.js";
import { dbg } from "../utils/debugLog.js";
import { resolveSessionId } from "../utils/sessionManager.js";
import { stripCodexUnsupportedPatterns } from "../utils/codexToolSchema.js";
import { readResponsesJsonChunk, ResponsesJsonIdleTimeoutError } from "../utils/responsesJsonIdleTimeout.js";
import { errorResponse } from "../utils/error.js";
import { CHATGPT_SHARING_LIMIT_CODES, containsNonRetryableSharingCode, isChatGPTSharingConnection } from "../shared/chatgptSharing.js";

// SSE error patterns inside 200-OK bodies. Some retry same account first; capacity rotates accounts.
const CHATGPT_SSE_RETRY_PATTERNS = ["server_is_overloaded", "service_unavailable_error"];
const CHATGPT_SSE_ACCOUNT_FALLBACK_PATTERNS = ["selected model is at capacity", "model_at_capacity"];
// Handshake events carry no generated output. Holding them keeps the downstream response
// uncommitted so an overload rejection inside the 200 stream can fail over to another account.
// Codex sends `response.metadata` (moderation metadata) between response.in_progress and an
// in-stream server_is_overloaded error; treating it as output committed an empty 200.
const CHATGPT_SSE_HANDSHAKE_EVENT_TYPES = new Set([
  "response.created", "response.in_progress", "response.metadata", "codex.rate_limits", "codex.response.metadata",
]);
const CHATGPT_SSE_BOOTSTRAP_MAX_EVENTS = 16;
const CHATGPT_SSE_USER_OUTPUT_PATTERNS = [
  "event: response.output_text.delta",
  "event: response.function_call_arguments.delta",
  '"type":"response.output_text.delta"',
  '"type":"response.function_call_arguments.delta"',
];
const CHATGPT_SSE_PEEK_BYTES = 256 * 1024;
const CHATGPT_MODEL_CAPACITY_MESSAGE = "Selected model is at capacity. Please try a different model.";

// Server-generated item id prefixes that Codex /responses cannot resolve when store=false
const SERVER_ID_PATTERN = /^(rs|fc|resp|msg)_/;

// Hosted tool types that Codex/OpenAI Responses executes server-side
const CHATGPT_HOSTED_TOOL_TYPES = new Set([
  "image_generation", "web_search", "web_search_preview", "file_search",
  "computer", "computer_use_preview", "code_interpreter", "mcp", "local_shell",
  "tool_search"
]);

// Responses-native freeform tools carry a name plus format payload and must pass through intact.
const CHATGPT_PASSTHROUGH_TOOL_TYPES = new Set(["custom"]);

// Allowlist of fields accepted by Codex Responses API — anything else is stripped
const RESPONSES_API_ALLOWLIST = new Set([
  "model", "input", "instructions", "tools", "tool_choice", "stream", "store",
  "reasoning", "service_tier", "include", "prompt_cache_key", "client_metadata",
  "text", "parallel_tool_calls"
]);

// Convert role=system → role=developer in body.input (keeps content in cacheable prefix)
function convertSystemToDeveloperRole(body) {
  if (!Array.isArray(body.input)) return;
  for (const item of body.input) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const isSystemMsg = item.role === "system" && (!item.type || item.type === "message");
    if (isSystemMsg) item.role = "developer";
  }
}

// Strip server-generated item IDs (rs_/fc_/resp_/msg_) from input — avoids 404 with store=false
function stripStoredItemReferences(body) {
  if (!Array.isArray(body.input)) return;
  body.input = body.input.filter((item) => {
    if (typeof item === "string" && SERVER_ID_PATTERN.test(item)) return false;
    if (item && typeof item === "object" && !Array.isArray(item)) {
      if (item.type === "item_reference") return false;
      if (typeof item.id === "string" && SERVER_ID_PATTERN.test(item.id)) delete item.id;
    }
    return true;
  });
}

// Flatten Chat-Completions tool shape into Responses flat format + filter unsupported tools
function normalizeChatGPTTools(body) {
  if (!Array.isArray(body.tools)) return;
  const validNames = new Set();
  // Unsupported schema constraints cause a 400 on every Codex account (#3922, #6040).
  const patternStats = { removed: 0 };
  body.tools = body.tools.filter((tool) => {
    if (!tool || typeof tool !== "object" || Array.isArray(tool)) return false;
    const type = typeof tool.type === "string" ? tool.type : "";
    if (type === "namespace") {
      if (Array.isArray(tool.tools)) {
        for (const st of tool.tools) {
          const n = typeof st?.name === "string" ? st.name.trim().slice(0, 128) : "";
          if (n) validNames.add(n);
          if (st?.parameters && typeof st.parameters === "object") {
            st.parameters = stripCodexUnsupportedPatterns(st.parameters, patternStats);
          }
        }
      }
      return true;
    }
    if (type !== "function") {
      if (CHATGPT_PASSTHROUGH_TOOL_TYPES.has(type)) return true;
      if (!type || tool.function || typeof tool.name === "string") return false;
      return CHATGPT_HOSTED_TOOL_TYPES.has(type);
    }
    const fn = tool.function && typeof tool.function === "object" && !Array.isArray(tool.function) ? tool.function : null;
    const rawName = typeof tool.name === "string" ? tool.name : (typeof fn?.name === "string" ? fn.name : "");
    const name = rawName.trim();
    if (!name) return false;
    const description = typeof tool.description === "string" ? tool.description : (typeof fn?.description === "string" ? fn.description : "");
    const parameters = (tool.parameters && typeof tool.parameters === "object" && !Array.isArray(tool.parameters))
      ? tool.parameters
      : (fn?.parameters && typeof fn.parameters === "object" && !Array.isArray(fn.parameters) ? fn.parameters : { type: "object", properties: {} });
    const strict = typeof tool.strict === "boolean" ? tool.strict : fn?.strict;
    for (const k of Object.keys(tool)) delete tool[k];
    tool.type = "function";
    tool.name = name.slice(0, 128);
    if (description) tool.description = description;
    tool.parameters = stripCodexUnsupportedPatterns(parameters, patternStats);
    if (typeof strict === "boolean") tool.strict = strict;
    validNames.add(name);
    return true;
  });
  if (patternStats.removed > 0) {
    dbg("CHATGPT", `stripped ${patternStats.removed} unsupported tool schema constraint(s)`);
  }
  // Drop tool_choice if it references an unknown function name
  if (body.tool_choice && typeof body.tool_choice === "object" && !Array.isArray(body.tool_choice)) {
    if (body.tool_choice.type === "function") {
      const n = typeof body.tool_choice.name === "string" ? body.tool_choice.name.trim() : "";
      if (!n || !validNames.has(n)) delete body.tool_choice;
    }
  }
}

// Resolve prompt-cache session id: client session → assistant-text-hash → workspaceId → connection
function resolveCacheSessionId(body, credentials) {
  if (credentials?.providerSessionId) return credentials.providerSessionId;
  return resolveSessionId({
    headers: credentials?.rawHeaders,
    body,
    connectionId: credentials?.connectionId,
    scope: "chatgpt"
  });
}

function normalizeReasoningEffort(model, value) {
  const supportedLevels = getThinkingLevels("chatgpt", model);
  if (supportedLevels?.includes(value)) return value;
  if (value === "ultra" && supportedLevels?.includes("max")) return "max";
  if (value === "max" || value === "ultra") return "xhigh";
  return value;
}

function findNestedMessage(value, depth = 0) {
  if (!value || depth > 6 || typeof value === "string") return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findNestedMessage(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof value !== "object") return null;
  if (typeof value.message === "string" && value.message.trim()) return value.message;
  if (typeof value.error?.message === "string" && value.error.message.trim()) return value.error.message;
  if (typeof value.response?.error?.message === "string" && value.response.error.message.trim()) return value.response.error.message;
  for (const child of Object.values(value)) {
    const found = findNestedMessage(child, depth + 1);
    if (found) return found;
  }
  return null;
}

function extractSseErrorMessage(text, fallback) {
  const exact = text?.match(/Selected model is at capacity\. Please try a different model\./i)?.[0];
  if (exact) return exact;

  for (const line of String(text || "").split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") continue;
    try {
      const message = findNestedMessage(JSON.parse(data));
      if (message) return message;
    } catch {
      // Ignore non-JSON SSE data lines.
    }
  }

  return fallback || CHATGPT_MODEL_CAPACITY_MESSAGE;
}

// Split decoded SSE text into complete frames, carrying the unfinished tail into `state.pending`.
// A trailing CR is held back so a CRLF pair split across chunks is not mistaken for a boundary.
function splitSseFrames(state, decoded) {
  state.pending += decoded;
  const tailCr = state.pending.endsWith("\r") ? "\r" : "";
  const body = tailCr ? state.pending.slice(0, -1) : state.pending;
  const parts = body.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n\n");
  state.pending = parts.pop() + tailCr;
  return parts;
}

function extractChatGPTBootstrapErrorBody(payload, eventType) {
  if (!payload || typeof payload !== "object") return null;
  if (eventType === "response.failed") return payload.response?.error || payload.error || null;
  return payload.error || (payload.type === "error" ? payload : null);
}

// Returns the matched overload pattern, or null when the error is request-scoped.
function chatgptOverloadPattern(errorBody) {
  const values = typeof errorBody === "string"
    ? [errorBody]
    : [errorBody?.type, errorBody?.code, errorBody?.message];
  const text = values.filter(Boolean).join(" ").toLowerCase();
  if (!text) return null;
  const type = String(errorBody?.type || "").toLowerCase();
  const code = String(errorBody?.code || "").toLowerCase();
  if (type === "service_unavailable_error" || code === "server_is_overloaded") return code || type;
  if (type === "rate_limit_error" || code === "rate_limit_exceeded") return code || type;
  return CHATGPT_SSE_ACCOUNT_FALLBACK_PATTERNS.find((pattern) => text.includes(pattern))
    || CHATGPT_SSE_RETRY_PATTERNS.find((pattern) => text.includes(pattern))
    || null;
}

// Classify a buffered frame: comment (no data yet), handshake (no generated output),
// overload (rotate account), terminal (non-overload failure, forwarded in-stream),
// or output (commit the stream).
function classifyChatGPTBootstrapFrame(frame) {
  const lines = frame.split("\n");
  const dataLines = lines.filter((line) => line.startsWith("data:"));
  if (dataLines.length === 0) return { kind: "comment" }; // comments/keepalives carry no output
  const data = dataLines.map((line) => line.slice(5).trimStart()).join("\n");
  if (!data.trim()) return { kind: "comment" };
  let payload;
  try {
    payload = JSON.parse(data);
  } catch {
    return { kind: "output" }; // Forward non-JSON data to the normal stream handler.
  }
  const eventType = lines.find((line) => line.startsWith("event:"))?.slice(6).trim() || payload?.type || "";
  const errorBody = extractChatGPTBootstrapErrorBody(payload, eventType);
  if (errorBody || eventType === "error" || eventType === "response.failed") {
    const sharingLimitCode = CHATGPT_SHARING_LIMIT_CODES.find((code) => frame.includes(code));
    if (sharingLimitCode) return { kind: "sharingLimit", code: sharingLimitCode, message: extractSseErrorMessage(frame, sharingLimitCode) };
    if (containsNonRetryableSharingCode(frame)) return { kind: "terminal" };
    const matched = chatgptOverloadPattern(errorBody);
    if (matched) return { kind: "overload", matched, message: extractSseErrorMessage(frame, matched) };
    return { kind: "terminal" };
  }
  if (CHATGPT_SSE_HANDSHAKE_EVENT_TYPES.has(eventType)) return { kind: "handshake" };
  return { kind: "output" };
}

function chatgptSseErrorResponse(status, message, { code, type } = {}) {
  return new Response(JSON.stringify({
    error: {
      message: message || code,
      type: type || (status >= 500 ? "server_error" : "invalid_request_error"),
      code: code || (status === HTTP_STATUS.SERVICE_UNAVAILABLE ? "service_unavailable" : "upstream_error"),
    }
  }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * ChatGPT Executor - handles OpenAI ChatGPT API (Responses API format)
 * Automatically injects default instructions if missing
 */
export class ChatGPTExecutor extends BaseExecutor {
  constructor() {
    super("chatgpt", PROVIDERS.chatgpt);
  }

  buildHeaders(credentials, stream = true, _url = null, model = null, body = null) {
    const headers = super.buildHeaders(credentials, stream);
    delete headers["originator"];
    delete headers["Originator"];
    delete headers["version"];
    delete headers["Version"];
    delete headers["User-Agent"];
    delete headers["user-agent"];
    delete headers["ChatGPT-Account-ID"];
    delete headers["ChatGPT-Account-Id"];
    delete headers["chatgpt-account-id"];
    delete headers["session_id"];
    delete headers["x-openai-internal-codex-responses-lite"];
    const sessionId = credentials?.providerSessionId || body?.prompt_cache_key || resolveCacheSessionId(body || {}, credentials) || credentials?.connectionId || "default";
    headers["session-id"] = sessionId;
    headers["thread-id"] = sessionId;
    headers["x-client-request-id"] = sessionId;
    return headers;
  }

  buildUrl(model, stream, urlIndex = 0, credentials = null) {
    return super.buildUrl(model, stream, urlIndex, credentials);
  }

  async beforeUpstreamRetry(response) {
    try {
      const contentType = response?.headers?.get?.("content-type") || "";
      if (response?.ok && contentType.includes("text/event-stream")) return true;
      const text = await response.clone().text();
      if (containsNonRetryableSharingCode(text)) return false;
    } catch {
      return true;
    }
    return true;
  }

  async refreshCredentials(credentials, log) {
    if (!credentials?.refreshToken) return null;
    return refreshProviderCredentials("chatgpt", credentials, log);
  }

  needsRefresh(credentials) {
    return shouldRefreshCredentials("chatgpt", credentials);
  }

  /**
   * Prefetch remote image URLs and inline them as base64 data URIs.
   * Runs before execute() because Codex backend cannot fetch remote images.
   * Mutates body.input in place.
   */
  async prefetchImages(body) {
    if (!Array.isArray(body?.input)) return;
    for (const item of body.input) {
      if (!Array.isArray(item.content)) continue;
      const pending = item.content.map(async (c) => {
        if (c.type !== "image_url") return c;
        const url = typeof c.image_url === "string" ? c.image_url : c.image_url?.url;
        const detail = c.image_url?.detail || "auto";
        if (!url) return c;
        if (url.startsWith("data:")) return { type: "input_image", image_url: url, detail };
        const fetched = await fetchImageAsBase64(url, { timeoutMs: 15000 });
        return { type: "input_image", image_url: fetched?.url || url, detail };
      });
      item.content = await Promise.all(pending);
    }
  }

  async execute(args) {
    const psd = args.credentials?.providerSpecificData;
    if (args.credentials && (args.credentials.reauthRequired === true || psd?.reauthRequired === true || !isChatGPTSharingConnection(args.credentials))) {
      throw new Error("ChatGPT connection requires re-authentication");
    }
    if (args.body?._compact || args.body?._isCompact || args.body?.compact === true) {
      throw new Error("Compact requests are not supported for ChatGPT sign-in");
    }
    if (args.providerSessionId && args.credentials) args.credentials.providerSessionId = args.providerSessionId;
    const imgCount = Array.isArray(args.body?.input) ? args.body.input.reduce((n, it) => n + (Array.isArray(it.content) ? it.content.filter(c => c.type === "image_url").length : 0), 0) : 0;
    const inputLen = Array.isArray(args.body?.input) ? args.body.input.length : 0;
    dbg("CHATGPT", `execute start | inputItems=${inputLen} | images=${imgCount} | sessionId=${args.providerSessionId || "pending"}`);
    if (imgCount > 0) {
      const t0 = Date.now();
      await this.prefetchImages(args.body);
      dbg("CHATGPT", `prefetchImages done | ${Date.now() - t0}ms`);
    } else {
      await this.prefetchImages(args.body);
    }

    // Retry loop for SSE-level overloaded errors (200 OK body contains event: error)
    // Reuses 503 retry config — same semantic: upstream temporarily unavailable
    const retryConfig = { ...DEFAULT_RETRY_CONFIG, ...this.config.retry };
    const { attempts, delayMs } = resolveRetryEntry(retryConfig[503]);
    // The handshake is always held so an in-stream overload is seen before the stream commits.
    // With several accounts it fails over at once. With one eligible account (often the last one
    // left after the others failed over on the same overload) it is retried on that account below:
    // forwarding it in-stream reached clients as an empty 200.
    const accountCount = args.credentials?.availableAccountCount;
    const singleAccount = accountCount != null && Number(accountCount) <= 1;
    let attempt = 0;
    while (true) {
      const result = await super.execute(args);
      const peek = await this._peekSseTransientError(result.response, args.clientRequestedStreaming === false);
      if (peek.timeoutError) {
        result.response = errorResponse(HTTP_STATUS.GATEWAY_TIMEOUT, peek.timeoutError.message);
        return result;
      }
      if (peek.sharingLimit) {
        args.log?.warn?.("RETRY", `CHATGPT | SSE sharing limit "${peek.sharingLimitCode}" → account failover`);
        result.response = chatgptSseErrorResponse(HTTP_STATUS.RATE_LIMITED, peek.message, { code: peek.sharingLimitCode, type: "rate_limit_error" });
        return result;
      }
      if (!peek.matched) {
        // Replace body with re-assembled stream (prefix bytes already read + rest)
        if (peek.replacementBody) {
          result.response = new Response(peek.replacementBody, {
            status: result.response.status,
            statusText: result.response.statusText,
            headers: result.response.headers,
          });
        }
        return result;
      }
      if (peek.startupOverload && !singleAccount) {
        args.log?.warn?.("RETRY", `CHATGPT | SSE startup overload "${peek.message}" → account failover`);
        result.response = chatgptSseErrorResponse(HTTP_STATUS.SERVICE_UNAVAILABLE, peek.message || CHATGPT_MODEL_CAPACITY_MESSAGE);
        return result;
      }
      if (peek.accountFallback) {
        args.log?.warn?.("RETRY", `CHATGPT | SSE account fallback "${peek.message}"`);
        result.response = chatgptSseErrorResponse(HTTP_STATUS.SERVICE_UNAVAILABLE, peek.message || CHATGPT_MODEL_CAPACITY_MESSAGE);
        return result;
      }
      if (attempt >= attempts) {
        args.log?.warn?.("RETRY", `CHATGPT | SSE overloaded "${peek.matched}" — retries exhausted (${attempt}/${attempts})`);
        result.response = chatgptSseErrorResponse(HTTP_STATUS.SERVICE_UNAVAILABLE, peek.message || peek.matched);
        return result;
      }
      attempt++;
      args.log?.debug?.("RETRY", `CHATGPT | SSE "${peek.matched}" retry ${attempt}/${attempts} after ${delayMs / 1000}s`);
      dbg("CHATGPT", `SSE overloaded "${peek.matched}" → retry ${attempt}/${attempts} in ${delayMs}ms`);
      await new Promise(r => setTimeout(r, delayMs));
    }
  }

  // Peek first N bytes of SSE body to detect upstream transient errors.
  // Returns the peek result, or { timeoutError } if a buffered JSON request stalls.
  // Caller must use replacementBody when no error matched (original body has been read).
  async _peekSseTransientError(response, buffersJson = false) {
    if (!response || !response.ok || !response.body) return { matched: null, message: null, accountFallback: false, startupOverload: false, sharingLimit: false, sharingLimitCode: null, replacementBody: null };
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const chunks = [];
    const contentType = response.headers?.get?.("content-type") || "";
    // Codex always streams Responses SSE; only a JSON body (e.g. /responses/compact) skips bootstrap.
    const isSse = !contentType || contentType.includes("text/event-stream");
    const bootstrapState = { pending: "" };
    let text = "";
    let bufferedHandshakes = 0;
    let matched = null;
    let message = null;
    let accountFallback = false;
    let startupOverload = false;
    let sharingLimit = false;
    let sharingLimitCode = null;
    try {
      while (text.length < CHATGPT_SSE_PEEK_BYTES) {
        const { done, value } = await (isSse && buffersJson ? readResponsesJsonChunk(reader) : reader.read());
        if (done) {
          if (isSse) {
            const tail = bootstrapState.pending + decoder.decode();
            const classified = tail.trim() ? classifyChatGPTBootstrapFrame(tail) : null;
            if (classified?.kind === "overload") {
              matched = classified.matched;
              message = classified.message;
              startupOverload = true;
              accountFallback = CHATGPT_SSE_ACCOUNT_FALLBACK_PATTERNS.includes(matched);
            } else if (classified?.kind === "sharingLimit") {
              sharingLimit = true;
              sharingLimitCode = classified.code;
              message = classified.message;
            }
          }
          break;
        }
        chunks.push(value);
        const decoded = decoder.decode(value, { stream: true });
        text += decoded;
        if (isSse) {
          let release = false;
          for (const frame of splitSseFrames(bootstrapState, decoded)) {
            if (!frame.trim()) continue;
            const classified = classifyChatGPTBootstrapFrame(frame);
            if (classified.kind === "overload") {
              matched = classified.matched;
              message = classified.message;
              startupOverload = true;
              accountFallback = CHATGPT_SSE_ACCOUNT_FALLBACK_PATTERNS.includes(matched);
              release = true;
              break;
            }
            if (classified.kind === "sharingLimit") {
              sharingLimit = true;
              sharingLimitCode = classified.code;
              message = classified.message;
              release = true;
              break;
            }
            if (classified.kind === "comment" || classified.kind === "handshake") {
              // Bound the uncommitted window; past the limit the stream is released untouched.
              if (++bufferedHandshakes > CHATGPT_SSE_BOOTSTRAP_MAX_EVENTS) {
                release = true;
                break;
              }
              continue;
            }
            release = true; // first output or a non-overload terminal failure
            break;
          }
          if (release) break;
          continue;
        }
        const lowerText = text.toLowerCase();
        const accountHit = CHATGPT_SSE_ACCOUNT_FALLBACK_PATTERNS.find(p => lowerText.includes(p));
        if (accountHit) { matched = accountHit; accountFallback = true; break; }
        const retryHit = CHATGPT_SSE_RETRY_PATTERNS.find(p => lowerText.includes(p));
        if (retryHit) { matched = retryHit; break; }
        if (CHATGPT_SSE_USER_OUTPUT_PATTERNS.some(p => lowerText.includes(p))) break;
      }
    } catch (e) {
      if (e instanceof ResponsesJsonIdleTimeoutError) {
        reader.releaseLock();
        return { timeoutError: e };
      }
      dbg("CHATGPT", `peek read error: ${e.message}`);
    }

    if (matched || sharingLimit) {
      try { await reader.cancel(); } catch { /* noop */ }
      try { reader.releaseLock(); } catch { /* noop */ }
      return { matched, message: message || extractSseErrorMessage(text, matched || sharingLimitCode), accountFallback, startupOverload, sharingLimit, sharingLimitCode, replacementBody: null };
    }

    reader.releaseLock();

    // Re-assemble stream: prefix chunks + remaining upstream body
    const upstream = response.body;
    let upstreamReader = null;
    const replacementBody = new ReadableStream({
      start(controller) {
        for (const c of chunks) controller.enqueue(c);
        upstreamReader = upstream.getReader();
      },
      async pull(controller) {
        try {
          const { done, value } = await upstreamReader.read();
          if (done) { controller.close(); return; }
          controller.enqueue(value);
        } catch (e) { controller.error(e); }
      },
      cancel(reason) {
        return upstreamReader?.cancel(reason);
      },
    });
    return { matched: null, message: null, accountFallback: false, startupOverload: false, sharingLimit: false, sharingLimitCode: null, replacementBody };
  }

  // Parse Codex usage_limit_reached to extract precise resetsAtMs; fallback to default otherwise
  parseError(response, bodyText) {
    if (response.status === 429 && bodyText) {
      try {
        const json = JSON.parse(bodyText);
        const err = json?.error;
        if (err?.type === "usage_limit_reached") {
          const now = Date.now();
          let resetsAtMs = null;
          if (typeof err.resets_at === "number" && err.resets_at > 0) {
            const ms = err.resets_at * 1000;
            if (ms > now) resetsAtMs = ms;
          }
          if (!resetsAtMs && typeof err.resets_in_seconds === "number" && err.resets_in_seconds > 0) {
            resetsAtMs = now + err.resets_in_seconds * 1000;
          }
          if (resetsAtMs) {
            return { status: 429, message: err.message || bodyText, resetsAtMs };
          }
        }
      } catch { /* fall through to default */ }
    }
    return super.parseError(response, bodyText);
  }

  /**
   * Transform request before sending - inject default instructions if missing.
   * Image fetching is handled separately in prefetchImages() so this stays sync.
   */
  transformRequest(model, body, stream, credentials) {
    if (body._compact || body._isCompact || body.compact === true) {
      throw new Error("Compact requests are not supported for ChatGPT sign-in");
    }
    delete body._compact;
    delete body._isCompact;
    delete body.compact;
    delete body._autoCodexWebSearch;
    const sessionId = resolveCacheSessionId(body, credentials);
    const normalized = normalizeResponsesInput(body.input);
    if (normalized) body.input = normalized;
    const requestedModel = body.model || model;
    let variantTier = null;
    if (typeof requestedModel === "string" && requestedModel.endsWith("-ultrafast")) variantTier = "ultrafast";
    else if (typeof requestedModel === "string" && requestedModel.endsWith("-fast")) variantTier = "priority";
    let upstreamModel = getModelUpstreamId("cgpt", requestedModel);
    if (typeof upstreamModel === "string" && upstreamModel.endsWith("-ultrafast")) {
      variantTier = "ultrafast";
      upstreamModel = upstreamModel.slice(0, -"-ultrafast".length);
    } else if (typeof upstreamModel === "string" && upstreamModel.endsWith("-fast")) {
      variantTier = "priority";
      upstreamModel = upstreamModel.slice(0, -"-fast".length);
    }
    if (!body.input || (Array.isArray(body.input) && body.input.length === 0)) {
      body.input = [{ type: "message", role: "user", content: [{ type: "input_text", text: "..." }] }];
    }
    convertSystemToDeveloperRole(body);
    stripStoredItemReferences(body);
    normalizeChatGPTTools(body);
    body.stream = true;
    body.store = false;
    if (!body.prompt_cache_key && sessionId) body.prompt_cache_key = sessionId;
    body.model = upstreamModel;
    if (variantTier) body.service_tier = variantTier;
    delete body.parallel_tool_calls;
    const effortLevels = ["none", "minimal", "low", "medium", "high", "xhigh"];
    let modelEffort = null;
    for (const level of effortLevels) {
      if (typeof body.model === "string" && body.model.endsWith("-" + level)) {
        modelEffort = level;
        body.model = body.model.slice(0, -("-" + level).length);
        break;
      }
    }
    if (!body.reasoning) {
      const effort = normalizeReasoningEffort(body.model, body.reasoning_effort || modelEffort || "low");
      body.reasoning = { effort, summary: "auto" };
    } else {
      body.reasoning.effort = normalizeReasoningEffort(body.model, body.reasoning.effort);
      if (!body.reasoning.summary) body.reasoning.summary = "auto";
    }
    delete body.reasoning_effort;
    if (body.reasoning && body.reasoning.effort && body.reasoning.effort !== "none") {
      const include = Array.isArray(body.include) ? body.include : [];
      if (!include.includes("reasoning.encrypted_content")) include.push("reasoning.encrypted_content");
      body.include = include;
    }
    delete body.temperature;
    delete body.top_p;
    delete body.frequency_penalty;
    delete body.presence_penalty;
    delete body.logprobs;
    delete body.top_logprobs;
    delete body.n;
    delete body.seed;
    delete body.max_tokens;
    delete body.max_completion_tokens;
    delete body.max_output_tokens;
    delete body.user;
    delete body.prompt_cache_retention;
    delete body.metadata;
    delete body.stream_options;
    delete body.safety_identifier;
    delete body.previous_response_id;
    if (body.service_tier === "fast") body.service_tier = "priority";
    if (body.service_tier && body.service_tier !== "priority" && body.service_tier !== "ultrafast") delete body.service_tier;
    for (const k of Object.keys(body)) {
      if (!RESPONSES_API_ALLOWLIST.has(k)) delete body[k];
    }
    return body;
  }
}
