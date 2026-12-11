# SDRBot Chat Widget

Widget chat JavaScript yang bisa dipasang di halaman web mana saja. Widget tampil sebagai tombol chat mengambang (default: pojok kanan atas), lalu membuka panel chat saat diklik.

Widget ini memakai API SDRBot (`POST /topics`, `POST /chat`) dengan header `X-API-KEY`.

## Fitur

- Tombol chat mengambang (floating button) + panel chat expand/collapse
- Posisi dapat diatur (default `top-right`)
- Pilihan topik tersembunyi di balik tombol Topik (bisa pilih lebih dari satu)
- Menyimpan `session_id`, riwayat chat, dan pilihan topik di `localStorage` browser
- Reset sesi chat dari panel
- Bisa dipasang via atribut `data-*` pada tag `<script>` atau via `window.SdrBotWidgetConfig`

## Cara Pasang (Paling Mudah)

1. Pastikan API SDRBot bisa diakses dari website Anda (contoh: `https://domain-anda.com/api`).
2. Buat API key aktif di dashboard `adm/` > menu `Clients`.
3. Salin file `widget/sdrbot-widget.js` ke server Anda (atau layani dari project ini).
4. Tambahkan script berikut sebelum `</body>`:

```html
<script
  src="https://domain-anda.com/widget/sdrbot-widget.js"
  data-sdrbot-base-url="https://domain-anda.com/api"
  data-sdrbot-api-key="API_KEY_ANDA"
  data-sdrbot-title="SDRBot"
  data-sdrbot-subtitle="Sumbawa Digital Ranch"
  data-sdrbot-position="top-right"
  data-sdrbot-welcome="Halo! Ada yang bisa saya bantu?"
  data-sdrbot-default-topic="umum">
</script>
```

Widget akan otomatis muncul jika `data-sdrbot-base-url` dan `data-sdrbot-api-key` terisi.

## Cara Pasang (Via Config Global)

```html
<script>
  window.SdrBotWidgetConfig = {
    baseUrl: "https://domain-anda.com/api",
    apiKey: "API_KEY_ANDA",
    title: "SDRBot",
    subtitle: "Sumbawa Digital Ranch",
    position: "top-right", // top-right | top-left | bottom-right | bottom-left
    welcome: "Halo! Ada yang bisa saya bantu?",
    defaultTopic: "umum"
  };
</script>
<script src="https://domain-anda.com/widget/sdrbot-widget.js"></script>
```

## Opsi Konfigurasi

- `baseUrl` (wajib): URL dasar API, contoh `https://domain-anda.com/api`
- `apiKey` (wajib): API key client aktif (dikirim sebagai header `X-API-KEY`)
- `title`: judul widget (default: `SDRBot`)
- `subtitle`: subjudul widget
- `position`: `top-right` (default), `top-left`, `bottom-right`, `bottom-left`
- `welcome`: teks kosong awal saat belum ada chat
- `defaultTopic`: nama topik default saat pilihan belum ada (default: `umum`)

## API yang Digunakan

- `POST /topics` untuk memuat daftar topik
- `POST /chat` untuk mengirim pesan (`input`, `topics_id[]`, opsional `session_id`)

Lihat detail kontrak API di `api/README.md`.

## Catatan Penting (CORS / Domain Lain)

Jika widget dipasang di domain berbeda dari domain API, browser bisa memblokir request karena CORS. Pastikan server API mengizinkan origin website Anda.

Contoh header PHP (sesuaikan origin untuk production):

```php
header("Access-Control-Allow-Origin: https://website-anda.com");
header("Access-Control-Allow-Headers: Content-Type, Accept, X-API-KEY");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
```

Tangani juga request preflight `OPTIONS` bila diperlukan.

## Catatan Keamanan

- API key akan terlihat di sisi client (browser). Ini normal untuk widget publik, tapi gunakan key khusus widget.
- Batasi penggunaan key (mis. rotasi berkala, nonaktifkan key lewat dashboard `Clients` jika bocor).
- Jangan gunakan key internal/privileged untuk widget publik.

## Demo Lokal

1. Jalankan server PHP di root project:

```bash
php -S localhost:3000
```

2. Buka `http://localhost:3000/widget/index.html`
3. Pastikan `baseUrl` dan `apiKey` di `index.html` sesuai environment lokal Anda.
