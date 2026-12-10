import { describe, it, expect } from "vitest";
import {
  ADMIN_COMMANDS,
  buildEvidenceManifest,
  buildLogsCsv,
  detectCoLocations,
  evaluateGeofenceHits,
  haversineDistanceKm,
  normalizeBaseUrl,
  resolveMediaUrl,
  type TelemetryLogEntry,
} from "@/features/admin-monitoring";

const SAMPLE_LOGS: TelemetryLogEntry[] = [
  {
    id: "log-1",
    type: "CHAT",
    user_id: "target_01",
    user_name: "Andi Pratama",
    message: "Koordinasi tim Jakarta Pusat",
    timestamp: "2026-12-02T08:15:00Z",
    location: { latitude: -6.2088, longitude: 106.8456, label: "Jakarta Pusat" },
  },
  {
    id: "log-2",
    type: "CLIPBOARD",
    user_id: "target_01",
    user_name: "Andi Pratama",
    clipboardText: "OTP-9921",
    timestamp: "2026-12-02T08:20:00Z",
  },
];

describe("Admin Monitoring Frontend Client & Utils", () => {
  it("normalizes backend base URLs and resolves relative media URLs", () => {
    expect(normalizeBaseUrl("https://backend-unicorn.sundawa.net///")).toBe(
      "https://backend-unicorn.sundawa.net"
    );
    expect(resolveMediaUrl("https://backend-unicorn.sundawa.net/", "/uploads/snap.jpg")).toBe(
      "https://backend-unicorn.sundawa.net/uploads/snap.jpg"
    );
    expect(
      resolveMediaUrl("https://backend-unicorn.sundawa.net", "https://cdn.example.com/a.mp3")
    ).toBe("https://cdn.example.com/a.mp3");
  });

  it("exposes all 12 documented C&C commands", () => {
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
  });

  it("builds valid CSV export", () => {
    const csv = buildLogsCsv(SAMPLE_LOGS);
    expect(csv.split("\n")).toHaveLength(3);
    expect(csv).toContain("target_01");
  });

  it("evaluates Haversine geofence hits, co-location alerts, and SHA-256 evidence manifest", async () => {
    expect(haversineDistanceKm(-6.2088, 106.8456, -6.2088, 106.8456)).toBe(0);

    const hits = evaluateGeofenceHits(SAMPLE_LOGS, {
      name: "Jakarta Pusat",
      latitude: -6.2088,
      longitude: 106.8456,
      radiusKm: 10,
    });
    expect(hits).toHaveLength(1);

    const coLocs = detectCoLocations(
      [
        SAMPLE_LOGS[0],
        {
          id: "b1",
          type: "HEARTBEAT",
          user_id: "target_02",
          user_name: "Budi",
          timestamp: "2026-12-02T08:18:00Z",
          location: { latitude: -6.21, longitude: 106.85, label: "Jakarta" },
        },
      ],
      "target_01",
      5,
      60
    );
    expect(coLocs).toHaveLength(1);
    expect(coLocs[0].otherUserId).toBe("target_02");

    const manifest = await buildEvidenceManifest("target_01", SAMPLE_LOGS);
    expect(manifest.algorithm).toBe("SHA-256");
    expect(manifest.sha256).toHaveLength(64);
    expect(manifest.recordCount).toBe(2);
  });
});
