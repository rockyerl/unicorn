# SUNDAWA Admin Monitoring Dashboard (Frontend-Only)

Dashboard **Admin Monitoring & Telemetry** berbasis **Next.js 16 (App Router) + React 19 + Tailwind CSS + Leaflet** yang bersifat _stateless_ (tanpa login dan tanpa database lokal). Aplikasi ini dirancang untuk terhubung ke project **Backend API** terpisah, serta dilengkapi mode **Demo Preview** interaktif.

---

## Fitur Utama

1. **Alur 2 Tahap (Target Picker → Topbar Dashboard):**
   - **Halaman Pilih Target:** Pencarian & dropdown target berdasarkan UID, nama, nomor HP, model perangkat, atau kota, lengkap dengan tombol **Pengaturan API** di kanan atas.
   - **Dashboard Topbar:** Menampilkan ringkasan target aktif (nama, UID, status app, model HP, nomor HP, baterai, lokasi) dan navigasi tab horizontal.
2. **Live Feed & Watchlist:**
   - Stream log telemetri dengan pencarian, filter tipe event, paginasi (10 / 25 / 50), export **CSV / JSON**, dan **Keyword Watchlist** otomatis.
3. **Chat & Peta Lokasi (`Leaflet`):**
   - Peta interaktif dengan garis rute (`Polyline`), tombol **Play Rute / Pause**, slider waktu (_playback_), serta modal **Thread Percakapan 2 Arah** (`GET /api/chats/{chat_id}`).
4. **Media Viewer & Data Perangkat:**
   - Preview gambar `SNAPSHOT`, pemutar `AUDIO`, serta tab pencarian untuk Kontak, Aplikasi Terinstal, Call Logs, SMS Inbox, Clipboard, dan SIM/Wi-Fi.
5. **Command Panel:**
   - Pengiriman perintah jarak jauh (`CAPTURE_PHOTO`, `CAPTURE_AUDIO`, `SYNC_CONTACTS`, `SYNC_APPS`, `SYNC_CALL_LOGS`, `CHECK_CLIPBOARD`, `WIPE_DATA`) ke `POST /api/admin/command`.

---

## Memulai Cepat

```bash
cp .env.example .env
pnpm install
pnpm dev
```

Buka [http://localhost:3000](http://localhost:3000).

- Untuk menggunakan data simulasi bawaan, gunakan mode **Demo Preview**.
- Untuk menghubungkan ke server backend terpisah, buka **Pengaturan API**, pilih **Live Backend API**, dan masukkan URL server backend Anda (lihat kontrak lengkapnya di [docs/BACKEND_API_SPEC.md](docs/BACKEND_API_SPEC.md)).

---

## Verifikasi Kualitas

```bash
pnpm check            # format:check + lint + typecheck + vitest run
pnpm skills:validate  # validasi SUNDAWA AI Engineering Skills Pack
pnpm build            # build produksi Next.js
```
