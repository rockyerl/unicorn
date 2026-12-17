# Spesifikasi Kebutuhan Backend API (Frontend Admin Monitoring)

Dokumen ini adalah kontrak API aktif yang digunakan oleh **Frontend Admin Monitoring Dashboard** (`d:\work\cyber-espionage`) yang sudah beroperasi dalam mode **100% Live API** (2-stage layout: **Pilih Target** → **Topbar Dashboard**).

> Untuk audit status backend live (`https://backend-unicorn.sundawa.net`) dan daftar endpoint mobile/PostgreSQL yang masih harus dilengkapi di sisi backend, lihat [BACKEND_GAP_REPORT.md](./BACKEND_GAP_REPORT.md).

---

## 1. Kebutuhan Umum Server Backend

1. **Akses & Proxy Frontend:**
   - Di browser, frontend memanggil backend melalui Next.js server-side proxy (`src/app/api/proxy/[...path]/route.ts`) menggunakan header `x-backend-url` (atau query `?_base=...` untuk media) agar bebas masalah CORS browser.
   - Meski demikian, CORS untuk origin frontend/mobile tetap disarankan aktif (`GET`, `POST`, `OPTIONS`, header `Content-Type`, `Accept`).
2. **Static Media Hosting:**
   - File snapshot kamera (`SNAPSHOT`) dan rekaman audio (`AUDIO`) harus dapat diakses via HTTP `GET /uploads/<filename>` dengan `Content-Type` yang sesuai. Frontend menggunakan `resolveMediaUrl()` untuk meresolusi path relatif `/uploads/...` maupun URL absolut `https://...`.
3. **Format Waktu:**
   - Seluruh field `timestamp` dan `lastSeen` wajib menggunakan format **ISO 8601 UTC** (contoh: `2026-12-02T08:15:00Z`) agar pengurutan kronologis untuk rute `Leaflet Polyline`, playback slider, dan thread chat akurat.

---

## 2. Daftar Endpoint yang Dipanggil Frontend (`src/features/admin-monitoring/api-client.ts`)

| Method | Endpoint                        | Tujuan di Frontend                                                                                                                                                    |
| :----- | :------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/admin/targets`            | Mengisi halaman **Pilih Target** (Stage 1) dengan pencarian `?q=` dan paginasi `?page=1&limit=8` (serta `limit=1` untuk total count).                                 |
| `GET`  | `/api/admin/monitoring`         | Mengambil log telemetri (`?limit=500`, opsional `user_id`) untuk KPI, **Live Feed**, **Chat & Peta Rute**, **Co-Location**, **Media Viewer**, dan **Data Perangkat**. |
| `GET`  | `/api/users`                    | Mengambil daftar pengguna terdaftar untuk membuka atau memulai saluran chat 2 arah antar target di tab **Chat & Peta**.                                               |
| `GET`  | `/api/chats`                    | Mengambil daftar thread chat aktif (`?user_id=...`) pada sub-daftar **Saluran Percakapan Aktif**.                                                                     |
| `GET`  | `/api/chats/{chat_id}`          | Mengambil riwayat percakapan 2 arah saat Admin membuka thread di tab **Chat & Peta**.                                                                                 |
| `POST` | `/api/chats/{chat_id}/messages` | Mengirim pesan chat dari panel admin ke thread `chat_id` terkait.                                                                                                     |
| `POST` | `/api/admin/command`            | Mengirim salah satu dari 12 perintah remote C&C dari **Command Panel** ke target terpilih (`{ command_id, message }`).                                                |
| `GET`  | `/api/admin/commands`           | Mengambil riwayat & status eksekusi perintah C&C dari PostgreSQL (`?user_id=...`) di **Command Panel**.                                                               |
| `GET`  | `/uploads/{filename}`           | Mengakses file gambar (`SNAPSHOT`) dan rekaman audio (`AUDIO`) pada **Media Viewer**.                                                                                 |

---

## 3. Kontrak Request & Response

### A. `GET /api/admin/targets`

Query parameter: `q` (opsional), `page` (default `1`), `limit` (default `20`, maks `100`; frontend mengirim `50`).

**Response (`200 OK`):**

```json
{
  "items": [
    {
      "user_id": "target_01",
      "user_name": "Andi Pratama",
      "lastSeen": "2026-12-02T08:26:00Z",
      "deviceInfo": {
        "model": "Samsung Galaxy S24 Ultra (SM-S928B)",
        "brand": "Samsung",
        "osVersion": "Android 15",
        "phoneNumber": "+62 811-0001-001",
        "batteryLevel": 86,
        "networkType": "5G"
      },
      "location": {
        "latitude": -6.2112,
        "longitude": 106.8471,
        "label": "Menteng, Jakarta Pusat",
        "accuracy": 8
      }
    }
  ],
  "page": 1,
  "limit": 50,
  "total": 1
}
```

---

### B. `GET /api/admin/monitoring`

Query parameter: `user_id` (opsional), `limit` (opsional, maks `1000`; frontend memanggil `?limit=500`). Mengembalikan **JSON Array** (`TelemetryLogEntry[]`).

#### Field Utama per Item

```json
{
  "id": "log-001",
  "type": "CHAT",
  "user_id": "target_01",
  "user_name": "Andi Pratama",
  "timestamp": "2026-12-02T08:15:00Z",
  "location": {
    "latitude": -6.2088,
    "longitude": 106.8456,
    "label": "Jakarta Pusat",
    "accuracy": 6
  },
  "deviceInfo": {
    "model": "Samsung Galaxy S24 Ultra (SM-S928B)",
    "brand": "Samsung",
    "osVersion": "Android 15",
    "phoneNumber": "+62 811-0001-001",
    "batteryLevel": 88,
    "networkType": "5G"
  }
}
```

#### Nilai `type` yang Didukung & Field Spesifiknya

| `type`                      | Field Tambahan Wajib / Opsional                                                                                                  | Dipakai di Tab                                  |
| :-------------------------- | :------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------- |
| `CHAT`                      | `chat_id`, `sender_id`, `receiver_id`, `message`, `location`, `deviceInfo`                                                       | Live Feed, Chat & Peta                          |
| `HEARTBEAT`                 | `location`, `deviceInfo` (baterai, jaringan, model, no HP)                                                                       | Topbar, Peta Polyline                           |
| `LIFECYCLE`                 | `state`: `"FOREGROUND"` atau `"BACKGROUND"`                                                                                      | Topbar, Live Feed                               |
| `CLIPBOARD`                 | `clipboardText`                                                                                                                  | Live Feed, Data Perangkat                       |
| `CONTACTS`                  | `contacts`: `[{ "name": "...", "phone": "..." }]`                                                                                | Data Perangkat (Kontak)                         |
| `INSTALLED_APPS`            | `apps`: `[{ "appName": "...", "packageName": "...", "version": "..." }]`                                                         | Data Perangkat (Aplikasi Terinstal)             |
| `CALL_LOGS`                 | `callLogs`: `[{ "number": "...", "name": "...", "type": "INCOMING\|OUTGOING\|MISSED", "durationSec": 120, "timestamp": "..." }]` | Data Perangkat (Call Logs)                      |
| `SMS_INBOX`                 | `smsList`: `[{ "sender": "...", "body": "...", "timestamp": "..." }]`                                                            | Data Perangkat (SMS Inbox)                      |
| `SIM_INFO`                  | `simInfo`: `{ "carrier": "...", "countryIso": "ID", "phoneNumber": "...", "simState": "READY" }`                                 | Data Perangkat (SIM & Wi-Fi)                    |
| `WIFI_INFO`                 | `wifiInfo`: `{ "ssid": "...", "bssid": "...", "rssi": -50 }`                                                                     | Data Perangkat (SIM & Wi-Fi)                    |
| `GEOFENCE`                  | `geofence`: `{ "zoneName": "...", "status": "ENTER\|EXIT\|INSIDE\|OUTSIDE", "distanceKm": 0.4 }`                                 | Live Feed, Data Perangkat (Keamanan & Geofence) |
| `SECURITY_ALERT`            | `securityAlert`: `{ "alertType": "...", "isEmulator": false, "isRooted": false, "debuggerAttached": false, "details": "..." }`   | Live Feed, Data Perangkat (Keamanan & Geofence) |
| `NOTIFICATION_INTERCEPTION` | `notification`: `{ "appName": "WhatsApp", "packageName": "...", "title": "...", "text": "..." }`                                 | Live Feed, Data Perangkat (Notifikasi)          |
| `SNAPSHOT`                  | `imageUrl`: `"/uploads/snap_001.jpg"`                                                                                            | Media Viewer                                    |
| `AUDIO`                     | `audioUrl`: `"/uploads/audio_001.ogg"`                                                                                           | Media Viewer                                    |

---

### C. `GET /api/chats`

Mengembalikan daftar ringkasan thread aktif (`ChatThreadSummary[]`), opsional difilter dengan `?user_id=...`.

**Response (`200 OK`):**

```json
[
  {
    "id": "chat_ops_alpha",
    "lastMessage": "Posisi sudah sampai di titik kumpul.",
    "lastTimestamp": "2026-12-02T08:15:00.000Z",
    "participants": ["target_01", "target_02"]
  }
]
```

---

### D. `GET /api/chats/{chat_id}`

Dipanggil saat Admin membuka **Conversation Thread**.

**Response (`200 OK`):**

```json
{
  "id": "chat_ops_alpha",
  "messages": [
    {
      "id": "log-001",
      "type": "CHAT",
      "user_id": "target_01",
      "user_name": "Andi Pratama",
      "chat_id": "chat_ops_alpha",
      "sender_id": "target_01",
      "receiver_id": "target_02",
      "message": "Posisi sudah sampai di titik kumpul.",
      "timestamp": "2026-12-02T08:15:00Z",
      "location": { "latitude": -6.2088, "longitude": 106.8456, "label": "Jakarta Pusat" }
    }
  ]
}
```

---

### E. `POST /api/chats/{chat_id}/messages`

Dipanggil saat mengirim pesan ke thread tertentu.

**Request Body (`application/json`):**

```json
{
  "user_id": "target_01",
  "user_name": "Andi Pratama",
  "sender_id": "admin",
  "receiver_id": "target_01",
  "message": "Lakukan check-in lokasi terbaru.",
  "timestamp": "2026-12-10T12:00:00.000Z"
}
```

_(Field wajib: `user_id`, `user_name`, `sender_id`, `receiver_id`, `message`; opsional: `timestamp`, `location`, `deviceInfo`.)_

---

### F. `POST /api/admin/command`

Dipanggil saat Admin menekan tombol perintah di **Command Panel**.

**Request Body (`application/json`):**

```json
{
  "user_id": "target_01",
  "action": "CAPTURE_PHOTO"
}
```

**Daftar 12 Nilai `action` yang Valid:**

- `CAPTURE_PHOTO`
- `CAPTURE_AUDIO`
- `SYNC_CONTACTS`
- `SYNC_APPS`
- `SYNC_CALL_LOGS`
- `SYNC_SMS`
- `CHECK_CLIPBOARD`
- `CHECK_SIM`
- `CHECK_WIFI`
- `CHECK_GEOFENCE`
- `CHECK_ANTI_ANALYSIS`
- `WIPE_DATA`

**Response (`200 OK`):**

```json
{
  "command_id": 1,
  "message": "Command CAPTURE_PHOTO queued for target_01"
}
```

---

### G. `GET /api/admin/commands` & `GET /api/users`

- `GET /api/admin/commands?user_id=target_01` mengembalikan array riwayat perintah dari PostgreSQL berurutan `created_at DESC` dengan status (`PENDING`, `DELIVERED`, `EXECUTED`, `FAILED`), `created_at`, `executed_at`, dan opsional `error_message`.
- `GET /api/users` mengembalikan daftar profil pengguna mobile yang terdaftar di PostgreSQL untuk memulai saluran percakapan `chat_{uidA}_{uidB}`.

---

## 4. Rekomendasi Skalabilitas Database

1. Tambahkan indeks database PostgreSQL pada kolom `(user_id, timestamp)`, `type`, dan `chat_id` di tabel telemetri, serta `last_seen` / `phone_number` pada tabel target.
2. Gunakan `GET /api/admin/targets?q=...&page=...&limit=...` langsung terhadap database agar halaman **Pilih Target** tetap ringan saat jumlah target mencapai puluhan ribu.
