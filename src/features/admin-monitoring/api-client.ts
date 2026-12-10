import type { CommandAction, TelemetryLogEntry } from "./types";

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

export function resolveMediaUrl(baseUrl: string, path?: string): string {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:")) {
    return path;
  }
  const cleanBase = normalizeBaseUrl(baseUrl);
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
}

export async function fetchMonitoringLogsWithLatency(
  baseUrl: string
): Promise<{ logs: TelemetryLogEntry[]; latencyMs: number }> {
  const cleanBase = normalizeBaseUrl(baseUrl);
  const start = performance.now();
  const res = await fetch(`${cleanBase}/api/admin/monitoring`, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  const latencyMs = Math.round(performance.now() - start);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Gagal mengambil /api/admin/monitoring`);
  }
  const data = (await res.json()) as TelemetryLogEntry[];
  return { logs: Array.isArray(data) ? data : [], latencyMs };
}

export async function fetchMonitoringLogs(baseUrl: string): Promise<TelemetryLogEntry[]> {
  const { logs } = await fetchMonitoringLogsWithLatency(baseUrl);
  return logs;
}

export async function fetchChatHistory(
  baseUrl: string,
  chatId: string
): Promise<{ id: string; messages: TelemetryLogEntry[] }> {
  const cleanBase = normalizeBaseUrl(baseUrl);
  const res = await fetch(`${cleanBase}/api/chats/${encodeURIComponent(chatId)}`, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Gagal mengambil /api/chats/${chatId}`);
  }
  return (await res.json()) as { id: string; messages: TelemetryLogEntry[] };
}

export async function sendAdminCommand(
  baseUrl: string,
  userId: string,
  action: CommandAction
): Promise<{ message: string }> {
  const cleanBase = normalizeBaseUrl(baseUrl);
  const res = await fetch(`${cleanBase}/api/admin/command`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId, action }),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Gagal mengirim perintah ${action}`);
  }
  return (await res.json()) as { message: string };
}
