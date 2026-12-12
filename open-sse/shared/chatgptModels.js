import { PROVIDERS, PROVIDER_OAUTH } from "../config/providers.js";

export const CHATGPT_FALLBACK_MODEL_IDS = [
  "gpt-5.6-luna",
  "gpt-5.6-luna-fast",
  "gpt-5.6-sol",
  "gpt-5.6-sol-fast",
  "gpt-5.6-terra",
  "gpt-5.6-terra-fast",
  "gpt-6-astra",
  "gpt-6-astra-fast",
  "gpt-6-luna",
  "gpt-6-luna-fast",
  "gpt-6-sol",
  "gpt-6-sol-fast",
  "gpt-6.1-sol",
  "gpt-6.1-sol-fast",
  "gpt-6.1-terra",
  "gpt-6.1-terra-fast",
  "gpt-6.2-astra",
  "gpt-6.2-astra-fast",
  "gpt-6.2-sol",
  "gpt-6.2-sol-fast",
];

export const CHATGPT_FALLBACK_MODELS = CHATGPT_FALLBACK_MODEL_IDS.map((id) => ({ id, name: id }));

const SPEED_TIERS = [
  { suffix: "ultrafast", tier: "ultrafast", label: "Ultrafast" },
  { suffix: "fast", tier: "priority", label: "Fast" },
];

export function getChatGPTResource() {
  return (
    PROVIDER_OAUTH["chatgpt"]?.resource ||
    PROVIDERS["chatgpt"]?.resource ||
    PROVIDERS["chatgpt"]?.oauth?.resource ||
    "https://api.openai.com/v1"
  );
}

export function getChatGPTModelsUrl(resource = getChatGPTResource()) {
  return String(resource).replace(/\/$/, "") + "/models";
}

export function getChatGPTUserAgent() {
  const headers = PROVIDERS["chatgpt"]?.headers || {};
  return headers["User-Agent"] || headers["user-agent"] || null;
}

export function parseChatGPTModels(data) {
  const list = Array.isArray(data) ? data : data?.models || data?.data || [];
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const slug = typeof item?.slug === "string" ? item.slug.trim() : typeof item?.id === "string" ? item.id.trim() : "";
    if (!slug || seen.has(slug)) continue;
    if (item?.visibility && item.visibility !== "list") continue;
    if (item?.supported_in_api === false) continue;
    seen.add(slug);
    const name = item.display_name || item.displayName || item.name || slug;
    const tiers = Array.isArray(item.service_tiers)
      ? item.service_tiers.map((tier) => (typeof tier === "string" ? tier : tier?.id)).filter(Boolean)
      : [];
    const base = {
      id: slug,
      name,
      upstreamModelId: slug,
      ...(tiers.length ? { serviceTiers: tiers } : {}),
      ...(Number.isFinite(item.context_window) ? { contextLength: item.context_window } : {}),
      ...(Number.isFinite(item.contextLength) ? { contextLength: item.contextLength } : {}),
    };
    out.push(base);
    for (const speed of SPEED_TIERS) {
      if (!tiers.includes(speed.tier)) continue;
      const variantId = slug + "-" + speed.suffix;
      out.push({
        id: variantId,
        name: name + " " + speed.label,
        upstreamModelId: slug,
        serviceTier: speed.tier,
        service_tier: speed.tier,
      });
    }
  }
  return out;
}

export async function fetchChatGPTModels(accessToken, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const url = options.url || getChatGPTModelsUrl(options.resource);
  const userAgent = options.userAgent !== undefined ? options.userAgent : getChatGPTUserAgent();
  const headers = {
    Authorization: "Bearer " + accessToken,
    Accept: "application/json",
    ...(userAgent ? { "User-Agent": userAgent } : {}),
  };
  const response = await fetchImpl(url, { method: "GET", headers, ...(options.signal ? { signal: options.signal } : {}) });
  if (!response.ok) {
    const error = new Error("ChatGPT models request failed: " + response.status);
    error.status = response.status;
    throw error;
  }
  const data = await response.json();
  return parseChatGPTModels(data);
}
