# Aturan Workspace

- Jangan memanggil `browser` subagent, mengambil screenshot, atau membuat rekaman layar otomatis, kecuali pengguna secara eksplisit memintanya.
- Gunakan verifikasi terminal (`npx tsc --noEmit`, build, atau probe HTTP/API CLI) alih-alih pemeriksaan browser.
- Jangan membuat file artifact (`.md`, gambar, atau skrip tambahan di direktori artifact) kecuali pengguna memintanya secara langsung.
