// ====== SETTING ======
const CLIENT_ID = "85a3ed66db5c47c6962d6f3b4e02cce7";
const REDIRECT_URI = location.origin + location.pathname; // harus sama dengan di Spotify Dashboard
const API = "https://api.spotify.com/v1";
const GENRES = ["Pop", "Hip Hop", "Indie", "Rock", "Dangdut", "Jazz", "Lo-fi", "K-Pop"];

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ====== AUTH (PKCE) ======
const rand = (n = 64) => { const c = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"; return Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => c[x % c.length]).join(""); };
const b64url = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function login() {
  const v = rand(); localStorage.setItem("verifier", v);
  const p = new URLSearchParams({ client_id: CLIENT_ID, response_type: "code", redirect_uri: REDIRECT_URI, scope: "user-read-private", code_challenge_method: "S256", code_challenge: b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v))) });
  location.href = "https://accounts.spotify.com/authorize?" + p;
}
async function exchangeCode(code) {
  const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, grant_type: "authorization_code", code, redirect_uri: REDIRECT_URI, code_verifier: localStorage.getItem("verifier") }) });
  const d = await r.json();
  if (!d.access_token) throw new Error(d.error_description || "Login gagal");
  localStorage.setItem("token", d.access_token); localStorage.setItem("expires", Date.now() + d.expires_in * 1000);
}
const token = () => (Date.now() < +localStorage.getItem("expires") ? localStorage.getItem("token") : null);
function logout() { ["token", "expires", "verifier"].forEach((k) => localStorage.removeItem(k)); location.hash = "#/"; location.reload(); }
async function api(path) {
  const r = await fetch(API + path, { headers: { Authorization: "Bearer " + token() } });
  if (r.status === 401) return logout();
  if (!r.ok) throw new Error("Spotify error " + r.status);
  return r.json();
}

// ====== PLAYLIST (disimpan di localStorage browser) ======
const pls = { get: () => JSON.parse(localStorage.getItem("rv_pl") || "[]"), set: (v) => localStorage.setItem("rv_pl", JSON.stringify(v)) };
const cache = new Map(); // data lagu terakhir yang tampil, dipakai saat simpan ke playlist
const slim = (t) => ({ id: t.id, name: t.name, artist: t.artists.map((a) => a.name).join(", "), artistId: t.artists[0]?.id, img: t.album.images[1]?.url || t.album.images[0]?.url || "" });

// ====== KOMPONEN ======
const card = (t) => { cache.set(t.id, slim(t)); const s = cache.get(t.id); return `
  <div class="track">
    <button class="cover" data-play="${s.id}" aria-label="Putar ${esc(s.name)}"><img src="${s.img}" alt="" loading="lazy"></button>
    <button class="btn lime add" data-add="${s.id}" aria-label="Simpan ke playlist">+</button>
    <b>${esc(s.name)}</b>
    <a class="art" href="#/artis/${s.artistId}">${esc(s.artist)}</a>
  </div>`; };
const grid = (items) => items.length ? `<div class="grid">${items.map(card).join("")}</div>` : `<div class="card empty">Nggak ada hasil. Coba kata kunci lain.</div>`;
const needLogin = () => `<div class="card hero"><h1>Login dulu.</h1><p>Ravynify ambil data lagu dari Spotify Web API. Masuk untuk mulai dengerin.</p><button class="btn lime" id="heroLogin">Masuk Spotify</button></div>`;

// ====== HALAMAN ======
const views = {
  async home() {
    const d = await api("/search?type=track&limit=10&q=" + encodeURIComponent("top hits"));
    return `<section class="card hero"><h1>Musik kamu,<br>tanpa basa-basi.</h1><p>Cari lagu, simpan ke playlist sendiri, putar langsung dari HP atau laptop.</p><a class="btn pink" href="#/cari" style="text-decoration:none;display:inline-block">Mulai cari</a></section>
      <div class="chips">${GENRES.map((g) => `<a class="chip" href="#/cari/${encodeURIComponent(g)}">${g}</a>`).join("")}</div>
      <h2 class="stitle">Lagi ramai</h2>${grid(d.tracks.items)}`;
  },
  async cari(q) {
    q = decodeURIComponent(q || "");
    let out = `<form class="sform" id="sf"><input id="sq" value="${esc(q)}" placeholder="Cari lagu atau artis..." required><button class="btn pink">Cari</button></form>
      <div class="chips">${GENRES.map((g) => `<a class="chip ${g === q ? "on" : ""}" href="#/cari/${encodeURIComponent(g)}">${g}</a>`).join("")}</div>`;
    if (!q) return out + `<div class="card empty" style="margin-top:24px">Ketik judul lagu atau pilih genre.</div>`;
    const d = await api("/search?type=track&limit=10&q=" + encodeURIComponent(q));
    return out + `<h2 class="stitle">Hasil: ${esc(q)}</h2>${grid(d.tracks.items)}`;
  },
  async artis(id) {
    const a = await api("/artists/" + id);
    const d = await api("/search?type=track&limit=10&q=" + encodeURIComponent(`artist:"${a.name}"`));
    return `<section class="card profile"><div class="avatar">${a.images?.[0] ? `<img class="avatar" src="${a.images[0].url}" alt="">` : "🎤"}</div>
      <div><h1>${esc(a.name)}</h1><p>${esc((a.genres || []).slice(0, 3).join(", ") || "Artis")}</p></div></section>
      <h2 class="stitle">Lagu</h2>${grid(d.tracks.items)}`;
  },
  async playlist(id) {
    const all = pls.get();
    if (!id) return `<h2 class="stitle">Playlist kamu</h2>
      <form class="row" id="plForm"><input id="plName" placeholder="Nama playlist baru..." required maxlength="40"><button class="btn pink">Buat</button></form>
      ${all.length ? `<div class="pl-grid">${all.map((p) => `<a class="pl" href="#/playlist/${p.id}"><h3>${esc(p.name)}</h3><p>${p.tracks.length} lagu</p></a>`).join("")}</div>` : `<div class="card empty">Belum ada playlist. Buat satu di atas.</div>`}`;
    const p = all.find((x) => x.id === id);
    if (!p) return `<div class="card empty">Playlist nggak ketemu. <a href="#/playlist">Kembali</a></div>`;
    return `<div class="bar"><a class="btn yellow" href="#/playlist" style="text-decoration:none">← Kembali</a><button class="btn blue" id="renPl" data-id="${p.id}">Ganti nama</button><button class="btn pink" id="delPl" data-id="${p.id}">Hapus</button></div>
      <h2 class="stitle">${esc(p.name)}</h2>
      ${p.tracks.length ? `<div class="rows">${p.tracks.map((t) => `<div class="rowt"><img src="${t.img}" alt=""><div class="m"><b>${esc(t.name)}</b><span>${esc(t.artist)}</span></div>
        <button class="btn lime" data-play="${t.id}">▶</button><button class="btn pink" data-rm="${t.id}" data-pl="${p.id}" aria-label="Hapus lagu">✕</button></div>`).join("")}</div>` : `<div class="card empty">Kosong. Tekan tombol + di lagu mana pun.</div>`}`;
  },
  async profil() {
    let u = {}; try { u = await api("/me"); } catch { }
    const n = pls.get();
    return `<section class="card profile"><div class="avatar">${u.images?.[0] ? `<img class="avatar" src="${u.images[0].url}" alt="">` : "😎"}</div>
      <div><h1>${esc(u.display_name || "Pendengar")}</h1><p>${n.length} playlist • ${n.reduce((s, p) => s + p.tracks.length, 0)} lagu tersimpan</p></div></section>
      <div class="bar" style="margin-top:22px"><button class="btn pink" id="out">Keluar</button></div>`;
  },
};

// ====== ROUTER + TRANSISI ======
let busy = false, first = true;
async function render() {
  const [r = "", arg] = location.hash.replace(/^#\/?/, "").split("/");
  const name = views[r] ? r : "home";
  document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("on", a.dataset.r === (name === "home" ? "home" : name === "artis" ? "cari" : name)));
  const v = $("view");
  if (!token()) { v.innerHTML = needLogin(); return; }
  try { v.innerHTML = await views[name](arg); } catch (e) { v.innerHTML = `<div class="card empty">Gagal memuat: ${esc(e.message)}</div>`; }
  v.classList.remove("enter"); void v.offsetWidth; v.classList.add("enter");
  scrollTo(0, 0);
}
async function go() {
  if (first) { first = false; return render(); }
  if (busy) return; busy = true;
  const w = $("wipe"); w.className = "wipe in"; await sleep(520);
  await render();
  w.className = "wipe out"; await sleep(520); w.className = "wipe"; busy = false;
}

// ====== PLAYER ======
async function play(id) {
  const t = await api("/tracks/" + id);
  const m = Math.floor(t.duration_ms / 60000), s = String(Math.floor((t.duration_ms % 60000) / 1000)).padStart(2, "0");
  $("npCover").src = t.album.images[2]?.url || t.album.images[0]?.url || "";
  $("npTitle").textContent = t.name; $("npArtist").textContent = t.artists.map((a) => a.name).join(", ");
  $("npInfo").textContent = `${t.album.name} • ${m}:${s}`;
  $("embed").src = `https://open.spotify.com/embed/track/${t.id}?theme=0`; $("player").hidden = false;
}

// ====== EFEK ======
function burst(x, y) {
  const cols = ["#FF6B9D", "#B6F23C", "#FFD93D", "#6CB4FF", "#FF9F45"];
  for (let i = 0; i < 14; i++) {
    const e = document.createElement("i"), a = (i / 14) * Math.PI * 2, d = 50 + Math.random() * 50;
    e.className = "spark"; e.style.cssText = `left:${x}px;top:${y}px;background:${cols[i % 5]};--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d}px`;
    document.body.appendChild(e); setTimeout(() => e.remove(), 750);
  }
}

// ====== DIALOG SIMPAN ======
let pending = null;
function openDlg(id) {
  pending = id; const all = pls.get();
  $("dlgList").innerHTML = all.length ? all.map((p) => `<button class="btn ${p.tracks.some((t) => t.id === id) ? "lime" : "yellow"}" data-pick="${p.id}">${esc(p.name)} ${p.tracks.some((t) => t.id === id) ? "✓" : ""}</button>`).join("") : "<p>Belum ada playlist. Buat di bawah.</p>";
  $("dlg").showModal();
}
function addTo(plId, x, y) {
  const all = pls.get(), p = all.find((q) => q.id === plId), t = cache.get(pending);
  if (!p || !t || p.tracks.some((q) => q.id === t.id)) return;
  p.tracks.push(t); pls.set(all); burst(x, y); $("dlg").close();
}

// ====== EVENT ======
document.addEventListener("click", async (e) => {
  const c = (s) => e.target.closest(s);
  if (c("#heroLogin")) return login();
  if (c("[data-play]")) return play(c("[data-play]").dataset.play);
  if (c("[data-add]")) return openDlg(c("[data-add]").dataset.add);
  if (c("[data-pick]")) return addTo(c("[data-pick]").dataset.pick, e.clientX, e.clientY);
  if (c("#dlgClose")) return $("dlg").close();
  if (c("[data-rm]")) { const b = c("[data-rm]"), all = pls.get(), p = all.find((q) => q.id === b.dataset.pl); p.tracks = p.tracks.filter((t) => t.id !== b.dataset.rm); pls.set(all); return render(); }
  if (c("#delPl")) { if (confirm("Hapus playlist ini?")) { pls.set(pls.get().filter((p) => p.id !== c("#delPl").dataset.id)); location.hash = "#/playlist"; } return; }
  if (c("#renPl")) { const n = prompt("Nama baru:"); if (n?.trim()) { const all = pls.get(); all.find((p) => p.id === c("#renPl").dataset.id).name = n.trim().slice(0, 40); pls.set(all); render(); } return; }
  if (c("#out")) return logout();
  if (c("#closeBtn")) { $("embed").src = ""; $("player").hidden = true; }
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.id === "sf") location.hash = "#/cari/" + encodeURIComponent($("sq").value.trim());
  if (e.target.id === "plForm") { const all = pls.get(); all.unshift({ id: rand(8), name: $("plName").value.trim(), tracks: [] }); pls.set(all); render(); }
  if (e.target.id === "newPl") { const all = pls.get(), id = rand(8); all.unshift({ id, name: $("newName").value.trim(), tracks: [] }); pls.set(all); $("newName").value = ""; openDlg(pending); }
});
window.addEventListener("hashchange", go);

(async () => {
  const authBtn = $("authBtn");
  const code = new URLSearchParams(location.search).get("code");
  if (code) { try { await exchangeCode(code); } catch (e) { alert(e.message); } history.replaceState({}, "", REDIRECT_URI); }
  authBtn.textContent = token() ? "Keluar" : "Masuk Spotify";
  authBtn.onclick = token() ? logout : login;
  go();
})();
