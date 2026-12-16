"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { MapPin, Play, Pause, RotateCcw } from "lucide-react";
import type { TelemetryLogEntry } from "../types";
import type { WatchZone } from "../utils";

export function TelemetryMap({
  logs,
  watchZone,
}: {
  logs: TelemetryLogEntry[];
  watchZone?: WatchZone | null;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);

  const geoLogs = useMemo(
    () =>
      logs
        .filter(
          (l) =>
            l.location &&
            typeof l.location.latitude === "number" &&
            typeof l.location.longitude === "number"
        )
        .slice()
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()),
    [logs]
  );

  const [cursorIndex, setCursorIndex] = useState<number>(Math.max(0, geoLogs.length - 1));
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const safeCursor = geoLogs.length === 0 ? 0 : Math.min(cursorIndex, geoLogs.length - 1);
  const visibleGeoLogs = useMemo(() => geoLogs.slice(0, safeCursor + 1), [geoLogs, safeCursor]);

  useEffect(() => {
    if (!isPlaying || geoLogs.length <= 1) return;
    const timer = setInterval(() => {
      setCursorIndex((prev) => {
        if (prev >= geoLogs.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isPlaying, geoLogs.length]);

  useEffect(() => {
    if (!containerRef.current) return;
    let isMounted = true;

    import("leaflet").then((L) => {
      if (!isMounted || !containerRef.current) return;

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      const first = visibleGeoLogs[visibleGeoLogs.length - 1]?.location;
      const center: [number, number] = first
        ? [first.latitude, first.longitude]
        : [-6.2088, 106.8456];

      const map = L.map(containerRef.current).setView(center, 11);
      mapRef.current = map;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map);

      const bounds: [number, number][] = [];

      // Draw Watch Zone Geofence Circle if configured
      if (watchZone && watchZone.radiusKm > 0) {
        L.circle([watchZone.latitude, watchZone.longitude], {
          radius: watchZone.radiusKm * 1000,
          color: "#ef4444",
          fillColor: "#ef4444",
          fillOpacity: 0.12,
          weight: 2,
          dashArray: "5 5",
        })
          .bindPopup(`<b>Watch Zone: ${watchZone.name}</b><br/>Radius: ${watchZone.radiusKm} km`)
          .addTo(map);
      }

      // Draw Polyline route connecting chronological points
      if (visibleGeoLogs.length > 1) {
        const latLngs = visibleGeoLogs
          .filter((e) => e.location)
          .map((e) => [e.location!.latitude, e.location!.longitude] as [number, number]);
        L.polyline(latLngs, {
          color: "#06B6D4",
          weight: 3,
          opacity: 0.9,
          dashArray: "6 6",
        }).addTo(map);
      }

      visibleGeoLogs.forEach((entry, idx) => {
        if (!entry.location) return;
        const { latitude, longitude, label } = entry.location;
        const isCurrent = idx === visibleGeoLogs.length - 1;
        const isChat = entry.type === "CHAT";

        const marker = L.circleMarker([latitude, longitude], {
          radius: isCurrent ? 11 : 7,
          color: isCurrent ? "#10B981" : isChat ? "#F59E0B" : "#06B6D4",
          fillColor: isCurrent ? "#10B981" : isChat ? "#F59E0B" : "#06B6D4",
          fillOpacity: isCurrent ? 0.95 : 0.78,
          weight: isCurrent ? 3 : 2,
        }).addTo(map);

        marker.bindPopup(`
          <div style="font-family:var(--font-inter),sans-serif;font-size:12px;min-width:210px;line-height:1.5;color:#F8FAFC">
            <div style="font-weight:700;color:#F59E0B;margin-bottom:4px">
              ${entry.user_name ?? entry.user_id} <span style="color:#06B6D4">(${entry.type})</span>
            </div>
            ${entry.deviceInfo?.phoneNumber ? `<div><b style="color:#94A3B8">No HP:</b> ${entry.deviceInfo.phoneNumber}</div>` : ""}
            ${entry.deviceInfo?.model ? `<div><b style="color:#94A3B8">Model:</b> ${entry.deviceInfo.model}</div>` : ""}
            ${entry.message ? `<div style="margin-top:4px;padding:4px 6px;background:#1E293B;border:1px solid #334155;border-radius:4px"><b>Pesan:</b> ${entry.message}</div>` : ""}
            <div style="margin-top:4px;color:#94A3B8">
              <b>Lokasi:</b> ${label ?? "GPS"} (${latitude.toFixed(4)}, ${longitude.toFixed(4)})
            </div>
            <div style="color:#94A3B8;font-size:11px;margin-top:2px;font-family:var(--font-jetbrains-mono),monospace">${entry.timestamp}</div>
          </div>
        `);

        bounds.push([latitude, longitude]);
      });

      if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
      }
    });

    return () => {
      isMounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [visibleGeoLogs, watchZone]);

  const activeEntry = visibleGeoLogs[visibleGeoLogs.length - 1];

  return (
    <div className="bg-[#111827] rounded-md border border-[#334155] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[#06B6D4]" />
          <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
            Peta Rute Pergerakan &amp; Playback Graf Geografis
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={geoLogs.length <= 1}
            onClick={() => {
              if (safeCursor >= geoLogs.length - 1) setCursorIndex(0);
              setIsPlaying((p) => !p);
            }}
            className="px-3 py-1.5 rounded-md bg-[#F59E0B] hover:bg-[#F59E0B]/90 text-[#090D16] text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 transition-colors"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? "Pause" : "Play Rute"}
          </button>
          <button
            type="button"
            disabled={geoLogs.length === 0}
            onClick={() => {
              setIsPlaying(false);
              setCursorIndex(Math.max(0, geoLogs.length - 1));
            }}
            className="px-3 py-1.5 rounded-md bg-[#1E293B] hover:bg-[#334155] border border-[#334155] text-[#F8FAFC] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#06B6D4]" /> Semua Titik
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="w-full h-96 rounded-md border border-[#334155] overflow-hidden z-0"
      />

      {geoLogs.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1 text-xs">
          <span className="font-mono text-[#06B6D4] shrink-0">
            Titik {safeCursor + 1} / {geoLogs.length}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0, geoLogs.length - 1)}
            value={safeCursor}
            onChange={(e) => {
              setIsPlaying(false);
              setCursorIndex(Number(e.target.value));
            }}
            className="flex-1 accent-[#F59E0B]"
            aria-label="Playback rute pergerakan"
          />
          {activeEntry && (
            <span className="font-mono text-[#94A3B8] shrink-0">
              {activeEntry.location?.label ?? "GPS"} • {activeEntry.timestamp.slice(11, 19)}Z
            </span>
          )}
        </div>
      )}
    </div>
  );
}
