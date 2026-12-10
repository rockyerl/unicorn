# Spesifikasi Kebutuhan Backend API (Untuk Frontend Admin Monitoring)

Dokumen ini adalah kontrak API terbaru yang dibutuhkan oleh **Frontend Admin Monitoring Dashboard** (`d:\work\cyber-espionage`) agar seluruh fitur UI (Target Picker, Live Feed, Rute & Playback Peta Leaflet, Thread Chat 2 Arah, Media Viewer, Data Perangkat, Watchlist, dan Command Panel) berjalan penuh dengan project Backend terpisah.

---

## 1. Kebutuhan Umum Server Backend

1. **CORS (Wajib):**
   - Karena frontend dan backend berada di project/port berbeda, backend wajib mengaktifkan header CORS untuk origin frontend (izinkan method `GET`, `POST`, `OPTIONS` serta header `Content-Type`, `Accept`).
2. **Static Media Hosting:**
   - File hasil upload snapshot kamera & rekaman audio harus dapat diakses via HTTP `GET` (contoh: `/uploads/<filename>`), sehingga frontend dapat menggabungkan `{BASE_URL}{imageUrl}` dan `{BASE_URL}{audioUrl}`.
3. **Format Waktu:**
   - Seluruh field `timestamp` wajib menggunakan format **ISO 8601 UTC** (contoh: `2026-12-02T08:15:00Z`) agar pengurutan kronologis untuk rute `Leaflet Polyline`, playback slider, dan thread chat akurat.

---

## 2. Daftar Endpoint yang Dipanggil Frontend

| Method | Endpoint                | Tujuan di Frontend                                                                                                          |
| :----- | :---------------------- | :-------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/admin/monitoring` | Mengambil daftar log telemetri, daftar target (`Target Picker`), KPI, Watchlist, Data Perangkat, Media, dan titik GPS Peta. |
| `GET`  | `/api/chats/{chat_id}`  | Mengambil riwayat percakapan 2 arah saat Admin menekan tombol **Lihat Thread (`chat_id`)** di tab **Chat & Peta**.          |
| `POST` | `/api/admin/command`    | Mengirim perintah C&C dari **Command Panel** ke antrean perangkat target.                                                   |
| `GET`  | `/uploads/{filename}`   | Mengakses file gambar (`SNAPSHOT`) dan file audio (`AUDIO`) di **Media Viewer**.                                            |

---

## 3. Kontrak Request & Response

### A. `GET /api/admin/monitoring`

Mengembalikan **JSON Array** (`TelemetryLogEntry[]`).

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

| `type`                      | Field Tambahan Wajib / Opsional                                                                                                  | Dipakai di Tab                                    |
| :-------------------------- | :------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------ |
| `CHAT`                      | `chat_id`, `sender_id`, `receiver_id`, `message`, `location`, `deviceInfo`                                                       | Live Feed, Chat & Peta, Watchlist                 |
| `HEARTBEAT`                 | `location`, `deviceInfo` (baterai, jaringan, model, no HP)                                                                       | Target Picker, Topbar, Peta Polyline              |
| `LIFECYCLE`                 | `state`: `"FOREGROUND"` atau `"BACKGROUND"`                                                                                      | Target Picker, Topbar, Live Feed                  |
| `CLIPBOARD`                 | `clipboardText`                                                                                                                  | Live Feed, Data Perangkat, Watchlist              |
| `CONTACTS`                  | `contacts`: `[{ "name": "...", "phone": "..." }]`                                                                                | Data Perangkat (Kontak)                           |
| `INSTALLED_APPS`            | `apps`: `[{ "appName": "...", "packageName": "...", "version": "..." }]`                                                         | Data Perangkat (Aplikasi Terinstal)               |
| `CALL_LOGS`                 | `callLogs`: `[{ "number": "...", "name": "...", "type": "INCOMING\|OUTGOING\|MISSED", "durationSec": 120, "timestamp": "..." }]` | Data Perangkat (Call Logs)                        |
| `SMS_INBOX`                 | `smsList`: `[{ "sender": "...", "body": "...", "timestamp": "..." }]`                                                            | Data Perangkat (SMS Inbox), Watchlist             |
| `SIM_INFO`                  | `simInfo`: `{ "carrier": "...", "countryIso": "ID", "phoneNumber": "...", "simState": "READY" }`                                 | Data Perangkat (SIM & Wi-Fi)                      |
| `WIFI_INFO`                 | `wifiInfo`: `{ "ssid": "...", "bssid": "...", "rssi": -50 }`                                                                     | Data Perangkat (SIM & Wi-Fi)                      |
| `GEOFENCE`                  | `geofence`: `{ "zoneName": "...", "status": "ENTER\|EXIT", "distanceKm": 0.4 }`                                                  | Live Feed, Data Perangkat (Keamanan & Geofence)   |
| `SECURITY_ALERT`            | `securityAlert`: `{ "alertType": "...", "isEmulator": false, "isRooted": false, "details": "..." }`                              | Live Feed, Data Perangkat (Keamanan & Geofence)   |
| `NOTIFICATION_INTERCEPTION` | `notification`: `{ "appName": "WhatsApp", "title": "...", "text": "..." }`                                                       | Live Feed, Data Perangkat (Notifikasi), Watchlist |
| `SNAPSHOT`                  | `imageUrl`: `"/uploads/snap_001.jpg"`                                                                                            | Media Viewer                                      |
| `AUDIO`                     | `audioUrl`: `"/uploads/audio_001.mp3"`                                                                                           | Media Viewer                                      |

> **Catatan Penting untuk Target Picker:** Pastikan perangkat target mengirim minimal `user_id`, `user_name`, `deviceInfo` (`model`, `phoneNumber`, `batteryLevel`), dan `location` pada event `CHAT` / `HEARTBEAT` agar profil target di halaman **Pilih Target** dan **Topbar** terisi lengkap.

---

### B. `GET /api/chats/{chat_id}`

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

### C. `POST /api/admin/command`

Dipanggil saat Admin menekan tombol perintah di **Command Panel**.

**Request Body (`application/json`):**

```json
{
  "user_id": "target_01",
  "action": "CAPTURE_PHOTO"
}
```

**Daftar Nilai `action` yang Valid:**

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
  "message": "Command CAPTURE_PHOTO queued for target_01"
}
```

---

## 4. Rekomendasi Skalabilitas (Puluhan Ribu Target)

Jika jumlah target dan log sudah sangat besar:

1. Tambahkan indeks database pada kolom `user_id`, `chat_id`, `type`, dan `timestamp`.
2. Ke depannya, endpoint `GET /api/admin/monitoring` dapat diperluas dengan query parameter opsional `?user_id=...&limit=100` serta endpoint khusus `GET /api/admin/targets?q=...&page=1&limit=20` agar payload jaringan tetap ringan.
