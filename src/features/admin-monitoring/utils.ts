import type { TelemetryLogEntry } from "./types";

export function parseWatchlistKeywords(raw: string): string[] {
  return raw
    .split(",")
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length > 0);
}

export function findWatchlistMatches(entry: TelemetryLogEntry, keywords: string[]): string[] {
  if (keywords.length === 0) return [];
  const haystackParts: string[] = [];
  if (entry.message) haystackParts.push(entry.message);
  if (entry.clipboardText) haystackParts.push(entry.clipboardText);
  if (entry.notification) {
    haystackParts.push(`${entry.notification.title ?? ""} ${entry.notification.text ?? ""}`);
  }
  if (entry.smsList) {
    entry.smsList.forEach((s) => haystackParts.push(`${s.sender} ${s.body}`));
  }
  if (haystackParts.length === 0) return [];

  const haystack = haystackParts.join(" ").toLowerCase();
  return keywords.filter((kw) => haystack.includes(kw));
}

function escapeCsvCell(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildLogsCsv(logs: TelemetryLogEntry[]): string {
  const headers = [
    "id",
    "type",
    "user_id",
    "user_name",
    "timestamp",
    "message_or_detail",
    "phone_number",
    "device_model",
    "latitude",
    "longitude",
    "location_label",
  ];
  const rows = logs.map((l) => {
    const detail = l.message ?? l.clipboardText ?? (l.state ? `APP_STATE:${l.state}` : "");
    return [
      l.id,
      l.type,
      l.user_id,
      l.user_name ?? "",
      l.timestamp,
      detail,
      l.deviceInfo?.phoneNumber ?? "",
      l.deviceInfo?.model ?? "",
      l.location ? String(l.location.latitude) : "",
      l.location ? String(l.location.longitude) : "",
      l.location?.label ?? "",
    ]
      .map((cell) => escapeCsvCell(cell))
      .join(",");
  });
  return [headers.join(","), ...rows].join("\n");
}

export function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface WatchZone {
  name: string;
  latitude: number;
  longitude: number;
  radiusKm: number;
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function evaluateGeofenceHits(logs: TelemetryLogEntry[], zone: WatchZone) {
  return logs
    .filter((l) => l.location && typeof l.location.latitude === "number")
    .map((l) => {
      const distKm = haversineDistanceKm(
        zone.latitude,
        zone.longitude,
        l.location!.latitude,
        l.location!.longitude
      );
      return {
        log: l,
        distanceKm: Number(distKm.toFixed(2)),
        inside: distKm <= zone.radiusKm,
      };
    })
    .filter((item) => item.inside);
}

export interface CoLocationMatch {
  otherUserId: string;
  otherUserName: string;
  distanceKm: number;
  timeDiffMinutes: number;
  targetTimestamp: string;
  otherTimestamp: string;
  locationLabel: string;
}

export function detectCoLocations(
  allLogs: TelemetryLogEntry[],
  targetUserId: string,
  maxDistanceKm = 15,
  maxTimeDiffMinutes = 120
): CoLocationMatch[] {
  const targetGeo = allLogs.filter((l) => l.user_id === targetUserId && l.location);
  const otherGeo = allLogs.filter((l) => l.user_id !== targetUserId && l.location);

  const matches: CoLocationMatch[] = [];
  const seenPairs = new Set<string>();

  for (const t of targetGeo) {
    for (const o of otherGeo) {
      const distKm = haversineDistanceKm(
        t.location!.latitude,
        t.location!.longitude,
        o.location!.latitude,
        o.location!.longitude
      );
      const timeDiffMinutes =
        Math.abs(new Date(t.timestamp).getTime() - new Date(o.timestamp).getTime()) / 60_000;

      if (distKm <= maxDistanceKm && timeDiffMinutes <= maxTimeDiffMinutes) {
        const pairKey = `${o.user_id}:${t.id}:${o.id}`;
        if (!seenPairs.has(pairKey)) {
          seenPairs.add(pairKey);
          matches.push({
            otherUserId: o.user_id,
            otherUserName: o.user_name ?? o.user_id,
            distanceKm: Number(distKm.toFixed(2)),
            timeDiffMinutes: Math.round(timeDiffMinutes),
            targetTimestamp: t.timestamp,
            otherTimestamp: o.timestamp,
            locationLabel: o.location?.label ?? t.location?.label ?? "Area Berdekatan",
          });
        }
      }
    }
  }
  return matches;
}

export async function computeSha256Hex(content: string): Promise<string> {
  const encoded = new TextEncoder().encode(content);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function buildEvidenceManifest(targetUserId: string, logs: TelemetryLogEntry[]) {
  const canonicalRecords = JSON.stringify(logs);
  const sha256 = await computeSha256Hex(canonicalRecords);
  return {
    schemaVersion: "1.0.0",
    generatedAt: new Date().toISOString(),
    targetUserId,
    recordCount: logs.length,
    algorithm: "SHA-256",
    sha256,
    records: logs,
  };
}
