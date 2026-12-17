import type {
  ChatThreadSummary,
  CommandAction,
  CommandRecord,
  DeviceInfoPayload,
  GeoLocation,
  PaginatedTargetsResponse,
  RegisteredUserItem,
  SendCommandResponse,
  TelemetryLogEntry,
} from "./types";

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function buildApiUrl(
  baseUrl: string,
  path: string
): { url: string; headers: Record<string, string> } {
  const cleanBase = normalizeBaseUrl(baseUrl);
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (typeof window !== "undefined") {
    return {
      url: `/api/proxy${cleanPath}`,
      headers: { "x-backend-url": cleanBase },
    };
  }
  return {
    url: `${cleanBase}${cleanPath}`,
    headers: {},
  };
}

export function resolveMediaUrl(baseUrl: string, path?: string): string {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:")) {
    return path;
  }
  const cleanBase = normalizeBaseUrl(baseUrl);
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (typeof window !== "undefined") {
    return `/api/proxy${cleanPath}?_base=${encodeURIComponent(cleanBase)}`;
  }
  return `${cleanBase}${cleanPath}`;
}

export async function fetchMonitoringLogsWithLatency(
  baseUrl: string,
  options?: { userId?: string; limit?: number }
): Promise<{ logs: TelemetryLogEntry[]; latencyMs: number }> {
  const params = new URLSearchParams();
  if (options?.userId) params.set("user_id", options.userId);
  if (options?.limit) params.set("limit", String(options.limit));
  const qs = params.toString();

  const { url, headers } = buildApiUrl(baseUrl, `/api/admin/monitoring${qs ? `?${qs}` : ""}`);
  const start = performance.now();
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json", ...headers },
    cache: "no-store",
  });
  const latencyMs = Math.round(performance.now() - start);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Gagal mengambil /api/admin/monitoring`);
  }
  const data = (await res.json()) as TelemetryLogEntry[];
  return { logs: Array.isArray(data) ? data : [], latencyMs };
}

export async function fetchMonitoringLogs(
  baseUrl: string,
  options?: { userId?: string; limit?: number }
): Promise<TelemetryLogEntry[]> {
  const { logs } = await fetchMonitoringLogsWithLatency(baseUrl, options);
  return logs;
}

export async function fetchAdminTargets(
  baseUrl: string,
  options?: { q?: string; page?: number; limit?: number }
): Promise<PaginatedTargetsResponse> {
  const params = new URLSearchParams();
  if (options?.q) params.set("q", options.q);
  if (options?.page) params.set("page", String(options.page));
  if (options?.limit) params.set("limit", String(options.limit));
  const qs = params.toString();

  const { url, headers } = buildApiUrl(baseUrl, `/api/admin/targets${qs ? `?${qs}` : ""}`);
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json", ...headers },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Gagal mengambil /api/admin/targets`);
  }
  return (await res.json()) as PaginatedTargetsResponse;
}

export async function fetchChatThreads(
  baseUrl: string,
  userId?: string
): Promise<ChatThreadSummary[]> {
  const qs = userId ? `?user_id=${encodeURIComponent(userId)}` : "";
  const { url, headers } = buildApiUrl(baseUrl, `/api/chats${qs}`);
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json", ...headers },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Gagal mengambil /api/chats`);
  }
  const data = (await res.json()) as ChatThreadSummary[];
  return Array.isArray(data) ? data : [];
}

export async function fetchChatHistory(
  baseUrl: string,
  chatId: string
): Promise<{ id: string; messages: TelemetryLogEntry[] }> {
  const { url, headers } = buildApiUrl(baseUrl, `/api/chats/${encodeURIComponent(chatId)}`);
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json", ...headers },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Gagal mengambil /api/chats/${chatId}`);
  }
  return (await res.json()) as { id: string; messages: TelemetryLogEntry[] };
}

export async function sendChatMessage(
  baseUrl: string,
  chatId: string,
  payload: {
    user_id: string;
    user_name: string;
    sender_id: string;
    receiver_id: string;
    message: string;
    location?: GeoLocation;
    deviceInfo?: DeviceInfoPayload;
  }
): Promise<TelemetryLogEntry> {
  const { url, headers } = buildApiUrl(
    baseUrl,
    `/api/chats/${encodeURIComponent(chatId)}/messages`
  );
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({
      ...payload,
      timestamp: new Date().toISOString(),
    }),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Gagal mengirim pesan ke /api/chats/${chatId}/messages`);
  }
  return (await res.json()) as TelemetryLogEntry;
}

export async function fetchRegisteredUsers(baseUrl: string): Promise<RegisteredUserItem[]> {
  const { url, headers } = buildApiUrl(baseUrl, `/api/users`);
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json", ...headers },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Gagal mengambil /api/users`);
  }
  const data = (await res.json()) as RegisteredUserItem[];
  return Array.isArray(data) ? data : [];
}

export async function fetchAdminCommands(
  baseUrl: string,
  userId?: string
): Promise<CommandRecord[]> {
  const qs = userId ? `?user_id=${encodeURIComponent(userId)}` : "";
  const { url, headers } = buildApiUrl(baseUrl, `/api/admin/commands${qs}`);
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json", ...headers },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Gagal mengambil /api/admin/commands`);
  }
  const data = (await res.json()) as CommandRecord[];
  return Array.isArray(data) ? data : [];
}

export async function sendAdminCommand(
  baseUrl: string,
  userId: string,
  action: CommandAction
): Promise<SendCommandResponse> {
  const { url, headers } = buildApiUrl(baseUrl, `/api/admin/command`);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ user_id: userId, action }),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Gagal mengirim perintah ${action}`);
  }
  return (await res.json()) as SendCommandResponse;
}
