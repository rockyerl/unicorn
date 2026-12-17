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
  type CommandRecord,
  type CommandStatus,
  type RegisteredUserItem,
  type TargetSummaryApiItem,
  type TelemetryEventType,
  type TelemetryLogEntry,
} from "../types";
import {
  fetchAdminCommands,
  fetchAdminTargets,
  fetchChatHistory,
  fetchChatThreads,
  fetchMonitoringLogsWithLatency,
  fetchRegisteredUsers,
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
import { WisanggeniMark, WisanggeniWordmark } from "@/shared";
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

const COMMAND_STATUS_BADGE: Record<CommandStatus, string> = {
  PENDING: "bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/40",
  DELIVERED: "bg-[#06B6D4]/15 text-[#06B6D4] border-[#06B6D4]/40",
  EXECUTED: "bg-[#10B981]/15 text-[#10B981] border-[#10B981]/40",
  FAILED: "bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/50",
};

function resolvePhoneDisplay(item?: {
  phoneNumber?: string;
  deviceInfo?: { phoneNumber?: string };
}): string {
  return item?.deviceInfo?.phoneNumber ?? item?.phoneNumber ?? "-";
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
      className={`w-full px-4 py-3 rounded-md border text-left transition-all flex items-center justify-between gap-3 group ${
        isSelected
          ? "bg-[#1E293B] border-[#F59E0B] shadow-[0_0_24px_rgba(245,158,11,0.15)]"
          : "bg-[#090D16] border-[#334155] hover:border-[#06B6D4]/70 hover:bg-[#1E293B]/70"
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className={`w-10 h-10 rounded-md font-display font-bold text-xs flex items-center justify-center shrink-0 border transition-colors ${
            isSelected
              ? "bg-[#F59E0B] text-[#090D16] border-[#F59E0B]"
              : "bg-[#111827] text-[#F8FAFC] border-[#334155] group-hover:border-[#06B6D4]/60"
          }`}
        >
          {getTargetInitials(target)}
        </div>
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-[#F8FAFC] truncate">
              {target.user_name ?? target.user_id}
            </span>
            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#111827] text-[#F59E0B] border border-[#334155]">
              {target.user_id}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#94A3B8] font-mono">
            <span className="inline-flex items-center gap-1 truncate">
              <Phone className="w-3 h-3 text-[#06B6D4] shrink-0" />
              {resolvePhoneDisplay(target)}
            </span>
            {target.deviceInfo?.model && (
              <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                <Smartphone className="w-3 h-3 text-[#94A3B8] shrink-0" />
                {target.deviceInfo.model}
              </span>
            )}
            <span className="inline-flex items-center gap-1 truncate">
              <MapPin className="w-3 h-3 text-[#06B6D4] shrink-0" />
              {target.location?.label ?? "Lokasi belum terpetakan"}
            </span>
          </div>
        </div>
      </div>

      <div className="shrink-0 flex flex-col items-end gap-1">
        {isSelected ? (
          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#F59E0B] text-[#090D16]">
            Simpul Terpilih
          </span>
        ) : (
          <span className="text-[11px] font-medium text-[#94A3B8] group-hover:text-[#06B6D4] transition-colors">
            Pilih
          </span>
        )}
        {battery !== undefined && (
          <span className="text-[10px] font-mono text-[#94A3B8]">Daya {battery}%</span>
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
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUserItem[]>([]);

  // C&C Command History state (GET /api/admin/commands)
  const [adminCommands, setAdminCommands] = useState<CommandRecord[]>([]);
  const [commandsLoading, setCommandsLoading] = useState<boolean>(false);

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

  const refreshCommands = useCallback(async () => {
    if (!selectedUser) return;
    setCommandsLoading(true);
    try {
      const cmds = await fetchAdminCommands(apiBaseUrl, selectedUser);
      setAdminCommands(cmds);
    } catch {
      // ignore optional command history errors during background sync
    } finally {
      setCommandsLoading(false);
    }
  }, [apiBaseUrl, selectedUser]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setStatusBanner(null);
    try {
      const res = await fetchMonitoringLogsWithLatency(apiBaseUrl, { limit: 500 });
      setLogs(res.logs);
      const [threadsRes, cmdsRes, usersRes] = await Promise.allSettled([
        fetchChatThreads(apiBaseUrl, selectedUser ?? undefined),
        selectedUser ? fetchAdminCommands(apiBaseUrl, selectedUser) : Promise.resolve([]),
        fetchRegisteredUsers(apiBaseUrl),
      ]);
      if (threadsRes.status === "fulfilled") setLiveThreads(threadsRes.value);
      if (cmdsRes.status === "fulfilled") setAdminCommands(cmdsRes.value);
      if (usersRes.status === "fulfilled") setRegisteredUsers(usersRes.value);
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

    fetchAdminCommands(apiBaseUrl, selectedUser)
      .then((cmds) => {
        if (!cancelled) setAdminCommands(cmds);
      })
      .catch(() => {
        // ignore if empty
      });

    fetchRegisteredUsers(apiBaseUrl)
      .then((users) => {
        if (!cancelled) setRegisteredUsers(users);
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
      phoneNumber:
        fromTargets?.deviceInfo?.phoneNumber ??
        fromTargets?.phoneNumber ??
        latestWithDev?.deviceInfo?.phoneNumber,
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
      const peerFromUsers = registeredUsers.find(
        (u) => u.user_id !== selectedUser && threadChatId.includes(u.user_id)
      )?.user_id;
      const receiverId =
        threadMessages.find((m) => m.sender_id && m.sender_id !== selectedUser)?.sender_id ??
        peerFromUsers ??
        registeredUsers.find((u) => u.user_id !== selectedUser)?.user_id ??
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
      const idLabel = res.command_id !== undefined ? ` (ID #${res.command_id})` : "";
      setStatusBanner({
        type: "ok",
        text: `${res.message || `Command ${action} terkirim.`}${idLabel}`,
      });
      await refreshCommands();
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
    {
      id: "commands",
      label:
        adminCommands.length > 0
          ? `Command Panel (${adminCommands.filter((c) => c.status === "PENDING").length || adminCommands.length})`
          : "Command Panel",
      icon: <Terminal className="w-4 h-4" />,
    },
  ];

  const settingsModal = settingsOpen && (
    <div className="fixed inset-0 z-50 bg-[#090D16]/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#111827] rounded-md border border-[#334155] shadow-2xl max-w-lg w-full p-6 space-y-5 text-[#F8FAFC]">
        <div className="flex items-center justify-between border-b border-[#334155] pb-3.5">
          <div className="flex items-center gap-2.5">
            <Settings className="w-4 h-4 text-[#06B6D4]" />
            <h2 className="font-display text-base font-bold text-[#F8FAFC]">
              Pengaturan Sistem WISANGGENI
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            aria-label="Tutup pengaturan"
            className="p-1.5 rounded-md hover:bg-[#1E293B] text-[#94A3B8] hover:text-[#F8FAFC] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[#94A3B8]">
            Auto-Polling Interval Telemetri
          </label>
          <select
            value={pollIntervalSec}
            onChange={(e) => {
              const val = Number(e.target.value);
              setPollIntervalSec(val);
              persistConfig({ pollIntervalSec: val });
            }}
            className="w-full px-3 py-2.5 rounded-md border border-[#334155] text-sm bg-[#090D16] text-[#F8FAFC] focus:outline-none focus:border-[#06B6D4]"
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
            className="px-4 py-2 rounded-md border border-[#334155] bg-[#1E293B] hover:bg-[#334155] text-xs font-semibold text-[#F8FAFC] transition-colors"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={() => {
              if (selectedUser) loadData();
              setSettingsOpen(false);
            }}
            className="px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#F59E0B]/90 text-[#090D16] text-xs font-bold transition-colors"
          >
            Simpan &amp; Muat Ulang
          </button>
        </div>
      </div>
    </div>
  );

  const threadModal = threadChatId && (
    <div className="fixed inset-0 z-50 bg-[#090D16]/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#111827] rounded-md border border-[#334155] shadow-2xl max-w-2xl w-full flex flex-col max-h-[85vh] text-[#F8FAFC]">
        <div className="px-5 py-4 border-b border-[#334155] flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#06B6D4] font-semibold">
              Saluran Percakapan Terpantau
            </span>
            <h3 className="font-display text-sm font-bold text-[#F8FAFC]">{threadChatId}</h3>
          </div>
          <button
            type="button"
            onClick={() => setThreadChatId(null)}
            aria-label="Tutup percakapan"
            className="p-1.5 rounded-md hover:bg-[#1E293B] text-[#94A3B8] hover:text-[#F8FAFC]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#090D16]">
          {threadLoading ? (
            <p className="text-xs text-[#94A3B8] text-center py-8">Memuat percakapan...</p>
          ) : threadMessages.length === 0 ? (
            <p className="text-xs text-[#94A3B8] text-center py-8">
              Tidak ada pesan tercatat pada saluran ini.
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
                    className={`max-w-[80%] rounded-md px-4 py-2.5 text-xs space-y-1 border ${
                      isSelectedSender
                        ? "bg-[#1E293B] border-[#F59E0B]/60 text-[#F8FAFC]"
                        : "bg-[#111827] border-[#334155] text-[#F8FAFC]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-[10px] font-semibold text-[#94A3B8]">
                      <span className={isSelectedSender ? "text-[#F59E0B]" : "text-[#06B6D4]"}>
                        {m.user_name ?? m.sender_id ?? m.user_id}
                      </span>
                      <span className="font-mono">{m.timestamp.slice(11, 19)}Z</span>
                    </div>
                    <p className="text-sm leading-snug text-[#F8FAFC]">{m.message}</p>
                    {m.location && (
                      <p className="text-[10px] font-mono text-[#06B6D4] flex items-center gap-1 pt-0.5">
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
          className="p-3.5 border-t border-[#334155] bg-[#111827] flex items-center gap-2 rounded-b-md"
        >
          <input
            type="text"
            value={threadReplyText}
            onChange={(e) => setThreadReplyText(e.target.value)}
            placeholder="Kirim instruksi atau pesan ke saluran ini..."
            className="flex-1 px-3.5 py-2 rounded-md border border-[#334155] bg-[#090D16] text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#06B6D4]"
          />
          <button
            type="submit"
            disabled={sendingReply || !threadReplyText.trim()}
            className="px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#F59E0B]/90 text-[#090D16] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" /> Kirim
          </button>
        </form>
      </div>
    </div>
  );

  // =========================================================================
  // STAGE 1: HALAMAN DEPAN WISANGGENI (Tanpa Header, Search-First Database)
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
      <div className="relative min-h-screen bg-[#090D16] text-[#F8FAFC] flex flex-col overflow-hidden">
        {settingsModal}

        {/* Latar jaringan taktis Obsidian Void + kisi garis baja & pendaran tipis */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 opacity-40"
          style={{
            backgroundImage:
              "radial-gradient(circle at 50% 18%, rgba(6, 182, 212, 0.08), transparent 52%), radial-gradient(circle at 50% 24%, rgba(245, 158, 11, 0.07), transparent 45%), linear-gradient(to right, rgba(51, 65, 85, 0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(51, 65, 85, 0.22) 1px, transparent 1px)",
            backgroundSize: "100% 100%, 100% 100%, 44px 44px, 44px 44px",
          }}
        />

        {/* Tombol pengaturan ringkas mengambang di pojok kanan atas (tanpa header bar) */}
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-20">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="px-3.5 py-2 rounded-md bg-[#111827]/90 hover:bg-[#1E293B] backdrop-blur-md border border-[#334155] text-[#F8FAFC] text-xs font-semibold flex items-center gap-2 transition-colors"
          >
            <Settings className="w-3.5 h-3.5 text-[#06B6D4]" />
            <span>Pengaturan</span>
          </button>
        </div>

        <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12 sm:px-6">
          <div className="w-full max-w-2xl space-y-6">
            {/* Identitas Resmi WISANGGENI */}
            <div className="flex flex-col items-center space-y-3">
              <WisanggeniWordmark markSize={84} />
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#111827] border border-[#334155] text-[11px] font-mono text-[#94A3B8]">
                <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
                <span>
                  {targetsLoading && !isSearching
                    ? "Memverifikasi basis data simpul..."
                    : `${targetsTotal.toLocaleString("id-ID")} Simpul Target Terdaftar`}
                </span>
                <span className="text-[#334155]">•</span>
                <span className="text-[#06B6D4]">Intelligence Beyond Illusion</span>
              </div>
            </div>

            {statusBanner && (
              <div
                className={`p-3.5 rounded-md border text-xs flex items-center gap-2.5 ${
                  statusBanner.type === "ok"
                    ? "bg-[#111827] border-[#10B981] text-[#10B981]"
                    : "bg-[#111827] border-[#EF4444] text-[#EF4444]"
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{statusBanner.text}</span>
              </div>
            )}

            {/* Konsol Pencarian Target WISANGGENI */}
            <div className="bg-[#111827] border border-[#334155] rounded-md shadow-2xl overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#334155] bg-[#090D16]/60">
                <div className="relative flex items-center group">
                  <Search className="w-4 h-4 text-[#94A3B8] group-focus-within:text-[#06B6D4] transition-colors absolute left-4 pointer-events-none" />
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
                    placeholder="Cari simpul target berdasarkan nama, UID, atau nomor HP..."
                    aria-label="Cari target di basis data"
                    className="w-full pl-11 pr-20 py-3.5 rounded-md bg-[#090D16] border border-[#334155] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#06B6D4] transition-colors"
                  />
                  <div className="absolute right-3 flex items-center gap-1.5">
                    {targetsLoading && isSearching && (
                      <RefreshCw className="w-4 h-4 text-[#06B6D4] animate-spin" />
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
                        className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Zona Hasil Pencarian / Riwayat Simpul Terakhir */}
              <div className="p-4 sm:p-5 space-y-3">
                {isSearching ? (
                  <>
                    <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                      <span className="font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#06B6D4]" />
                        {targetsLoading
                          ? "Memindai basis data simpul..."
                          : `Hasil Pencarian (${searchTotal.toLocaleString("id-ID")} cocok)`}
                      </span>
                      {searchTotal > TARGET_SEARCH_PAGE_SIZE && (
                        <span className="font-mono text-[11px] text-[#06B6D4]">
                          Halaman {targetPage} / {totalSearchPages}
                        </span>
                      )}
                    </div>

                    {!targetsLoading && apiTargets.length === 0 ? (
                      <div className="py-8 px-4 rounded-md bg-[#090D16] border border-[#334155] text-center space-y-1.5">
                        <p className="font-display text-sm font-semibold text-[#F8FAFC]">
                          Simpul target tidak ditemukan
                        </p>
                        <p className="text-xs text-[#94A3B8]">
                          Tidak ada entitas yang cocok dengan{" "}
                          <span className="text-[#F59E0B] font-mono">
                            &ldquo;{trimmedQuery}&rdquo;
                          </span>
                          . Periksa kembali nama, UID, atau nomor telepon.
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
                          className="px-3 py-1.5 rounded-md bg-[#090D16] border border-[#334155] hover:bg-[#1E293B] text-xs font-semibold text-[#F8FAFC] disabled:opacity-40 inline-flex items-center gap-1"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
                        </button>
                        <button
                          type="button"
                          disabled={targetPage >= totalSearchPages || targetsLoading}
                          onClick={() => setTargetPage((p) => Math.min(totalSearchPages, p + 1))}
                          className="px-3 py-1.5 rounded-md bg-[#090D16] border border-[#334155] hover:bg-[#1E293B] text-xs font-semibold text-[#F8FAFC] disabled:opacity-40 inline-flex items-center gap-1"
                        >
                          Berikutnya <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#F59E0B]" /> Simpul Terakhir Dipantau
                      </span>
                      {recentTargets.length > 0 && (
                        <button
                          type="button"
                          onClick={clearRecentTargets}
                          className="text-[11px] text-[#94A3B8] hover:text-[#F8FAFC] transition-colors"
                        >
                          Bersihkan riwayat
                        </button>
                      )}
                    </div>

                    {recentTargets.length === 0 ? (
                      <div className="p-5 rounded-md bg-[#090D16] border border-dashed border-[#334155] space-y-3">
                        <p className="text-xs text-[#94A3B8] leading-relaxed">
                          Masukkan kata kunci pada bilah pencarian untuk memetakan simpul target
                          dari basis data. Simpul yang pernah dibuka akan tercatat di sini untuk
                          akses cepat.
                        </p>
                        <div className="flex flex-wrap gap-2 text-[11px] font-mono text-[#94A3B8]">
                          <span className="px-2.5 py-1 rounded bg-[#111827] border border-[#334155]">
                            Nama Entitas
                          </span>
                          <span className="px-2.5 py-1 rounded bg-[#111827] border border-[#334155]">
                            UID Simpul
                          </span>
                          <span className="px-2.5 py-1 rounded bg-[#111827] border border-[#334155]">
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

              {/* Footer Kesiapan Simpul & Aksi Masuk Pusat Kendali */}
              <div className="px-4 py-4 sm:px-5 bg-[#090D16]/85 border-t border-[#334155] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                {selectedPreviewTarget ? (
                  <div className="min-w-0 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-md bg-[#10B981]/15 border border-[#10B981]/40 text-[#10B981] flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                        {selectedPreviewTarget.user_name ?? selectedPreviewTarget.user_id}{" "}
                        <span className="font-mono text-[#F59E0B] font-normal">
                          ({selectedPreviewTarget.user_id})
                        </span>
                      </p>
                      <p className="text-[11px] font-mono text-[#94A3B8] truncate">
                        {selectedPreviewTarget.deviceInfo?.model ??
                          resolvePhoneDisplay(selectedPreviewTarget)}{" "}
                        • {selectedPreviewTarget.location?.label ?? "Lokasi belum terpetakan"}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#94A3B8]">
                    Pilih salah satu simpul target untuk membuka Pusat Kendali.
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
                  className="shrink-0 px-5 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#F59E0B]/90 text-[#090D16] font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:bg-[#1E293B] disabled:text-[#94A3B8] disabled:border disabled:border-[#334155] disabled:cursor-not-allowed"
                >
                  <span>Masuk Pusat Kendali</span>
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
  // STAGE 2: WISANGGENI COMMAND CENTER — DARK-FIRST TACTICAL UI
  // =========================================================================
  const deviceQ = deviceSearch.trim().toLowerCase();

  return (
    <div className="min-h-screen bg-[#090D16] text-[#F8FAFC] flex flex-col">
      {settingsModal}
      {threadModal}

      <header className="bg-[#111827] text-[#F8FAFC] border-b border-[#334155] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex items-center gap-2 pr-3.5 border-r border-[#334155] shrink-0">
              <WisanggeniMark size={34} />
              <div className="hidden sm:block leading-none">
                <span className="font-display text-xs font-bold tracking-[0.15em] text-[#F8FAFC] block">
                  WISANGGENI
                </span>
                <span className="text-[9px] font-mono text-[#06B6D4] uppercase tracking-wider">
                  Command Center
                </span>
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-sm font-bold text-[#F8FAFC] truncate">
                  {selectedTarget?.name ?? selectedUser}
                </span>
                <span className="text-[11px] font-mono text-[#F59E0B]">({selectedUser})</span>
                <span
                  className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold border ${
                    selectedTarget?.appState === "FOREGROUND"
                      ? "bg-[#10B981]/15 text-[#10B981] border-[#10B981]/40"
                      : "bg-[#1E293B] text-[#94A3B8] border-[#334155]"
                  }`}
                >
                  {selectedTarget?.appState ?? "ACTIVE"}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono text-[#94A3B8]">
                <span>{selectedTarget?.model ?? "-"}</span>
                <span className="text-[#334155]">•</span>
                <span>{selectedTarget?.phoneNumber ?? "-"}</span>
                <span className="text-[#334155]">•</span>
                <span>
                  {selectedTarget?.locationLabel ?? "-"} (Daya{" "}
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
                setThreadChatId(null);
                setAdminCommands([]);
                setLiveThreads([]);
                setLogs([]);
                setStatusBanner(null);
              }}
              className="px-3 py-1.5 rounded-md bg-[#1E293B] hover:bg-[#334155] text-[#F8FAFC] text-xs font-semibold border border-[#334155] flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#06B6D4]" /> Ganti Simpul
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="px-3 py-1.5 rounded-md bg-[#1E293B] hover:bg-[#334155] text-[#F8FAFC] text-xs font-semibold border border-[#334155] flex items-center gap-1.5 transition-colors"
            >
              <Settings className="w-3.5 h-3.5 text-[#06B6D4]" />
              Pengaturan
            </button>
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="px-3 py-1.5 rounded-md bg-[#F59E0B] hover:bg-[#F59E0B]/90 text-[#090D16] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Sinkronkan
            </button>
          </div>
        </div>

        <div className="bg-[#090D16] border-t border-[#334155]">
          <nav className="max-w-7xl mx-auto px-4 md:px-6 flex items-center gap-1 overflow-x-auto">
            {navTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2.5 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? "border-[#06B6D4] text-[#06B6D4] bg-[#111827]"
                    : "border-transparent text-[#94A3B8] hover:text-[#F8FAFC]"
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
            className={`p-3.5 rounded-md border text-xs flex items-center gap-2 ${
              statusBanner.type === "ok"
                ? "bg-[#111827] border-[#10B981] text-[#10B981]"
                : "bg-[#111827] border-[#EF4444] text-[#EF4444]"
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
              <div className="bg-[#111827] rounded-md border border-[#334155] p-4">
                <p className="text-[11px] text-[#94A3B8] font-semibold uppercase tracking-wider">
                  Total Log Telemetri
                </p>
                <p className="font-mono text-2xl font-bold mt-1 text-[#F8FAFC]">
                  {filteredLogs.length}
                </p>
              </div>
              <div className="bg-[#111827] rounded-md border border-[#334155] p-4">
                <p className="text-[11px] text-[#94A3B8] font-semibold uppercase tracking-wider">
                  Rekaman Pesan Chat
                </p>
                <p className="font-mono text-2xl font-bold mt-1 text-[#06B6D4]">
                  {chatLogs.length}
                </p>
              </div>
              <div className="bg-[#111827] rounded-md border border-[#334155] p-4">
                <p className="text-[11px] text-[#94A3B8] font-semibold uppercase tracking-wider">
                  Bukti Media Terekam
                </p>
                <p className="font-mono text-2xl font-bold mt-1 text-[#F59E0B]">
                  {mediaLogs.length}
                </p>
              </div>
            </div>

            <div className="bg-[#111827] rounded-md border border-[#334155] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#334155] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={feedSearch}
                      onChange={(e) => {
                        setFeedSearch(e.target.value);
                        setFeedPage(1);
                      }}
                      placeholder="Saring log..."
                      className="pl-8 pr-3 py-1.5 rounded-md border border-[#334155] text-xs w-48 bg-[#090D16] text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#06B6D4]"
                    />
                  </div>
                  <select
                    value={eventFilter}
                    onChange={(e) => {
                      setEventFilter(e.target.value as TelemetryEventType | "ALL");
                      setFeedPage(1);
                    }}
                    className="px-2.5 py-1.5 rounded-md border border-[#334155] text-xs bg-[#090D16] text-[#F8FAFC] focus:outline-none focus:border-[#06B6D4]"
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
                    className="px-2.5 py-1.5 rounded-md border border-[#334155] text-xs bg-[#090D16] text-[#F8FAFC] focus:outline-none focus:border-[#06B6D4]"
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
                    className="px-2.5 py-1.5 rounded-md border border-[#334155] bg-[#1E293B] hover:bg-[#334155] text-xs font-semibold text-[#F8FAFC] flex items-center gap-1 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-[#06B6D4]" /> CSV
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
                    className="px-2.5 py-1.5 rounded-md border border-[#334155] bg-[#1E293B] hover:bg-[#334155] text-xs font-semibold text-[#F8FAFC] flex items-center gap-1 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-[#06B6D4]" /> JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleExportManifest}
                    className="px-2.5 py-1.5 rounded-md bg-[#10B981]/15 hover:bg-[#10B981]/25 border border-[#10B981]/50 text-[#10B981] text-xs font-semibold flex items-center gap-1 transition-colors"
                    title="Ekspor bukti dengan hash kriptografis SHA-256"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> SHA-256 Manifest
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#334155]">
                {paginatedFeedLogs.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#94A3B8]">
                    Belum ada log tercatat untuk filter ini.
                  </div>
                ) : (
                  paginatedFeedLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-4 space-y-2 hover:bg-[#1E293B]/50 transition-colors"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-[#090D16] border border-[#334155] text-[#F59E0B] font-mono font-bold text-[10px]">
                            {log.type}
                          </span>
                          <span className="font-semibold text-[#F8FAFC]">
                            {log.user_name ?? log.user_id}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[#94A3B8]">
                          {new Date(log.timestamp).toISOString()}
                        </span>
                      </div>

                      {log.message && (
                        <p className="text-sm text-[#F8FAFC] bg-[#090D16] p-2.5 rounded-md border border-[#334155]">
                          {log.message}
                        </p>
                      )}
                      {log.state && (
                        <p className="text-xs font-mono text-[#06B6D4]">
                          App State: <strong>{log.state}</strong>
                        </p>
                      )}
                      {log.clipboardText && (
                        <p className="text-xs font-mono bg-[#090D16] text-[#F59E0B] p-2 rounded-md border border-[#F59E0B]/40">
                          Clipboard: {log.clipboardText}
                        </p>
                      )}
                      {log.notification && (
                        <p className="text-xs bg-[#090D16] text-[#F8FAFC] p-2.5 rounded-md border border-[#06B6D4]/40">
                          <strong className="text-[#06B6D4]">
                            [{log.notification.appName ?? "Notif"}]
                          </strong>{" "}
                          {log.notification.title}: {log.notification.text}
                        </p>
                      )}
                      {log.geofence && (
                        <p className="text-xs font-mono bg-[#090D16] text-[#10B981] p-2 rounded-md border border-[#10B981]/40">
                          Geofence: {log.geofence.zoneName ?? "-"} • Status:{" "}
                          <strong>{log.geofence.status ?? "-"}</strong> (
                          {log.geofence.distanceKm ?? 0} km)
                        </p>
                      )}
                      {log.securityAlert && (
                        <p className="text-xs font-mono bg-[#090D16] text-[#EF4444] p-2 rounded-md border border-[#EF4444]/50">
                          Security Alert ({log.securityAlert.alertType ?? "CHECK"}):{" "}
                          {log.securityAlert.details ?? "-"}
                        </p>
                      )}
                      {log.deviceInfo && (
                        <p className="text-[11px] font-mono text-[#94A3B8]">
                          {log.deviceInfo.model ?? "-"} • {log.deviceInfo.phoneNumber ?? "-"} •
                          Daya: {log.deviceInfo.batteryLevel ?? "-"}% •{" "}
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
                <div className="px-5 py-3 border-t border-[#334155] flex items-center justify-between text-xs text-[#94A3B8] bg-[#090D16]">
                  <span className="font-mono">
                    Halaman {safeFeedPage} / {totalFeedPages} ({filteredLogs.length} log)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safeFeedPage <= 1}
                      onClick={() => setFeedPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 rounded-md border border-[#334155] bg-[#111827] hover:bg-[#1E293B] text-[#F8FAFC] disabled:opacity-40 flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" /> Prev
                    </button>
                    <button
                      type="button"
                      disabled={safeFeedPage >= totalFeedPages}
                      onClick={() => setFeedPage((p) => Math.min(totalFeedPages, p + 1))}
                      className="px-2.5 py-1 rounded-md border border-[#334155] bg-[#111827] hover:bg-[#1E293B] text-[#F8FAFC] disabled:opacity-40 flex items-center gap-1"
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
              <div className="bg-[#111827] rounded-md border border-[#334155] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#F8FAFC] flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#EF4444]" /> Perimeter Geofence (
                    {geofenceHits.length} titik di dalam zona)
                  </span>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#94A3B8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={watchZoneEnabled}
                      onChange={(e) => setWatchZoneEnabled(e.target.checked)}
                      className="accent-[#06B6D4]"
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
                    className="px-2.5 py-1.5 rounded-md border border-[#334155] bg-[#090D16] text-[#F8FAFC]"
                  >
                    <option value="Zona Pantau Jakarta Pusat">Jakarta Pusat</option>
                    <option value="Zona Pantau Bandung">Bandung</option>
                    <option value="Zona Pantau Surabaya">Surabaya</option>
                    <option value="Zona Pantau Yogyakarta">Yogyakarta</option>
                  </select>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#94A3B8]">Radius (km):</span>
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
                      className="w-16 px-2 py-1 rounded-md border border-[#334155] bg-[#090D16] text-[#F8FAFC] font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-[#111827] rounded-md border border-[#334155] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#F8FAFC] flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#F59E0B]" /> Korelasi Kedekatan Spasial (&le;
                    20km, &le; 2 jam)
                  </span>
                  <span className="text-xs font-mono font-bold text-[#F59E0B]">
                    {coLocationMatches.length} deteksi
                  </span>
                </div>
                {coLocationMatches.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">
                    Belum terindikasi entitas lain yang berdekatan dengan {selectedUser}.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-20 overflow-y-auto">
                    {coLocationMatches.map((m, idx) => (
                      <div
                        key={idx}
                        className="px-2.5 py-1.5 rounded-md bg-[#090D16] border border-[#F59E0B]/40 text-[11px] font-mono text-[#F59E0B]"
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

            {(liveThreads.length > 0 ||
              registeredUsers.some((u) => u.user_id !== selectedUser)) && (
              <div className="bg-[#111827] rounded-md border border-[#334155] p-4 space-y-3">
                {liveThreads.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="font-display text-xs font-bold text-[#F8FAFC] flex items-center gap-1.5">
                      <MessageSquare className="w-4 h-4 text-[#06B6D4]" /> Saluran Percakapan Aktif
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {liveThreads.map((th) => (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() => openChatThread(th.id)}
                          className="px-3 py-2 rounded-md bg-[#090D16] hover:bg-[#1E293B] border border-[#334155] hover:border-[#06B6D4] text-left text-xs space-y-0.5 transition-colors"
                        >
                          <div className="font-mono font-bold text-[#06B6D4]">{th.id}</div>
                          <div className="text-[11px] text-[#94A3B8] truncate max-w-xs">
                            {th.lastMessage}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {registeredUsers.some((u) => u.user_id !== selectedUser) && (
                  <div className="space-y-2">
                    <h3 className="font-display text-xs font-bold text-[#F8FAFC] flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#F59E0B]" /> Kontak Terdaftar (Buka / Mulai
                      Saluran)
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {registeredUsers
                        .filter((u) => u.user_id !== selectedUser)
                        .map((peer) => {
                          const directChatId = `chat_${[selectedUser, peer.user_id].sort().join("_")}`;
                          return (
                            <button
                              key={peer.user_id}
                              type="button"
                              onClick={() => openChatThread(directChatId)}
                              className="px-3 py-2 rounded-md bg-[#090D16] hover:bg-[#1E293B] border border-[#334155] hover:border-[#F59E0B] text-left text-xs space-y-0.5 transition-colors"
                            >
                              <div className="font-semibold text-[#F8FAFC]">
                                {peer.user_name ?? peer.user_id}{" "}
                                <span className="font-mono text-[10px] text-[#F59E0B]">
                                  ({peer.user_id})
                                </span>
                              </div>
                              <div className="font-mono text-[10px] text-[#94A3B8]">
                                {resolvePhoneDisplay(peer)}
                              </div>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="bg-[#111827] rounded-md border border-[#334155] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#334155] flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#06B6D4]" />
                <h2 className="font-display text-sm font-bold text-[#F8FAFC]">
                  Riwayat Percakapan &amp; Koordinat Lokasi
                </h2>
              </div>
              <div className="divide-y divide-[#334155]">
                {chatLogs.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#94A3B8]">
                    Tidak ada pesan chat tercatat untuk target ini.
                  </div>
                ) : (
                  chatLogs.map((c) => (
                    <div key={c.id} className="p-4 space-y-2 hover:bg-[#1E293B]/40">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#F8FAFC]">
                          {c.user_name ?? c.sender_id} → {c.receiver_id ?? "-"}
                        </span>
                        <div className="flex items-center gap-2">
                          {c.chat_id && (
                            <button
                              type="button"
                              onClick={() => openChatThread(c.chat_id!)}
                              className="px-2.5 py-1 rounded-md bg-[#1E293B] hover:bg-[#334155] border border-[#334155] text-[#06B6D4] font-semibold text-[11px]"
                            >
                              Buka Saluran ({c.chat_id})
                            </button>
                          )}
                          <span className="font-mono text-[11px] text-[#94A3B8]">
                            {c.timestamp}
                          </span>
                        </div>
                      </div>
                      <p className="text-sm text-[#F8FAFC] bg-[#090D16] p-3 rounded-md border border-[#334155]">
                        {c.message}
                      </p>
                      <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-[#94A3B8]">
                        {c.deviceInfo?.phoneNumber && (
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3 text-[#10B981]" />
                            {c.deviceInfo.phoneNumber}
                          </span>
                        )}
                        {c.deviceInfo?.model && (
                          <span className="flex items-center gap-1">
                            <Smartphone className="w-3 h-3 text-[#06B6D4]" />
                            {c.deviceInfo.model}
                          </span>
                        )}
                        {c.location && (
                          <span className="flex items-center gap-1 text-[#F59E0B] font-semibold">
                            <MapPin className="w-3 h-3 text-[#F59E0B]" />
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
              <div className="col-span-full bg-[#111827] rounded-md border border-[#334155] p-8 text-center text-sm text-[#94A3B8]">
                Belum ada media snapshot atau rekaman audio tercatat untuk target ini.
              </div>
            ) : (
              mediaLogs.map((m) => (
                <div
                  key={m.id}
                  className="bg-[#111827] rounded-md border border-[#334155] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#F8FAFC] flex items-center gap-1.5">
                      {m.type === "SNAPSHOT" ? (
                        <Camera className="w-4 h-4 text-[#F59E0B]" />
                      ) : (
                        <Mic className="w-4 h-4 text-[#06B6D4]" />
                      )}
                      {m.type} — {m.user_name ?? m.user_id}
                    </span>
                    <span className="font-mono text-[#94A3B8]">{m.timestamp}</span>
                  </div>

                  {m.type === "SNAPSHOT" && m.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={resolveMediaUrl(apiBaseUrl, m.imageUrl)}
                      alt={`Snapshot ${m.user_id}`}
                      className="w-full h-56 object-cover rounded-md border border-[#334155] bg-[#090D16]"
                    />
                  )}

                  {m.type === "AUDIO" && m.audioUrl && (
                    <div className="p-3 rounded-md bg-[#090D16] border border-[#334155] space-y-2">
                      <p className="text-xs font-mono text-[#94A3B8] truncate">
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
                    className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                      deviceSubTab === t.id
                        ? "bg-[#1E293B] text-[#F59E0B] border-[#F59E0B]"
                        : "bg-[#111827] text-[#94A3B8] border-[#334155] hover:bg-[#1E293B] hover:text-[#F8FAFC]"
                    }`}
                  >
                    {t.icon} {t.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={deviceSearch}
                  onChange={(e) => setDeviceSearch(e.target.value)}
                  placeholder="Cari parameter perangkat..."
                  className="pl-8 pr-3 py-2 rounded-md border border-[#334155] text-xs bg-[#090D16] text-[#F8FAFC] placeholder:text-[#94A3B8]/60 w-56 focus:outline-none focus:border-[#06B6D4]"
                />
              </div>
            </div>

            <div className="bg-[#111827] rounded-md border border-[#334155] p-5">
              {deviceSubTab === "contacts" && (
                <div className="space-y-2">
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC] mb-3">
                    Buku Kontak Tersinkronisasi
                  </h3>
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
                        className="p-2.5 rounded-md bg-[#090D16] border border-[#334155] flex justify-between text-xs"
                      >
                        <span className="font-semibold text-[#F8FAFC]">{c.name}</span>
                        <span className="font-mono text-[#06B6D4]">{c.phone}</span>
                      </div>
                    ))}
                </div>
              )}

              {deviceSubTab === "apps" && (
                <div className="space-y-2">
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC] mb-3">
                    Daftar Aplikasi Terinstal
                  </h3>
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
                        className="p-2.5 rounded-md bg-[#090D16] border border-[#334155] flex justify-between text-xs"
                      >
                        <span className="font-semibold text-[#F8FAFC]">
                          {a.appName} <span className="text-[#94A3B8]">v{a.version}</span>
                        </span>
                        <span className="font-mono text-[#94A3B8]">{a.packageName}</span>
                      </div>
                    ))}
                </div>
              )}

              {deviceSubTab === "calls" && (
                <div className="space-y-2">
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC] mb-3">
                    Riwayat Panggilan
                  </h3>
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
                        className="p-2.5 rounded-md bg-[#090D16] border border-[#334155] flex justify-between text-xs"
                      >
                        <span className="text-[#F8FAFC]">
                          <strong>{c.name ?? c.number}</strong>{" "}
                          <span className="text-[#06B6D4]">({c.type})</span>
                        </span>
                        <span className="font-mono text-[#94A3B8]">
                          {c.durationSec}s • {c.timestamp}
                        </span>
                      </div>
                    ))}
                </div>
              )}

              {deviceSubTab === "sms" && (
                <div className="space-y-2">
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC] mb-3">
                    Kotak Masuk SMS
                  </h3>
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
                        className="p-3 rounded-md bg-[#090D16] border border-[#334155] space-y-1 text-xs"
                      >
                        <div className="flex justify-between font-bold text-[#F8FAFC]">
                          <span className="text-[#06B6D4]">{s.sender}</span>
                          <span className="font-mono font-normal text-[#94A3B8]">
                            {s.timestamp}
                          </span>
                        </div>
                        <p className="text-[#F8FAFC]">{s.body}</p>
                      </div>
                    ))}
                </div>
              )}

              {deviceSubTab === "clipboard" && (
                <div className="space-y-2">
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC] mb-3">
                    Log Clipboard
                  </h3>
                  {targetAllLogs
                    .filter(
                      (l) =>
                        l.type === "CLIPBOARD" &&
                        (!deviceQ || (l.clipboardText ?? "").toLowerCase().includes(deviceQ))
                    )
                    .map((l) => (
                      <div
                        key={l.id}
                        className="p-3 rounded-md bg-[#090D16] border border-[#F59E0B]/40 text-xs font-mono text-[#F59E0B]"
                      >
                        {l.clipboardText}
                      </div>
                    ))}
                </div>
              )}

              {deviceSubTab === "notifications" && (
                <div className="space-y-2">
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC] mb-3">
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
                        className="p-3 rounded-md bg-[#090D16] border border-[#06B6D4]/40 text-xs space-y-1"
                      >
                        <div className="flex justify-between font-bold text-[#F8FAFC]">
                          <span className="text-[#06B6D4]">
                            {l.notification?.appName ?? "App"} — {l.notification?.title}
                          </span>
                          <span className="font-mono font-normal text-[#94A3B8]">
                            {l.timestamp}
                          </span>
                        </div>
                        <p className="text-[#F8FAFC]">{l.notification?.text}</p>
                      </div>
                    ))}
                </div>
              )}

              {deviceSubTab === "security" && (
                <div className="space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC] mb-2">
                    Laporan Keamanan (`SECURITY_ALERT`) &amp; Geofence (`GEOFENCE`)
                  </h3>
                  {targetAllLogs
                    .filter((l) => l.type === "SECURITY_ALERT" || l.type === "GEOFENCE")
                    .map((l) => (
                      <div
                        key={l.id}
                        className="p-3 rounded-md bg-[#090D16] border border-[#334155] text-xs space-y-1"
                      >
                        <div className="flex justify-between font-bold text-[#F8FAFC]">
                          <span>{l.type}</span>
                          <span className="font-mono font-normal text-[#94A3B8]">
                            {l.timestamp}
                          </span>
                        </div>
                        {l.securityAlert && (
                          <p className="font-mono text-[#EF4444]">
                            {l.securityAlert.alertType} • Emulator:{" "}
                            {String(Boolean(l.securityAlert.isEmulator))} • Root:{" "}
                            {String(Boolean(l.securityAlert.isRooted))} •{" "}
                            {l.securityAlert.details ?? ""}
                          </p>
                        )}
                        {l.geofence && (
                          <p className="font-mono text-[#10B981]">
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
                        className="p-4 rounded-md bg-[#090D16] border border-[#334155] text-xs space-y-1 text-[#94A3B8]"
                      >
                        <p className="font-display font-bold text-[#F8FAFC]">Informasi SIM</p>
                        <p>
                          Operator:{" "}
                          <span className="text-[#F8FAFC]">
                            {l.simInfo?.carrier} ({l.simInfo?.countryIso})
                          </span>
                        </p>
                        <p>
                          Nomor:{" "}
                          <span className="font-mono text-[#06B6D4]">{l.simInfo?.phoneNumber}</span>
                        </p>
                        <p>
                          Status:{" "}
                          <span className="font-mono text-[#10B981]">{l.simInfo?.simState}</span>
                        </p>
                      </div>
                    ))}
                  {targetAllLogs
                    .filter((l) => l.type === "WIFI_INFO" && l.wifiInfo)
                    .map((l) => (
                      <div
                        key={l.id}
                        className="p-4 rounded-md bg-[#090D16] border border-[#334155] text-xs space-y-1 text-[#94A3B8]"
                      >
                        <p className="font-display font-bold text-[#F8FAFC]">Koneksi Wi-Fi</p>
                        <p>
                          SSID: <span className="font-mono text-[#06B6D4]">{l.wifiInfo?.ssid}</span>
                        </p>
                        <p>
                          BSSID:{" "}
                          <span className="font-mono text-[#F8FAFC]">{l.wifiInfo?.bssid}</span>
                        </p>
                        <p>
                          RSSI:{" "}
                          <span className="font-mono text-[#F59E0B]">{l.wifiInfo?.rssi} dBm</span>
                        </p>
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
            <div className="bg-[#111827] rounded-md border border-[#334155] p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-sm font-bold text-[#F8FAFC]">
                  Pusat Kendali Perintah Jarak Jauh (Simpul: {selectedUser})
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Kirim instruksi operasional secara langsung ke perangkat target yang sedang aktif.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {ADMIN_COMMANDS.map((cmd) => (
                <div
                  key={cmd.action}
                  className="bg-[#111827] rounded-md border border-[#334155] p-5 flex flex-col justify-between gap-4 hover:border-[#06B6D4]/50 transition-colors"
                >
                  <div className="space-y-1">
                    <p className="font-display font-bold text-sm text-[#F8FAFC]">{cmd.label}</p>
                    <p className="text-[11px] font-mono text-[#06B6D4]">{cmd.action}</p>
                    <p className="text-xs text-[#94A3B8]">{cmd.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCommand(cmd.action, cmd.dangerous)}
                    className={`w-full py-2.5 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                      cmd.dangerous
                        ? "bg-[#EF4444] hover:bg-[#EF4444]/90 text-[#F8FAFC]"
                        : "bg-[#1E293B] hover:bg-[#F59E0B] text-[#F8FAFC] hover:text-[#090D16] border border-[#334155] hover:border-[#F59E0B]"
                    }`}
                  >
                    <Send className="w-3.5 h-3.5" /> Eksekusi {cmd.label}
                  </button>
                </div>
              ))}
            </div>

            <div className="bg-[#111827] rounded-md border border-[#334155] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#334155] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                    Antrean &amp; Status Eksekusi Perintah
                  </h3>
                  <p className="text-xs text-[#94A3B8]">
                    Pelacakan status pengiriman perintah ke simpul target (PENDING → DELIVERED →
                    EXECUTED / FAILED).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={refreshCommands}
                  disabled={commandsLoading}
                  className="px-3 py-1.5 rounded-md bg-[#1E293B] hover:bg-[#334155] border border-[#334155] text-xs font-semibold text-[#F8FAFC] flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-[#06B6D4] ${commandsLoading ? "animate-spin" : ""}`}
                  />
                  Perbarui Status
                </button>
              </div>

              {adminCommands.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#94A3B8]">
                  Belum ada riwayat perintah yang diantrekan untuk simpul {selectedUser}.
                </div>
              ) : (
                <div className="divide-y divide-[#334155]">
                  {adminCommands.map((rec, idx) => {
                    const cmdId = rec.command_id ?? rec.id ?? idx + 1;
                    const badgeClass =
                      COMMAND_STATUS_BADGE[rec.status] ??
                      "bg-[#1E293B] text-[#94A3B8] border-[#334155]";
                    return (
                      <div
                        key={String(cmdId)}
                        className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs hover:bg-[#1E293B]/40"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[#94A3B8]">#{cmdId}</span>
                            <span className="font-mono font-bold text-[#06B6D4]">{rec.action}</span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full border font-mono text-[10px] font-bold ${badgeClass}`}
                            >
                              {rec.status}
                            </span>
                          </div>
                          {rec.error_message && (
                            <p className="font-mono text-[11px] text-[#EF4444]">
                              Error: {rec.error_message}
                            </p>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-[#94A3B8] flex flex-col sm:items-end gap-0.5">
                          <span>Dibuat: {rec.created_at}</span>
                          {rec.executed_at && (
                            <span className="text-[#10B981]">Selesai: {rec.executed_at}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
