import type { TelemetryLogEntry } from "./types";

function makeHudSnapshotSvg(
  targetId: string,
  label: string,
  coords: string,
  time: string,
  accent: string
): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='640' height='360' viewBox='0 0 640 360'>
    <defs>
      <linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>
        <stop offset='0%' stop-color='#020617'/>
        <stop offset='100%' stop-color='#0f172a'/>
      </linearGradient>
    </defs>
    <rect width='640' height='360' fill='url(#g)'/>
    <rect x='20' y='20' width='600' height='320' fill='none' stroke='${accent}' stroke-width='1.5' stroke-dasharray='8 6' opacity='0.6'/>
    <line x1='320' y1='130' x2='320' y2='230' stroke='${accent}' stroke-width='1.5' opacity='0.7'/>
    <line x1='270' y1='180' x2='370' y2='180' stroke='${accent}' stroke-width='1.5' opacity='0.7'/>
    <circle cx='320' cy='180' r='36' fill='none' stroke='${accent}' stroke-width='1.5' opacity='0.7'/>
    <text x='36' y='52' fill='${accent}' font-family='monospace' font-size='14' font-weight='bold'>REC • CAM-FRONT [DEMO]</text>
    <text x='36' y='74' fill='#cbd5e1' font-family='monospace' font-size='12'>TARGET: ${targetId} | ${label}</text>
    <text x='36' y='318' fill='#94a3b8' font-family='monospace' font-size='12'>GPS: ${coords}</text>
    <text x='430' y='318' fill='#94a3b8' font-family='monospace' font-size='12'>${time}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// Minimal valid PCM WAV (440Hz short lab tone, 0.35s) so <audio controls> plays cleanly in Demo Preview
const DEMO_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

export const MOCK_TELEMETRY_LOGS: TelemetryLogEntry[] = [
  {
    id: "log-001",
    type: "CHAT",
    user_id: "target_01",
    user_name: "Andi Pratama",
    chat_id: "chat_ops_alpha",
    sender_id: "target_01",
    receiver_id: "target_02",
    message: "Posisi sudah sampai di titik kumpul Jakarta Pusat, lanjut koordinasi tim.",
    timestamp: "2026-12-02T08:15:00Z",
    location: { latitude: -6.2088, longitude: 106.8456, label: "Jakarta Pusat", accuracy: 6 },
    deviceInfo: {
      model: "Samsung Galaxy S24 Ultra (SM-S928B)",
      brand: "Samsung",
      osVersion: "Android 15",
      phoneNumber: "+62 811-0001-001",
      batteryLevel: 88,
      networkType: "5G",
    },
  },
  {
    id: "log-002",
    type: "CHAT",
    user_id: "target_02",
    user_name: "Budi Santoso",
    chat_id: "chat_ops_alpha",
    sender_id: "target_02",
    receiver_id: "target_01",
    message: "Siap diterima, saya masih bergerak dari area Bandung menuju tol Cipularang.",
    timestamp: "2026-12-02T08:16:30Z",
    location: { latitude: -6.9175, longitude: 107.6191, label: "Bandung", accuracy: 11 },
    deviceInfo: {
      model: "Xiaomi 14 Pro (23116PN5BC)",
      brand: "Xiaomi",
      osVersion: "Android 14",
      phoneNumber: "+62 812-0002-002",
      batteryLevel: 74,
      networkType: "4G LTE",
    },
  },
  {
    id: "log-003",
    type: "CHAT",
    user_id: "target_03",
    user_name: "Citra Dewi",
    chat_id: "chat_ops_bravo",
    sender_id: "target_03",
    receiver_id: "target_04",
    message: "Monitoring area pelabuhan Surabaya aman, dokumen manifest sudah diunduh.",
    timestamp: "2026-12-02T08:17:15Z",
    location: { latitude: -7.2575, longitude: 112.7521, label: "Surabaya", accuracy: 9 },
    deviceInfo: {
      model: "Apple iPhone 15 Pro",
      brand: "Apple",
      osVersion: "iOS 18.2",
      phoneNumber: "+62 813-0003-003",
      batteryLevel: 91,
      networkType: "WiFi",
    },
  },
  {
    id: "log-004",
    type: "CHAT",
    user_id: "target_04",
    user_name: "Dimas Saputra",
    chat_id: "chat_ops_bravo",
    sender_id: "target_04",
    receiver_id: "target_03",
    message: "Copy, tim Yogyakarta standby di posko pusat.",
    timestamp: "2026-12-02T08:18:05Z",
    location: { latitude: -7.7956, longitude: 110.3695, label: "Yogyakarta", accuracy: 7 },
    deviceInfo: {
      model: "Google Pixel 8 Pro",
      brand: "Google",
      osVersion: "Android 15",
      phoneNumber: "+62 815-0004-004",
      batteryLevel: 63,
      networkType: "5G",
    },
  },
  {
    id: "log-005",
    type: "HEARTBEAT",
    user_id: "target_01",
    user_name: "Andi Pratama",
    timestamp: "2026-12-02T08:19:00Z",
    location: { latitude: -6.1751, longitude: 106.865, label: "Jakarta Timur", accuracy: 8 },
    deviceInfo: {
      model: "Samsung Galaxy S24 Ultra (SM-S928B)",
      phoneNumber: "+62 811-0001-001",
      batteryLevel: 85,
      networkType: "WiFi",
    },
  },
  {
    id: "log-006",
    type: "HEARTBEAT",
    user_id: "target_02",
    user_name: "Budi Santoso",
    timestamp: "2026-12-02T08:19:20Z",
    location: { latitude: -6.5971, longitude: 106.806, label: "Bogor", accuracy: 14 },
    deviceInfo: {
      model: "Xiaomi 14 Pro (23116PN5BC)",
      phoneNumber: "+62 812-0002-002",
      batteryLevel: 71,
      networkType: "4G LTE",
    },
  },
  {
    id: "log-007",
    type: "LIFECYCLE",
    user_id: "target_01",
    user_name: "Andi Pratama",
    state: "FOREGROUND",
    timestamp: "2026-12-02T08:19:45Z",
  },
  {
    id: "log-008",
    type: "LIFECYCLE",
    user_id: "target_03",
    user_name: "Citra Dewi",
    state: "BACKGROUND",
    timestamp: "2026-12-02T08:20:00Z",
  },
  {
    id: "log-009",
    type: "CLIPBOARD",
    user_id: "target_01",
    user_name: "Andi Pratama",
    clipboardText: "https://internal-research.example/briefing-q4?token=demo-only",
    timestamp: "2026-12-02T08:20:20Z",
  },
  {
    id: "log-010",
    type: "CLIPBOARD",
    user_id: "target_03",
    user_name: "Citra Dewi",
    clipboardText: "OTP-884920 (Verifikasi Portal Logistik)",
    timestamp: "2026-12-02T08:20:45Z",
  },
  {
    id: "log-011",
    type: "CONTACTS",
    user_id: "target_01",
    user_name: "Andi Pratama",
    timestamp: "2026-12-02T08:21:00Z",
    contacts: [
      { name: "Budi Santoso", phone: "+62 812-0002-002" },
      { name: "Citra Dewi (Surabaya)", phone: "+62 813-0003-003" },
      { name: "Dimas Saputra (Jogja)", phone: "+62 815-0004-004" },
      { name: "Posko Lab Jakarta", phone: "+62 21-555-0199" },
    ],
  },
  {
    id: "log-012",
    type: "INSTALLED_APPS",
    user_id: "target_01",
    user_name: "Andi Pratama",
    timestamp: "2026-12-02T08:21:30Z",
    apps: [
      { appName: "Research Chat", packageName: "com.sundawa.researchchat", version: "1.2.0" },
      { appName: "WhatsApp", packageName: "com.whatsapp", version: "2.26.4" },
      { appName: "Telegram", packageName: "org.telegram.messenger", version: "11.3.1" },
      { appName: "Signal", packageName: "org.thoughtcrime.securesms", version: "7.18.2" },
    ],
  },
  {
    id: "log-013",
    type: "CALL_LOGS",
    user_id: "target_01",
    user_name: "Andi Pratama",
    timestamp: "2026-12-02T08:22:00Z",
    callLogs: [
      {
        number: "+62 812-0002-002",
        name: "Budi Santoso",
        type: "OUTGOING",
        durationSec: 142,
        timestamp: "2026-12-02T07:55:00Z",
      },
      {
        number: "+62 813-0003-003",
        name: "Citra Dewi (Surabaya)",
        type: "INCOMING",
        durationSec: 85,
        timestamp: "2026-12-02T08:02:00Z",
      },
      {
        number: "+62 815-0004-004",
        name: "Dimas Saputra",
        type: "MISSED",
        durationSec: 0,
        timestamp: "2026-12-02T08:10:00Z",
      },
    ],
  },
  {
    id: "log-014",
    type: "SMS_INBOX",
    user_id: "target_02",
    user_name: "Budi Santoso",
    timestamp: "2026-12-02T08:22:15Z",
    smsList: [
      {
        sender: "TELKOMSEL",
        body: "Paket Data 5G Anda aktif hingga 30 Des 2026.",
        timestamp: "2026-12-02T07:40:00Z",
      },
      {
        sender: "+62 811-0001-001",
        body: "Jangan lupa bawa perangkat cadangan ke posko.",
        timestamp: "2026-12-02T08:12:00Z",
      },
    ],
  },
  {
    id: "log-015",
    type: "SIM_INFO",
    user_id: "target_01",
    user_name: "Andi Pratama",
    timestamp: "2026-12-02T08:22:30Z",
    simInfo: {
      carrier: "Telkomsel",
      countryIso: "ID",
      phoneNumber: "+62 811-0001-001",
      simState: "READY",
    },
  },
  {
    id: "log-016",
    type: "WIFI_INFO",
    user_id: "target_01",
    user_name: "Andi Pratama",
    timestamp: "2026-12-02T08:22:45Z",
    wifiInfo: {
      ssid: "LAB-INTERNAL-5G",
      bssid: "00:11:22:33:44:55",
      rssi: -49,
    },
  },
  {
    id: "log-017",
    type: "SNAPSHOT",
    user_id: "target_01",
    user_name: "Andi Pratama",
    timestamp: "2026-12-02T08:23:00Z",
    imageUrl: makeHudSnapshotSvg(
      "target_01",
      "Andi Pratama • Galaxy S24",
      "-6.2088, 106.8456",
      "08:23:00Z",
      "#f59e0b"
    ),
  },
  {
    id: "log-018",
    type: "SNAPSHOT",
    user_id: "target_03",
    user_name: "Citra Dewi",
    timestamp: "2026-12-02T08:23:30Z",
    imageUrl: makeHudSnapshotSvg(
      "target_03",
      "Citra Dewi • iPhone 15 Pro",
      "-7.2575, 112.7521",
      "08:23:30Z",
      "#38bdf8"
    ),
  },
  {
    id: "log-019",
    type: "AUDIO",
    user_id: "target_01",
    user_name: "Andi Pratama",
    timestamp: "2026-12-02T08:24:00Z",
    audioUrl: DEMO_WAV_DATA_URI,
  },
  {
    id: "log-020",
    type: "AUDIO",
    user_id: "target_02",
    user_name: "Budi Santoso",
    timestamp: "2026-12-02T08:24:30Z",
    audioUrl: DEMO_WAV_DATA_URI,
  },
  {
    id: "log-021",
    type: "GEOFENCE",
    user_id: "target_01",
    user_name: "Andi Pratama",
    timestamp: "2026-12-02T08:25:00Z",
    location: { latitude: -6.2088, longitude: 106.8456, label: "Jakarta Pusat" },
    geofence: {
      zoneName: "Zona Pantau Jakarta Pusat",
      status: "ENTER",
      distanceKm: 0.4,
    },
  },
  {
    id: "log-022",
    type: "SECURITY_ALERT",
    user_id: "target_01",
    user_name: "Andi Pratama",
    timestamp: "2026-12-02T08:25:30Z",
    securityAlert: {
      alertType: "ANTI_ANALYSIS_CHECK",
      isEmulator: false,
      isRooted: false,
      debuggerAttached: false,
      details: "Perangkat fisik terverifikasi bersih dari debugger/emulator.",
    },
  },
  {
    id: "log-023",
    type: "NOTIFICATION_INTERCEPTION",
    user_id: "target_01",
    user_name: "Andi Pratama",
    timestamp: "2026-12-02T08:26:00Z",
    notification: {
      appName: "WhatsApp",
      packageName: "com.whatsapp",
      title: "Grup Operasional",
      text: "Jadwal briefing dipindahkan ke pukul 14.00 WIB.",
    },
  },
];
