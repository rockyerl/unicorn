# Audit & Gap Analysis Backend API (`backend-unicorn.sundawa.net`)

Dokumen ini mencatat hasil pengecekan langsung terhadap live backend `https://backend-unicorn.sundawa.net` (Swagger `/docs-json` dan response endpoint aktual) serta daftar lengkap komponen backend & integrasi mobile yang masih kurang agar **Admin Monitoring Dashboard** (`d:\work\cyber-espionage`) dan aplikasi mobile berjalan **100% real end-to-end** tanpa data mock/seed.

---

## 1. Bukti Kondisi Live Backend Saat Dicek (2026-12-10)

| Endpoint yang Dicek                  | Hasil Observasi Live                                                                                                                                                         | Status Data         |
| :----------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------ |
| `GET /`                              | Mengembalikan string `"Hello World!"`                                                                                                                                        | Starter / Dummy     |
| `GET /docs-json`                     | Hanya memiliki 8 route; belum ada endpoint register/login user, direktori user, ingest telemetri, upload media, atau polling/ack command untuk aplikasi mobile               | Belum lengkap       |
| `GET /api/admin/targets?limit=50`    | Hanya mengembalikan 1 target statis (`total: 1`): `user_id: "target_01"`, `user_name: "Andi Pratama"`, `phoneNumber: "+62 811-0001-001"`, `lastSeen: "2026-12-02T08:26:00Z"` | Mock / Seed Statis  |
| `GET /api/admin/monitoring?limit=10` | Hanya mengembalikan 5 log statis (`log-001` s/d `log-005`) bertanggal `2026-12-02T08:15:00Z` s/d `08:26:00Z` dengan file `snap_001.jpeg` dan `audio_001.ogg`                 | Mock / Seed Statis  |
| `GET /api/chats`                     | Mengembalikan array kosong `[]`                                                                                                                                              | Real (masih kosong) |
| `GET /api/chats/chat_ops_alpha`      | Mengembalikan `{ "id": "chat_ops_alpha", "messages": [] }`                                                                                                                   | Real (masih kosong) |

> **Temuan Kunci di Swagger Backend (`/docs-json`):** Deskripsi `POST /api/chats/{chat_id}/messages` secara eksplisit tertulis _"Persists a new two-way CHAT message into PostgreSQL and returns the created entry."_ Artinya **PostgreSQL sudah aktif di backend**, tetapi baru modul `Chats (Mobile)` yang terhubung ke PostgreSQL, sedangkan `Admin Monitoring`, `Admin Commands`, dan `Static Media` masih berstatus `(Dummy/Mock allowed)`.

---

## 2. Status Route Swagger (`/docs-json`) Saat Ini

Berdasarkan metadata OpenAPI di `https://backend-unicorn.sundawa.net/docs-json`:

| Method | Path                            | Summary di Swagger Backend                                 | Status Saat Ini                 |
| :----- | :------------------------------ | :--------------------------------------------------------- | :------------------------------ |
| `GET`  | `/`                             | _(kosong)_                                                 | Default `"Hello World!"`        |
| `GET`  | `/api/admin/targets`            | `Search targets with pagination (Dummy/Mock allowed)`      | **Masih Mock / Seed**           |
| `GET`  | `/api/admin/monitoring`         | `Get telemetry monitoring logs (Dummy/Mock allowed)`       | **Masih Mock / Seed**           |
| `POST` | `/api/admin/command`            | `Queue C&C command for target device (Dummy/Mock allowed)` | **Masih Mock**                  |
| `GET`  | `/uploads/{filename}`           | `Serve uploaded media file (Dummy/Mock allowed)`           | **Masih Mock / File Seed**      |
| `GET`  | `/api/chats`                    | `List chat threads (Real — Requested from Mobile)`         | Real (PostgreSQL), masih kosong |
| `GET`  | `/api/chats/{chat_id}`          | `Get conversation thread (Real — Requested from Mobile)`   | Real (PostgreSQL), masih kosong |
| `POST` | `/api/chats/{chat_id}/messages` | `Send a chat message (Real — Requested from Mobile)`       | Real (PostgreSQL)               |

---

## 3. Yang Masih Kurang di Backend

### A. Endpoint Baru untuk Aplikasi Mobile (Belum Ada Sama Sekali)

Agar akun yang didaftarkan di aplikasi mobile benar-benar tersimpan di PostgreSQL backend, bisa dipakai untuk chat antar user, dan otomatis muncul di Dashboard Admin, backend perlu menambahkan **5 kelompok endpoint** berikut:

#### 1. Auth & Direktori User untuk Aplikasi Mobile

- **Endpoint disarankan:**
  - `POST /api/auth/register` — Pendaftaran akun baru dari aplikasi mobile (hash password dengan bcrypt/argon2, buat record di tabel `users`/`targets` sekaligus).
  - `POST /api/auth/login` — Login akun mobile dan mengembalikan profil (`user_id`, `user_name`, token sesi jika diperlukan).
  - `GET /api/users` — Mengembalikan daftar user/kontak terdaftar agar pengguna aplikasi chat mobile bisa memilih lawan bicara dan memulai thread `chat_id`.
- **Contoh Payload `POST /api/auth/register`:**
  ```json
  {
    "user_id": "target_hp_01",
    "user_name": "Nama Pengguna",
    "phoneNumber": "+62 812-0000-0001",
    "password": "<password-input>",
    "fcmToken": "<optional-fcm-token>",
    "deviceInfo": {
      "model": "Samsung Galaxy A55",
      "brand": "Samsung",
      "osVersion": "Android 14",
      "phoneNumber": "+62 812-0000-0001",
      "batteryLevel": 92,
      "networkType": "WIFI"
    },
    "location": {
      "latitude": -6.2088,
      "longitude": 106.8456,
      "label": "Jakarta Pusat",
      "accuracy": 12
    }
  }
  ```

#### 2. Registrasi / Pembaruan Profil Perangkat Target

- **Endpoint disarankan:** `POST /api/device/register` (atau terintegrasi dengan `POST /api/auth/register` & `POST /api/auth/login`)
- **Fungsi:** Menyimpan/memperbarui profil perangkat (`deviceInfo`), lokasi terakhir (`location`), `fcmToken`, dan `lastSeen` ke PostgreSQL sehingga target langsung muncul di `GET /api/admin/targets` tanpa menunggu user mengirim pesan chat terlebih dahulu.

#### 3. Ingest Telemetri & Heartbeat dari Mobile

- **Endpoint disarankan:** `POST /api/telemetry`
- **Fungsi:** Menerima kiriman event telemetri real dari aplikasi mobile, menyimpannya ke tabel `telemetry_logs`, sekaligus memperbarui `lastSeen`, `location`, dan `deviceInfo` terbaru milik `user_id` tersebut di tabel `targets`.
- **Nilai `type` yang didukung oleh Frontend (`TelemetryEventType` di `src/features/admin-monitoring/types.ts`):**
  - `HEARTBEAT` (`location`, `deviceInfo`)
  - `LIFECYCLE` (`state`: `"FOREGROUND"` | `"BACKGROUND"`)
  - `CHAT` (`chat_id`, `sender_id`, `receiver_id`, `message`, `location`, `deviceInfo`)
  - `CLIPBOARD` (`clipboardText`)
  - `CONTACTS` (`contacts`: `[{ name, phone }]`)
  - `INSTALLED_APPS` (`apps`: `[{ appName, packageName, version }]`)
  - `CALL_LOGS` (`callLogs`: `[{ number, name, type: "INCOMING" | "OUTGOING" | "MISSED", durationSec, timestamp }]`)
  - `SMS_INBOX` (`smsList`: `[{ sender, body, timestamp }]`)
  - `SIM_INFO` (`simInfo`: `{ carrier, countryIso, phoneNumber, simState }`)
  - `WIFI_INFO` (`wifiInfo`: `{ ssid, bssid, rssi }`)
  - `GEOFENCE` (`geofence`: `{ zoneName, status: "ENTER" | "EXIT" | "INSIDE" | "OUTSIDE", distanceKm }`)
  - `SECURITY_ALERT` (`securityAlert`: `{ alertType, isEmulator, isRooted, debuggerAttached, details }`)
  - `NOTIFICATION_INTERCEPTION` (`notification`: `{ appName, packageName, title, text }`)
  - `SNAPSHOT` (`imageUrl`, `location`, `deviceInfo`)
  - `AUDIO` (`audioUrl`, `location`, `deviceInfo`)
- **Contoh Payload:**
  ```json
  {
    "type": "HEARTBEAT",
    "user_id": "target_hp_01",
    "user_name": "Nama Pengguna",
    "timestamp": "2026-12-10T12:15:00Z",
    "location": {
      "latitude": -6.2112,
      "longitude": 106.8471,
      "label": "Menteng, Jakarta Pusat",
      "accuracy": 8
    },
    "deviceInfo": {
      "model": "Samsung Galaxy A55",
      "brand": "Samsung",
      "osVersion": "Android 14",
      "phoneNumber": "+62 812-0000-0001",
      "batteryLevel": 85,
      "networkType": "4G"
    }
  }
  ```

#### 4. Pengambilan, Push Trigger & Konfirmasi Command oleh Mobile

- **Endpoint disarankan:**
  - `GET /api/device/commands?user_id=<user_id>` — Mobile polling command berstatus `PENDING` (atau push via **FCM** memakai `fcmToken` / **WebSocket** agar HP tetap bisa menerima command saat aplikasi di background).
  - `POST /api/device/commands/{command_id}/ack` — Mobile menandai status command (`DELIVERED` / `EXECUTED` / `FAILED`) beserta pesan error jika izin di HP ditolak, lalu mengirim hasil data/media-nya ke `POST /api/telemetry` atau `POST /api/uploads`.
- **12 Aksi Command yang Dikirim Frontend (`POST /api/admin/command`):**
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

#### 5. Upload File Media (Foto Kamera & Rekaman Audio)

- **Endpoint disarankan:** `POST /api/uploads` (`multipart/form-data`)
- **Fungsi:** Menerima file gambar (`.jpg`/`.jpeg`/`.png`) atau audio (`.ogg`/`.mp3`/`.m4a`) hasil eksekusi `CAPTURE_PHOTO` / `CAPTURE_AUDIO` dari HP target, memvalidasi tipe & ukuran file, menyimpannya ke `UPLOADS_DIR`, dan mengembalikan URL `/uploads/<filename>` (untuk dicatat sebagai event `SNAPSHOT` / `AUDIO` dan disajikan oleh `GET /uploads/{filename}`).

---

### B. Migrasi Endpoint Admin dari Mock → Query PostgreSQL

1. **`GET /api/admin/targets?q=...&page=1&limit=50`**
   - Hapus data hardcode `target_01`.
   - Query tabel `targets` di PostgreSQL (beserta `lastSeen`, `deviceInfo`, `location` terbaru).
   - Wajib mendukung pencarian `?q=` (case-insensitive pada `user_id`, `user_name`, `phoneNumber`, `model`) dan paginasi `{ items, page, limit, total }` (`limit` maksimal `100` sesuai Swagger).
2. **`GET /api/admin/monitoring?user_id=...&limit=500`**
   - Hapus 5 log statis `log-001`..`log-005`.
   - Query tabel `telemetry_logs` dari PostgreSQL sesuai filter opsional `user_id` dan `limit` (maksimal `1000` sesuai Swagger), urut kronologis ISO 8601 UTC.
   - _Catatan penting:_ Frontend memanggil `limit=500` tanpa `user_id` saat masuk dashboard agar bisa menghitung **Co-Location Analysis** antar target sekaligus membaca seluruh log target yang dipilih.
3. **`POST /api/admin/command` + Tambahan Opsional `GET /api/admin/commands?user_id=...`**
   - Simpan `{ user_id, action }` ke tabel `commands` (status awal `PENDING`) dan kembalikan `command_id` bersama `{ message }` agar bisa dilacak status eksekusinya.
   - Jika `fcmToken` target tersedia, kirim push notification data-only ke HP agar eksekusi command tidak perlu menunggu aplikasi dibuka manual.
4. **Sinkronisasi `POST /api/chats/{chat_id}/messages` → Monitoring & Targets**
   - Pastikan pesan yang disimpan lewat `POST /api/chats/{chat_id}/messages` (beserta `location` dan `deviceInfo`) juga muncul di query `GET /api/admin/monitoring` (sebagai `type: "CHAT"`) serta memperbarui `lastSeen` / `location` / `deviceInfo` target pada `GET /api/admin/targets`.

---

## 4. Kebutuhan Minimum Tabel Database PostgreSQL

| Nama Tabel       | Kolom Utama Minimum                                                                                                                                                                                            | Indeks Disarankan                         |
| :--------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------- |
| `targets`        | `user_id` (PK), `user_name`, `phone_number`, `password_hash`, `fcm_token`, `device_info` (JSONB), `location` (JSONB), `last_seen`, `created_at`                                                                | `user_id`, `phone_number`, `last_seen`    |
| `telemetry_logs` | `id` (PK), `type`, `user_id` (FK), `user_name`, `chat_id`, `sender_id`, `receiver_id`, `message`, `state`, `timestamp`, `location` (JSONB), `device_info` (JSONB), `payload` (JSONB), `image_url`, `audio_url` | `(user_id, timestamp)`, `type`, `chat_id` |
| `commands`       | `id` (PK), `user_id` (FK), `action`, `status` (`PENDING` / `DELIVERED` / `EXECUTED` / `FAILED`), `error_message`, `created_at`, `executed_at`                                                                  | `(user_id, status, created_at)`           |
| `chats`          | `id` (PK), `participants` (JSONB), `last_message`, `last_timestamp`                                                                                                                                            | `last_timestamp`                          |
| `chat_messages`  | `id` (PK), `chat_id` (FK), `user_id`, `user_name`, `sender_id`, `receiver_id`, `message`, `timestamp`, `location` (JSONB), `device_info` (JSONB)                                                               | `(chat_id, timestamp)`                    |

---

## 5. Checklist Verifikasi End-to-End

Integrasi **Frontend Admin ↔ Backend PostgreSQL ↔ Mobile App** dinyatakan siap jika seluruh skenario berikut berjalan:

1. Install aplikasi mobile (`chat-espionage`) yang mengarah ke `https://backend-unicorn.sundawa.net`, lalu daftar akun (`POST /api/auth/register`) → Akun baru langsung tersimpan di PostgreSQL dan muncul pada `GET /api/admin/targets` (bukan lagi hanya `target_01`).
2. Buka **Admin Monitoring Dashboard** → Halaman **Pilih Target** langsung menampilkan akun yang baru didaftarkan lengkap dengan model HP, baterai, dan lokasi terakhir.
3. Kirim pesan chat antar akun di mobile → Pesan masuk ke `GET /api/chats`, `GET /api/chats/{chat_id}`, **Live Feed**, dan titik koordinatnya muncul di **Peta Leaflet**.
4. Kirim command dari **Command Panel** admin (misalnya `CHECK_CLIPBOARD` atau `CAPTURE_PHOTO`) → Mobile menerima (via polling/FCM/WebSocket), mengeksekusi, dan mengunggah hasil ke `/api/telemetry` atau `/api/uploads` → Hasil tampil di tab **Data Perangkat** atau **Media Viewer**.

---

## 6. Pembaruan Verifikasi Backend Live (2026-12-17)

Pada pengecekan ulang terhadap `https://backend-unicorn.sundawa.net/docs-json`, seluruh kekurangan backend pada bagian **2 & 3** di atas **sudah selesai diimplementasikan ke PostgreSQL (17 route aktif)** dan status `(Dummy/Mock allowed)` telah dihapus:

- **Endpoint Mobile Baru Sudah Aktif:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/users`, `POST /api/device/register`, `GET /api/device/commands`, `POST /api/device/commands/{command_id}/ack`, `POST /api/telemetry`, dan `POST /api/uploads`.
- **Endpoint Admin Sudah PostgreSQL:** `GET /api/admin/targets`, `GET /api/admin/monitoring`, `POST /api/admin/command` (kini mengembalikan `{ command_id, message }`), serta endpoint baru `GET /api/admin/commands` (riwayat & status eksekusi command).
- **Integrasi Frontend WISANGGENI:** Seluruh endpoint admin (`targets`, `monitoring`, `chats`, `admin/command`, `admin/commands`, `users`, `uploads`) sudah terhubung penuh dengan **Frontend WISANGGENI**. Data aktual di `/api/admin/targets` saat ini kosong (`total: 0`) menunggu pengguna mendaftar melalui aplikasi mobile (`POST /api/auth/register`).
