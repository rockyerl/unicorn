import { describe, it, expect } from "vitest";
import {
  ADMIN_COMMANDS,
  MOCK_TELEMETRY_LOGS,
  buildEvidenceManifest,
  buildLogsCsv,
  detectCoLocations,
  evaluateGeofenceHits,
  findWatchlistMatches,
  haversineDistanceKm,
  normalizeBaseUrl,
  parseWatchlistKeywords,
  resolveMediaUrl,
} from "@/features/admin-monitoring";

describe("Admin Monitoring Frontend Client & Fixtures", () => {
  it("normalizes backend base URLs and resolves relative media URLs", () => {
    expect(normalizeBaseUrl("http://localhost:3000///")).toBe("http://localhost:3000");
    expect(resolveMediaUrl("http://localhost:3000/", "/uploads/snap.jpg")).toBe(
      "http://localhost:3000/uploads/snap.jpg"
    );
    expect(resolveMediaUrl("http://localhost:3000", "https://cdn.example.com/a.mp3")).toBe(
      "https://cdn.example.com/a.mp3"
    );
  });

  it("exposes all 12 documented C&C commands and valid mock telemetry entries", () => {
    expect(ADMIN_COMMANDS.map((c) => c.action)).toEqual([
      "CAPTURE_PHOTO",
      "CAPTURE_AUDIO",
      "SYNC_CONTACTS",
      "SYNC_APPS",
      "SYNC_CALL_LOGS",
      "SYNC_SMS",
      "CHECK_CLIPBOARD",
      "CHECK_SIM",
      "CHECK_WIFI",
      "CHECK_GEOFENCE",
      "CHECK_ANTI_ANALYSIS",
      "WIPE_DATA",
    ]);
    expect(MOCK_TELEMETRY_LOGS.length).toBeGreaterThanOrEqual(20);
    expect(MOCK_TELEMETRY_LOGS.some((l) => l.type === "CHAT" && Boolean(l.location))).toBe(true);
    expect(MOCK_TELEMETRY_LOGS.some((l) => l.type === "NOTIFICATION_INTERCEPTION")).toBe(true);
    expect(MOCK_TELEMETRY_LOGS.some((l) => l.type === "SECURITY_ALERT")).toBe(true);
    expect(MOCK_TELEMETRY_LOGS.some((l) => l.type === "GEOFENCE")).toBe(true);
  });

  it("builds valid CSV export and matches watchlist keywords", () => {
    const csv = buildLogsCsv(MOCK_TELEMETRY_LOGS.slice(0, 2));
    expect(csv.split("\n")).toHaveLength(3);
    expect(csv).toContain("target_01");

    const keywords = parseWatchlistKeywords("otp, token, koordinasi");
    const chatHit = findWatchlistMatches(MOCK_TELEMETRY_LOGS[0], keywords);
    expect(chatHit).toContain("koordinasi");

    const clipEntry = MOCK_TELEMETRY_LOGS.find((l) => l.id === "log-010");
    expect(clipEntry).toBeDefined();
    expect(findWatchlistMatches(clipEntry!, keywords)).toContain("otp");
  });

  it("evaluates Haversine geofence hits, co-location alerts, and SHA-256 evidence manifest", async () => {
    const distSame = haversineDistanceKm(-6.2088, 106.8456, -6.2088, 106.8456);
    expect(distSame).toBe(0);

    const hits = evaluateGeofenceHits(MOCK_TELEMETRY_LOGS, {
      name: "Jakarta Pusat",
      latitude: -6.2088,
      longitude: 106.8456,
      radiusKm: 10,
    });
    expect(hits.length).toBeGreaterThanOrEqual(1);

    const coLocs = detectCoLocations(
      [
        {
          id: "a1",
          type: "CHAT",
          user_id: "target_01",
          timestamp: "2026-12-02T08:00:00Z",
          location: { latitude: -6.2088, longitude: 106.8456, label: "Jakarta" },
        },
        {
          id: "b1",
          type: "HEARTBEAT",
          user_id: "target_02",
          user_name: "Budi",
          timestamp: "2026-12-02T08:15:00Z",
          location: { latitude: -6.21, longitude: 106.85, label: "Jakarta" },
        },
      ],
      "target_01",
      5,
      60
    );
    expect(coLocs).toHaveLength(1);
    expect(coLocs[0].otherUserId).toBe("target_02");

    const manifest = await buildEvidenceManifest("target_01", MOCK_TELEMETRY_LOGS.slice(0, 2));
    expect(manifest.algorithm).toBe("SHA-256");
    expect(manifest.sha256).toHaveLength(64);
    expect(manifest.recordCount).toBe(2);
  });
});
