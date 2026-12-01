# Ravynify — Spotify Clone Neobrutalism

## Setup
1. https://developer.spotify.com/dashboard → Create app → centang "Web API".
2. Redirect URI: `http://127.0.0.1:5500/index.html` (Spotify tidak menerima `localhost`).
3. Salin **Client ID** ke `app.js` (`CLIENT_ID`).
4. VS Code → extension **Live Server** → klik kanan `index.html` → Open with Live Server (buka lewat `127.0.0.1:5500`).
5. Mode Development: tambahkan email akun Spotify kamu di Dashboard → User Management.

## Akses dari HP
Deploy ke Netlify / Vercel / GitHub Pages (HTTPS), lalu tambahkan URL-nya ke Redirect URIs di Dashboard.

## Halaman
`#/` Beranda • `#/cari` Cari • `#/artis/:id` Artis • `#/playlist` & `#/playlist/:id` • `#/profil`
