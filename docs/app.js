(() => {
  "use strict";
  // ---------- 설정 ----------
  const CLIENT_ID = "134236796524-altom7kj5tu6tsc3o4pprlqbm8rmmpir.apps.googleusercontent.com";
  const REDIRECT = "https://sunaejager.github.io/idea-notes/";
  const SCOPES = "openid email https://www.googleapis.com/auth/drive.appdata";
  const DRIVE_NAME = "ideanotes.json";
  const CATS = ["인물", "세계관", "장면", "대사", "기타"];
  const T = window.__IDEANOTES_TEST || null; // 테스트용
  const fetchX = (T && T.fetch) || window.fetch.bind(window);
  const go = (T && T.go) || ((u) => { location.href = u; });

  const $ = (id) => document.getElementById(id);
  const K = (k) => "ideanote:m:" + k;
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(K(k)); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(K(k), JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem(K(k)); } catch {} }
  };

  // ---------- 로컬 데이터 ----------
  let notes = ls.get("notes", []);
  let tombs = ls.get("tombs", {});
  let email = ls.get("email", null);
  let tok = ls.get("token", null); // { t, exp }
  function saveLocal() { ls.set("notes", notes); ls.set("tombs", tombs); }

  // ---------- 보기 설정 ----------
  const fontSel = $("fontSel"), fontSize = $("fontSize");
  fontSel.value = ls.get("font", "gothic"); fontSize.value = ls.get("fontSize", 17);
  function applyFont() {
    document.documentElement.style.setProperty("--note-font", fontSel.value === "myeongjo" ? "var(--myeongjo)" : "var(--gothic)");
    document.documentElement.style.setProperty("--fs", fontSize.value + "px");
    $("fontSizeOut").textContent = fontSize.value;
  }
  applyFont();
  fontSel.addEventListener("change", () => { ls.set("font", fontSel.value); applyFont(); });
  fontSize.addEventListener("input", () => { ls.set("fontSize", Number(fontSize.value)); applyFont(); });

  const THEMES = [["auto", "기본"], ["sage", "연한 초록", "#eceee9"], ["white", "흰색", "#ffffff"], ["paper", "종이색", "#f4ecdc"], ["rose", "연분홍", "#f6e8e8"], ["sky", "하늘색", "#e6eef6"], ["gray", "회색", "#d9dcdf"], ["night", "남색", "#1f2633"], ["black", "검정", "#141414"]];
  const VARS = ["--panel", "--ink", "--ink-soft", "--line", "--moss", "--moss-soft", "--warn", "--field"];
  function applyTheme(hex) {
    const st = document.documentElement.style;
    const m = /^#([0-9a-f]{6})$/i.exec(hex || "");
    if (!m) { VARS.forEach((v) => st.removeProperty(v)); st.colorScheme = ""; return; }
    const n = parseInt(m[1], 16), rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const dark = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255 < 0.5;
    st.setProperty("--panel", rgb.join(", "));
    st.setProperty("--ink", dark ? "#e8ebe7" : "#26302b");
    st.setProperty("--ink-soft", dark ? "#a3ada6" : "#5d6a62");
    st.setProperty("--line", dark ? "rgba(232,235,231,.14)" : "rgba(38,48,43,.15)");
    st.setProperty("--moss", dark ? "#8fb398" : "#4f6f58");
    st.setProperty("--moss-soft", dark ? "rgba(143,179,152,.18)" : "rgba(79,111,88,.14)");
    st.setProperty("--warn", dark ? "#e0907d" : "#9a4a3a");
    st.setProperty("--field", dark ? "rgba(0,0,0,.22)" : "rgba(255,255,255,.6)");
    st.colorScheme = dark ? "dark" : "light";
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = hex;
  }
  let theme = ls.get("theme", "auto");
  function renderSwatches() {
    const box = $("swatches"); box.replaceChildren();
    for (const [id, name, bg] of THEMES) {
      const b = document.createElement("button");
      b.className = "swatch"; b.setAttribute("role", "radio"); b.setAttribute("aria-label", name); b.title = name;
      b.style.background = bg || "linear-gradient(135deg, #eceee9 50%, #1c221f 50%)";
      b.setAttribute("aria-checked", String(theme === id));
      b.addEventListener("click", () => { theme = id; ls.set("theme", id); applyTheme(bg); renderSwatches(); });
      box.appendChild(b);
    }
  }
  applyTheme((THEMES.find((t) => t[0] === theme) || [])[2]);
  renderSwatches();

  // ---------- 화면 전환 ----------
  function show(v) {
    for (const id of ["loginView", "listView", "editView"]) $(id).classList.toggle("active", id === v);
    $("btnNew").hidden = v === "loginView";
    $("btnSettings").hidden = v === "loginView";
  }
  function setDot(s) { $("dot").className = "dot " + (s || ""); }

  // ---------- 구글 로그인 (화면 이동 방식: 홈 화면 앱에서도 동작) ----------
  function randomState() { const a = new Uint8Array(16); crypto.getRandomValues(a); return [...a].map((x) => x.toString(16).padStart(2, "0")).join(""); }
  function startAuth(silent) {
    const st = randomState();
    try { sessionStorage.setItem("ideanote:state", st); sessionStorage.setItem("ideanote:silent", silent ? "1" : ""); } catch {}
    const q = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: REDIRECT, response_type: "token", scope: SCOPES, state: st, include_granted_scopes: "true" });
    if (silent) q.set("prompt", "none");
    else q.set("prompt", email ? "select_account" : "consent");
    if (email) q.set("login_hint", email);
    go("https://accounts.google.com/o/oauth2/v2/auth?" + q.toString());
  }
  async function handleRedirect() {
    const h = (T && T.hash) || location.hash;
    if (!h || h.length < 2) return false;
    const p = new URLSearchParams(h.slice(1));
    if (!p.get("access_token") && !p.get("error")) return false;
    try { history.replaceState(null, "", location.pathname + location.search); } catch {}
    let expected = null, silent = false;
    try { expected = sessionStorage.getItem("ideanote:state"); silent = sessionStorage.getItem("ideanote:silent") === "1"; sessionStorage.removeItem("ideanote:state"); } catch {}
    if (!expected || p.get("state") !== expected) { $("loginErr").textContent = "로그인 요청이 맞지 않아요. 다시 시도해 주세요."; return true; }
    if (p.get("error")) {
      if (silent) { $("reconnect").hidden = false; return true; }
      $("loginErr").textContent = p.get("error") === "access_denied" ? "로그인을 취소했어요." : "로그인하지 못했어요 (" + p.get("error") + ")";
      return true;
    }
    if (!String(p.get("scope") || "").includes("drive.appdata")) {
      $("loginErr").textContent = "‘구글 드라이브에 앱 데이터 저장’ 권한에 체크해 주셔야 메모를 맞출 수 있어요. 다시 로그인해 주세요.";
      return true;
    }
    try { sessionStorage.removeItem("ideanote:silentTried"); } catch {}
    tok = { t: p.get("access_token"), exp: Date.now() + (Number(p.get("expires_in") || 3600) - 120) * 1000 };
    ls.set("token", tok);
    try {
      const r = await fetchX("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { Authorization: "Bearer " + tok.t } });
      const j = await r.json();
      if (j.email) { if (email && email !== j.email) { notes = []; tombs = {}; saveLocal(); } email = j.email; ls.set("email", email); }
    } catch {}
    return true;
  }
  const tokenOk = () => tok && tok.t && tok.exp > Date.now();

  // ---------- 드라이브 ----------
  let driveId = ls.get("driveId", null);
  async function api(url, opts = {}) {
    if (!tokenOk()) throw Object.assign(new Error("expired"), { code: "expired" });
    const r = await fetchX(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: "Bearer " + tok.t } });
    if (r.status === 401) { tok = null; ls.del("token"); throw Object.assign(new Error("expired"), { code: "expired" }); }
    if (r.status === 404 && driveId) { driveId = null; ls.del("driveId"); }
    if (!r.ok) throw new Error("drive " + r.status);
    return r;
  }
  async function findFile() {
    if (driveId) return driveId;
    const q = encodeURIComponent(`name='${DRIVE_NAME}'`);
    const j = await (await api(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc`)).json();
    driveId = j.files && j.files[0] ? j.files[0].id : null;
    if (driveId) ls.set("driveId", driveId);
    return driveId;
  }
  async function readRemote() {
    const id = await findFile();
    if (!id) return { notes: [], tombs: {} };
    const j = await (await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`)).json().catch(() => ({}));
    return { notes: Array.isArray(j.notes) ? j.notes : [], tombs: j.deleted && typeof j.deleted === "object" ? j.deleted : {} };
  }
  async function writeRemote(d) {
    const body = JSON.stringify({ app: "ideanotes", v: 1, saved: Date.now(), notes: d.notes, deleted: d.tombs });
    const id = await findFile();
    if (id) {
      await api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body });
    } else {
      const fd = new FormData();
      fd.append("metadata", new Blob([JSON.stringify({ name: DRIVE_NAME, parents: ["appDataFolder"], mimeType: "application/json" })], { type: "application/json" }));
      fd.append("file", new Blob([body], { type: "application/json" }));
      const j = await (await api("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", { method: "POST", body: fd })).json();
      driveId = j.id; ls.set("driveId", driveId);
    }
  }
  function merge(aN, aT, bN, bT) {
    const byId = new Map();
    for (const n of [...aN, ...bN]) { if (!n || typeof n.id !== "string") continue; const c = byId.get(n.id); if (!c || (n.updated || 0) > (c.updated || 0)) byId.set(n.id, n); }
    const t = { ...aT };
    for (const [id, at] of Object.entries(bT || {})) if (!t[id] || at > t[id]) t[id] = at;
    const out = [];
    for (const [id, n] of byId) { if (t[id] && t[id] >= (n.updated || 0)) continue; out.push(n); }
    const cutoff = Date.now() - 90 * 864e5;
    for (const id of Object.keys(t)) if (t[id] < cutoff) delete t[id];
    return { notes: out, tombs: t };
  }
  const sig = (ns, ts) => JSON.stringify([ns.slice().sort((a, b) => (a.id < b.id ? -1 : 1)), Object.keys(ts).sort().map((k) => [k, ts[k]])]);

  let syncing = null, again = false, syncTimer = null, lastSync = ls.get("lastSync", null);
  function syncSoon(ms = 2000) { clearTimeout(syncTimer); syncTimer = setTimeout(sync, ms); }
  async function sync() {
    if (!email) return;
    if (!tokenOk()) { $("reconnect").hidden = false; setDot("err"); return; }
    if (syncing) { again = true; return syncing; }
    syncing = (async () => {
      setDot("busy");
      try {
        const remote = await readRemote();
        const m = merge(notes, tombs, remote.notes, remote.tombs);
        const s = sig(m.notes, m.tombs);
        if (s !== sig(notes, tombs)) { notes = m.notes; tombs = m.tombs; saveLocal(); onRemoteChange(); }
        if (s !== sig(remote.notes, remote.tombs)) await writeRemote(m);
        lastSync = Date.now(); ls.set("lastSync", lastSync);
        $("reconnect").hidden = true; setDot("ok");
      } catch (e) {
        setDot("err");
        if (e.code === "expired") $("reconnect").hidden = false;
      }
    })().finally(() => { syncing = null; if (again) { again = false; syncSoon(400); } });
    return syncing;
  }

  // ---------- 서식 있는 본문 ----------
  const bodyEl = $("body");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const textToHtml = (t) => esc(t || "").replace(/\n/g, "<br>");
  const SAFE_COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|transparent)$/i;
  function sanitize(html) {
    const src = document.createElement("template"); src.innerHTML = String(html || "");
    const out = document.createDocumentFragment();
    (function walk(node, parent) {
      for (const ch of [...node.childNodes]) {
        if (ch.nodeType === 3) { parent.appendChild(document.createTextNode(ch.nodeValue)); continue; }
        if (ch.nodeType !== 1) continue;
        const tag = ch.tagName;
        if (tag === "BR") { parent.appendChild(document.createElement("br")); continue; }
        if (["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "IMG", "SVG", "VIDEO", "AUDIO", "LINK", "META"].includes(tag)) continue;
        let el = null;
        if (tag === "B" || tag === "STRONG") el = document.createElement("b");
        else if (tag === "U") el = document.createElement("u");
        else if (tag === "DIV" || tag === "P") el = document.createElement("div");
        else if (tag === "SPAN" || tag === "FONT") el = document.createElement("span");
        if (el) {
          const color = ch.style.color || (tag === "FONT" ? ch.getAttribute("color") : "");
          const bg = ch.style.backgroundColor;
          if (color && SAFE_COLOR.test(color.trim())) el.style.color = color;
          if (bg && SAFE_COLOR.test(bg.trim())) el.style.backgroundColor = bg;
          const fw = ch.style.fontWeight; if (fw === "bold" || Number(fw) >= 600) el.style.fontWeight = "700";
          if ((ch.style.textDecorationLine || ch.style.textDecoration || "").includes("underline")) el.style.textDecoration = "underline";
          if (el.tagName === "SPAN" && !el.getAttribute("style")) el = null;
        }
        if (el) { parent.appendChild(el); walk(ch, el); } else walk(ch, parent);
      }
    })(src.content, out);
    const box = document.createElement("div"); box.appendChild(out); return box.innerHTML;
  }
  function htmlToText(html) {
    const d = document.createElement("div"); d.innerHTML = html;
    d.querySelectorAll("br").forEach((b) => b.replaceWith("\n"));
    d.querySelectorAll("div").forEach((x) => x.prepend("\n"));
    return d.textContent.replace(/^\n/, "").replace(/\s+$/, "");
  }
  const noteHtml = (n) => (n.html ? sanitize(n.html) : textToHtml(n.body));

  bodyEl.addEventListener("paste", (e) => { e.preventDefault(); document.execCommand("insertText", false, (e.clipboardData || window.clipboardData).getData("text/plain")); });
  const TEXT_COLORS = [["빨강", "#d64541"], ["주황", "#e07b1f"], ["초록", "#2e9b57"], ["파랑", "#2f6fd6"], ["보라", "#8b55c9"]];
  const HIGHLIGHTS = [["노랑 형광펜", "rgba(255, 214, 0, 0.45)"], ["분홍 형광펜", "rgba(255, 120, 170, 0.35)"], ["하늘 형광펜", "rgba(90, 180, 255, 0.35)"]];
  function exec(cmd, val, css) {
    bodyEl.focus();
    document.execCommand("styleWithCSS", false, !!css);
    document.execCommand(cmd, false, val);
    document.execCommand("styleWithCSS", false, false);
    edited(); updateFmt();
  }
  for (const [name, c] of TEXT_COLORS) { const b = document.createElement("button"); b.className = "fmt-dot"; b.style.background = c; b.setAttribute("aria-label", "글자색 " + name); b.addEventListener("click", () => exec("foreColor", c, true)); $("fmtColors").appendChild(b); }
  for (const [name, c] of HIGHLIGHTS) { const b = document.createElement("button"); b.className = "fmt-hl"; b.style.background = c; b.setAttribute("aria-label", name); b.addEventListener("click", () => exec("hiliteColor", c, true)); $("fmtHl").appendChild(b); }
  // 버튼을 눌러도 선택이 풀리지 않게 (터치·마우스 모두)
  $("fmt").addEventListener("pointerdown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
  $("fmt").addEventListener("mousedown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
  $("fmt").querySelectorAll("[data-cmd]").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.cmd === "clear") { exec("removeFormat"); exec("hiliteColor", "transparent", true); } else exec(b.dataset.cmd);
  }));
  function updateFmt() {
    if (document.activeElement !== bodyEl) return;
    for (const b of $("fmt").querySelectorAll("[data-cmd=bold],[data-cmd=underline]")) { let on = false; try { on = document.queryCommandState(b.dataset.cmd); } catch {} b.setAttribute("aria-pressed", String(on)); }
  }
  document.addEventListener("selectionchange", updateFmt);

  // ---------- 목록 ----------
  let filter = ls.get("filter", "전체");
  function fmtDate(t) {
    const d = new Date(t); if (isNaN(d)) return "";
    if (d.toDateString() === new Date().toDateString()) return d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
    return d.toLocaleDateString("ko-KR", { month: "short", day: "numeric" });
  }
  function renderList() {
    const fb = $("filters"); fb.replaceChildren();
    for (const c of ["전체", ...CATS]) {
      const count = c === "전체" ? notes.length : notes.filter((n) => (n.cat || "기타") === c).length;
      const b = document.createElement("button"); b.className = "chip"; b.setAttribute("aria-pressed", String(c === filter));
      b.append(c); const s = document.createElement("span"); s.className = "n"; s.textContent = count; b.append(s);
      b.addEventListener("click", () => { filter = c; ls.set("filter", c); renderList(); });
      fb.appendChild(b);
    }
    const list = $("list"); list.replaceChildren();
    const q = $("search").value.trim().toLowerCase();
    const shown = notes.slice().sort((a, b) => (b.updated || 0) - (a.updated || 0))
      .filter((n) => filter === "전체" || (n.cat || "기타") === filter)
      .filter((n) => !q || (n.title || "").toLowerCase().includes(q) || (n.body || "").toLowerCase().includes(q));
    if (!shown.length) {
      const e = document.createElement("div"); e.className = "empty";
      e.textContent = !notes.length ? "아직 메모가 없어요. 위의 + 를 눌러 첫 아이디어를 적어 보세요." : q ? "찾는 메모가 없어요." : "‘" + filter + "’ 메모가 아직 없어요.";
      list.appendChild(e); return;
    }
    for (const n of shown) {
      const b = document.createElement("button"); b.className = "item";
      const t = document.createElement("div"); t.className = "t"; t.textContent = n.title || "제목 없음";
      const m = document.createElement("div"); m.className = "m";
      const c = document.createElement("span"); c.className = "cat"; c.textContent = n.cat || "기타";
      const pv = (n.body || "").replace(/\s+/g, " ").slice(0, 50);
      m.append(c, "  " + fmtDate(n.updated) + (pv ? "  ·  " + pv : ""));
      b.append(t, m); b.addEventListener("click", () => openNote(n.id));
      list.appendChild(b);
    }
  }
  $("search").addEventListener("input", renderList);

  // ---------- 편집 ----------
  let current = null, saveTimer = null, catSel = "기타";
  for (const c of CATS) {
    const b = document.createElement("button"); b.className = "chip"; b.textContent = c; b.dataset.cat = c;
    b.addEventListener("click", () => { setCat(c); edited(); });
    $("cats").appendChild(b);
  }
  function setCat(c) { catSel = CATS.includes(c) ? c : "기타"; for (const b of $("cats").children) b.setAttribute("aria-pressed", String(b.dataset.cat === catSel)); }
  function setSave(t) { $("saveState").textContent = t; }
  function disarm() { $("btnDelete").classList.remove("armed"); $("btnDelete").textContent = "삭제"; }
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  function openNote(id) {
    const n = notes.find((x) => x.id === id); if (!n) return;
    current = { id };
    $("title").value = n.title || ""; bodyEl.innerHTML = noteHtml(n); setCat(n.cat);
    setSave(""); disarm(); show("editView");
  }
  function newNote() {
    current = { id: newId() };
    $("title").value = ""; bodyEl.innerHTML = ""; setCat(filter === "전체" ? "기타" : filter);
    setSave(""); disarm(); show("editView"); $("title").focus();
  }
  function edited() { if (!current) return; clearTimeout(saveTimer); saveTimer = setTimeout(save, 500); }
  $("title").addEventListener("input", edited);
  bodyEl.addEventListener("input", edited);
  function save() {
    clearTimeout(saveTimer); saveTimer = null;
    if (!current) return;
    const title = $("title").value.trim();
    let html = sanitize(bodyEl.innerHTML); const body = htmlToText(html); if (!body) html = "";
    const now = Date.now();
    const i = notes.findIndex((n) => n.id === current.id);
    if (i < 0) { if (!title && !body) return; notes.push({ id: current.id, title, body, html, cat: catSel, created: now, updated: now }); }
    else { const n = notes[i]; if (n.title === title && (n.html || "") === html && n.body === body && n.cat === catSel) return; notes[i] = { ...n, title, body, html, cat: catSel, updated: now }; }
    if (tombs[current.id]) delete tombs[current.id];
    saveLocal(); setSave("저장됨"); syncSoon();
  }
  function goBack() { save(); current = null; show("listView"); renderList(); }
  $("btnBack").addEventListener("click", goBack);
  $("btnNew").addEventListener("click", () => { save(); newNote(); });
  $("btnDelete").addEventListener("click", () => {
    if (!current) return;
    const btn = $("btnDelete");
    if (!btn.classList.contains("armed")) { btn.classList.add("armed"); btn.textContent = "한 번 더 누르면 삭제"; setTimeout(disarm, 3000); return; }
    clearTimeout(saveTimer); saveTimer = null;
    notes = notes.filter((n) => n.id !== current.id); tombs[current.id] = Date.now();
    saveLocal(); syncSoon(800);
    current = null; show("listView"); renderList();
  });
  function onRemoteChange() {
    if (current) {
      const n = notes.find((x) => x.id === current.id);
      const typing = document.activeElement === bodyEl || document.activeElement === $("title");
      if (n && !typing && !saveTimer) { $("title").value = n.title || ""; bodyEl.innerHTML = noteHtml(n); setCat(n.cat); }
    }
    if ($("listView").classList.contains("active")) renderList();
  }

  // ---------- 설정 시트 ----------
  function ago(t) { if (!t) return "아직 안 맞춤"; const s = Math.round((Date.now() - t) / 1000); return s < 60 ? "방금" : s < 3600 ? Math.floor(s / 60) + "분 전" : s < 86400 ? Math.floor(s / 3600) + "시간 전" : new Date(t).toLocaleDateString("ko-KR"); }
  function openSheet() {
    $("acct").replaceChildren("로그인: ", Object.assign(document.createElement("b"), { textContent: email || "-" }), document.createElement("br"), "마지막 동기화: " + ago(lastSync));
    $("sheet").classList.add("open");
  }
  $("btnSettings").addEventListener("click", openSheet);
  $("btnClose").addEventListener("click", () => $("sheet").classList.remove("open"));
  $("sheet").addEventListener("click", (e) => { if (e.target === $("sheet")) $("sheet").classList.remove("open"); });
  $("btnSyncNow").addEventListener("click", async () => { if (!tokenOk()) { startAuth(false); return; } await sync(); openSheet(); });
  let outArmed = false;
  $("btnLogout").addEventListener("click", async () => {
    if (!outArmed) { outArmed = true; $("btnLogout").textContent = "한 번 더 누르면 로그아웃 (이 폰의 메모 사본도 지워져요)"; setTimeout(() => { outArmed = false; $("btnLogout").textContent = "로그아웃"; }, 4000); return; }
    if (tokenOk()) { try { await sync(); } catch {} try { await fetchX("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(tok.t), { method: "POST" }); } catch {} }
    ["notes", "tombs", "email", "token", "driveId", "lastSync"].forEach(ls.del);
    notes = []; tombs = {}; email = null; tok = null; driveId = null;
    $("sheet").classList.remove("open"); show("loginView");
  });
  $("btnLogin").addEventListener("click", () => startAuth(false));
  $("btnReconnect").addEventListener("click", () => { save(); startAuth(false); });

  // ---------- 시작 ----------
  (async () => {
    const wasRedirect = await handleRedirect();
    if (!email) { show("loginView"); setDot(""); return; }
    show("listView"); renderList();
    if (tokenOk()) sync();
    else if (!wasRedirect) {
      // 한 시간이 지나 연결이 끊겼으면 조용히 다시 연결해요 (화면이 잠깐 넘어갔다 돌아와요)
      let tried = false; try { tried = sessionStorage.getItem("ideanote:silentTried") === "1"; sessionStorage.setItem("ideanote:silentTried", "1"); } catch {}
      if (!tried) startAuth(true); else { $("reconnect").hidden = false; setDot("err"); }
    }
  })();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") save();
    else if (email && tokenOk() && Date.now() - (lastSync || 0) > 15000) sync();
  });
  setInterval(() => { if (document.visibilityState === "visible" && email && tokenOk()) sync(); }, 60000);
  window.addEventListener("pagehide", save);

  if ("serviceWorker" in navigator && !T) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
