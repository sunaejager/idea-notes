(() => {
  "use strict";
  // ---------- 설정 ----------
  const CLIENT_ID = "134236796524-altom7kj5tu6tsc3o4pprlqbm8rmmpir.apps.googleusercontent.com";
  const REDIRECT = "https://sunaejager.github.io/idea-notes/";
  const SCOPES = "openid email https://www.googleapis.com/auth/drive.appdata";
  const DRIVE_NAME = "ideanotes.json";
  const DEFAULT_CATS = ["인물", "세계관", "장면", "대사", "기타"].map((n) => ({ id: n, name: n }));
  const ALL = "전체";
  const PIN_SVG = '<svg viewBox="0 0 16 16" width="100%" height="100%"><path fill="currentColor" d="M10.6 1.4a1 1 0 0 1 1.4 0l2.6 2.6a1 1 0 0 1 0 1.4l-.9.9a1 1 0 0 1-1 .25l-2.1 2.1.3 2.3a1 1 0 0 1-.28.84l-.9.9a.6.6 0 0 1-.85 0L6.2 10.1 2.5 13.8a.6.6 0 0 1-.85-.85L5.35 9.25 2.7 6.6a.6.6 0 0 1 0-.85l.9-.9a1 1 0 0 1 .84-.28l2.3.3 2.1-2.1a1 1 0 0 1 .25-1z"/></svg>';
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
  const validCats = (c) => !!(c && Array.isArray(c.list) && c.list.length && c.list.every((x) => x && typeof x.id === "string" && typeof x.name === "string"));
  let catsDoc = ls.get("cats", null);
  if (!validCats(catsDoc)) catsDoc = null;
  const catList = () => (catsDoc ? catsDoc.list : DEFAULT_CATS);
  const catById = (id) => catList().find((c) => c.id === id) || null;
  const catName = (id) => { const c = catById(id); return c ? c.name : "분류 없음"; };
  const noteCat = (n) => n.cat || "기타";
  function saveLocal() { ls.set("notes", notes); ls.set("tombs", tombs); if (catsDoc) ls.set("cats", catsDoc); }
  function pickCats(a, b) { if (!validCats(a)) return validCats(b) ? b : null; if (!validCats(b)) return a; return (b.updated || 0) > (a.updated || 0) ? b : a; }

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
    if (v !== "listView" && typeof selMode !== "undefined" && selMode) { selMode = false; selected.clear(); }
    for (const id of ["loginView", "listView", "editView", "catView"]) $(id).classList.toggle("active", id === v);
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
      if (j.email) { if (email && email !== j.email) { notes = []; tombs = {}; catsDoc = null; ls.del("cats"); saveLocal(); } email = j.email; ls.set("email", email); }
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
    if (!id) return { notes: [], tombs: {}, cats: null };
    const j = await (await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`)).json().catch(() => ({}));
    return { notes: Array.isArray(j.notes) ? j.notes : [], tombs: j.deleted && typeof j.deleted === "object" ? j.deleted : {}, cats: validCats(j.categories) ? j.categories : null };
  }
  async function writeRemote(d) {
    const doc = { app: "ideanotes", v: 2, saved: Date.now(), notes: d.notes, deleted: d.tombs };
    if (d.cats) doc.categories = d.cats;
    const body = JSON.stringify(doc);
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
  const sig = (ns, ts, cs) => JSON.stringify([ns.slice().sort((a, b) => (a.id < b.id ? -1 : 1)), Object.keys(ts).sort().map((k) => [k, ts[k]]), cs || null]);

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
        m.cats = pickCats(catsDoc, remote.cats);
        const catsChanged = JSON.stringify(m.cats) !== JSON.stringify(catsDoc);
        const s = sig(m.notes, m.tombs, m.cats);
        if (s !== sig(notes, tombs, catsDoc)) { notes = m.notes; tombs = m.tombs; catsDoc = m.cats; saveLocal(); onRemoteChange(catsChanged); }
        if (s !== sig(remote.notes, remote.tombs, remote.cats)) await writeRemote(m);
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
        else if (tag === "DIV" || tag === "P") {
          el = document.createElement("div");
          const td = ch.getAttribute("data-todo"); if (td === "0" || td === "1") el.setAttribute("data-todo", td);
          const tg = ch.getAttribute("data-toggle"); if (tg === "0" || tg === "1") el.setAttribute("data-toggle", tg);
          const tp = ch.getAttribute("data-tg"); if (tp === "h" || tp === "b") el.setAttribute("data-tg", tp);
        }
        else if (tag === "UL" || tag === "OL") el = document.createElement("ul");
        else if (tag === "LI") el = document.createElement("li");
        else if (tag === "HR") { parent.appendChild(document.createElement("hr")); continue; }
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
    d.querySelectorAll("div[data-todo]").forEach((x) => x.prepend(x.getAttribute("data-todo") === "1" ? "☑ " : "☐ "));
    window.IdeaBlocks.textMarks(d);
    d.querySelectorAll("div").forEach((x) => { if (!window.IdeaBlocks.isShell(x)) x.prepend("\n"); });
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
    if (b.dataset.cmd === "clear") { exec("removeFormat"); exec("hiliteColor", "transparent", true); }
    else if (b.dataset.cmd === "todo") { window.IdeaTodo.toggle(bodyEl); edited(); }
    else if (b.dataset.cmd === "ul") { window.IdeaBlocks.bullet(bodyEl); edited(); }
    else if (b.dataset.cmd === "indent") { if (window.IdeaBlocks.indent(bodyEl)) edited(); }
    else if (b.dataset.cmd === "outdent") { if (window.IdeaBlocks.outdent(bodyEl)) edited(); }
    else if (b.dataset.cmd === "hr") { window.IdeaBlocks.divider(bodyEl); edited(); }
    else if (b.dataset.cmd === "toggle") { window.IdeaBlocks.toggle(bodyEl); edited(); }
    else exec(b.dataset.cmd);
  }));
  function updateFmt() {
    if (document.activeElement !== bodyEl) return;
    for (const b of $("fmt").querySelectorAll("[data-cmd=bold],[data-cmd=underline]")) { let on = false; try { on = document.queryCommandState(b.dataset.cmd); } catch {} b.setAttribute("aria-pressed", String(on)); }
  }
  document.addEventListener("selectionchange", updateFmt);
  window.IdeaTodo.attach(bodyEl, () => edited());
  window.IdeaBlocks.attach(bodyEl, () => edited());
  const smartQ = $("smartQ");
  smartQ.checked = ls.get("smartQuotes", true);
  smartQ.addEventListener("change", () => ls.set("smartQuotes", smartQ.checked));
  window.IdeaBlocks.typing(bodyEl, { smart: () => smartQ.checked, shortcuts: true, onChange: () => edited() });
  window.IdeaBlocks.typing($("title"), { smart: () => smartQ.checked });

  // ---------- 목록 ----------
  function applyCatPos(v) {
    $("listView").classList.toggle("side", v === "side");
    for (const b of $("catPos").children) b.setAttribute("aria-pressed", String(b.dataset.v === v));
  }
  applyCatPos(ls.get("catPos", "top"));
  for (const b of $("catPos").children) b.addEventListener("click", () => { ls.set("catPos", b.dataset.v); applyCatPos(b.dataset.v); });
  let filter = ls.get("filter", ALL);
  if (filter !== ALL && !catById(filter)) filter = ALL;
  function fmtDate(t) {
    const d = new Date(t); if (isNaN(d)) return "";
    if (d.toDateString() === new Date().toDateString()) return d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
    return d.toLocaleDateString("ko-KR", { month: "short", day: "numeric" });
  }
  function sortNotes(arr) {
    return arr.slice().sort((a, b) => {
      if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
      if (a.pinned) return (b.pinnedAt || 0) - (a.pinnedAt || 0);
      return (b.updated || 0) - (a.updated || 0);
    });
  }
  // ---------- 여러 메모 선택 ----------
  let selMode = false, shownIds = [], suppressClick = false;
  const selected = new Set();
  function toast(t) { const el = $("toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600); }
  function enterSelect(firstId) { selMode = true; selected.clear(); if (firstId) selected.add(firstId); if (navigator.vibrate) try { navigator.vibrate(12); } catch {} renderList(); }
  function exitSelect() { selMode = false; selected.clear(); disarmSelDel(); renderList(); }
  function toggleSel(id) { if (selected.has(id)) selected.delete(id); else selected.add(id); disarmSelDel(); renderList(); }
  function disarmSelDel() { $("selDel").classList.remove("armed"); $("selDel").textContent = "삭제"; }
  function updateSelBar() {
    $("listView").classList.toggle("selecting", selMode);
    $("selBar").hidden = !selMode;
    $("btnSelect").setAttribute("aria-pressed", String(selMode)); $("btnSelect").textContent = selMode ? "끝" : "선택";
    if (!selMode) return;
    for (const id of [...selected]) if (!notes.some((n) => n.id === id)) selected.delete(id);
    const k = selected.size; $("selCount").textContent = k + "개 선택";
    const inView = shownIds.filter((id) => selected.has(id)).length;
    $("selAll").setAttribute("aria-pressed", inView && inView === shownIds.length ? "true" : inView ? "mixed" : "false");
    ["selMove", "selPin", "selDel"].forEach((x) => { $(x).disabled = k === 0; });
    const allPinned = k && [...selected].every((id) => (notes.find((n) => n.id === id) || {}).pinned);
    $("selPin").textContent = allPinned ? "고정 풀기" : "고정";
  }
  function patchMany(ids, fn) {
    const now = Date.now(); let k = 0;
    notes = notes.map((n) => (ids.has(n.id) ? (k++, { ...n, ...fn(n), updated: now }) : n));
    saveLocal(); syncSoon(); return k;
  }
  $("btnSelect").addEventListener("click", () => (selMode ? exitSelect() : enterSelect()));
  $("selCancel").addEventListener("click", exitSelect);
  $("selAll").addEventListener("click", () => {
    const all = shownIds.length && shownIds.every((id) => selected.has(id));
    shownIds.forEach((id) => (all ? selected.delete(id) : selected.add(id))); disarmSelDel(); renderList();
  });
  $("selPin").addEventListener("click", () => {
    const allPinned = [...selected].every((id) => (notes.find((n) => n.id === id) || {}).pinned); const now = Date.now(); const k = selected.size;
    patchMany(new Set(selected), () => (allPinned ? { pinned: false, pinnedAt: 0 } : { pinned: true, pinnedAt: now }));
    exitSelect(); toast("메모 " + k + "개를 " + (allPinned ? "고정 해제했어요" : "맨 위에 고정했어요"));
  });
  $("selDel").addEventListener("click", () => {
    const btn = $("selDel");
    if (!btn.classList.contains("armed")) { btn.classList.add("armed"); btn.textContent = selected.size + "개 삭제? 한 번 더"; setTimeout(disarmSelDel, 3500); return; }
    const now = Date.now(); const k = selected.size;
    notes = notes.filter((n) => !selected.has(n.id)); selected.forEach((id) => { tombs[id] = now; });
    saveLocal(); syncSoon(800); exitSelect(); toast("메모 " + k + "개를 삭제했어요");
  });
  $("selMove").addEventListener("click", () => openBulkMove());

  function renderList() {
    if (filter !== ALL && !catById(filter)) filter = ALL;
    const fb = $("filters"); fb.replaceChildren();
    for (const c of [{ id: ALL, name: "전체" }, ...catList()]) {
      const count = c.id === ALL ? notes.length : notes.filter((n) => noteCat(n) === c.id).length;
      const b = document.createElement("button"); b.className = "chip"; b.setAttribute("aria-pressed", String(c.id === filter));
      b.append(c.name); const s = document.createElement("span"); s.className = "n"; s.textContent = count; b.append(s);
      b.addEventListener("click", () => { filter = c.id; ls.set("filter", c.id); if (selMode) { selected.clear(); disarmSelDel(); } renderList(); });
      fb.appendChild(b);
    }
    const ed = document.createElement("button"); ed.className = "chip edit"; ed.setAttribute("aria-label", "분류 편집");
    ed.innerHTML = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="M2.5 13.5l.6-2.9 7.6-7.6a1.4 1.4 0 0 1 2 0l.3.3a1.4 1.4 0 0 1 0 2l-7.6 7.6z"/></svg>';
    ed.append("편집"); ed.addEventListener("click", openCatMan); fb.appendChild(ed);
    const list = $("list"); list.replaceChildren(); shownIds = [];
    const q = $("search").value.trim().toLowerCase();
    const shown = sortNotes(notes)
      .filter((n) => filter === ALL || noteCat(n) === filter)
      .filter((n) => !q || (n.title || "").toLowerCase().includes(q) || (n.body || "").toLowerCase().includes(q));
    if (!shown.length) {
      const e = document.createElement("div"); e.className = "empty";
      e.textContent = !notes.length ? "아직 메모가 없어요. 위의 + 를 눌러 첫 아이디어를 적어 보세요." : q ? "찾는 메모가 없어요." : "‘" + catName(filter) + "’ 메모가 아직 없어요.";
      list.appendChild(e); updateSelBar(); return;
    }
    shownIds = shown.map((n) => n.id);
    let prevPinned = null;
    for (const n of shown) {
      if (prevPinned === true && !n.pinned) { const d = document.createElement("div"); d.className = "pin-divider"; list.appendChild(d); }
      prevPinned = !!n.pinned;
      const row = document.createElement("div"); row.className = "nrow";
      const b = document.createElement("button"); b.className = "item";
      const t = document.createElement("div"); t.className = "t";
      if (n.pinned) { const p = document.createElement("span"); p.className = "pin"; p.innerHTML = PIN_SVG; p.setAttribute("aria-label", "고정됨"); t.appendChild(p); }
      t.append(n.title || "제목 없음");
      const m = document.createElement("div"); m.className = "m";
      const c = document.createElement("span"); c.className = "cat"; c.textContent = catName(noteCat(n));
      const pv = (n.body || "").replace(/\s+/g, " ").slice(0, 50);
      m.append(c);
      const st = window.IdeaTodo.stats(n.html);
      if (st) { const tb = document.createElement("span"); tb.className = "todo-badge"; tb.textContent = "☑ " + st.done + "/" + st.total; m.append(tb); }
      m.append("  " + fmtDate(n.updated) + (pv ? "  ·  " + pv : ""));
      b.append(t, m);
      b.addEventListener("click", () => { if (suppressClick) { suppressClick = false; return; } if (selMode) toggleSel(n.id); else openNote(n.id); });
      // 길게 누르면 선택 시작
      let lp = null, sx = 0, sy = 0;
      const cancelLp = () => { clearTimeout(lp); lp = null; };
      b.addEventListener("pointerdown", (e) => { if (selMode || e.button > 0) return; sx = e.clientX; sy = e.clientY; lp = setTimeout(() => { lp = null; suppressClick = true; document.addEventListener("pointerup", () => setTimeout(() => { suppressClick = false; }, 60), { once: true, capture: true }); enterSelect(n.id); }, 480); });
      b.addEventListener("pointermove", (e) => { if (lp && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) cancelLp(); });
      b.addEventListener("pointerup", cancelLp); b.addEventListener("pointercancel", cancelLp); b.addEventListener("pointerleave", cancelLp);
      b.addEventListener("contextmenu", (e) => e.preventDefault());
      if (selMode) {
        const ck = document.createElement("span"); ck.className = "chk"; ck.innerHTML = '<span class="box" aria-hidden="true"></span>';
        ck.addEventListener("click", () => toggleSel(n.id)); row.appendChild(ck);
        if (selected.has(n.id)) row.classList.add("picked");
        b.setAttribute("aria-pressed", String(selected.has(n.id)));
      }
      const more = document.createElement("button"); more.className = "more"; more.setAttribute("aria-label", "고정·분류 옮기기");
      more.innerHTML = '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><circle cx="3.5" cy="8" r="1.4" fill="currentColor"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/><circle cx="12.5" cy="8" r="1.4" fill="currentColor"/></svg>';
      more.addEventListener("click", () => openNoteMenu(n.id));
      row.append(b, more); list.appendChild(row);
    }
    updateSelBar();
  }
  $("search").addEventListener("input", renderList);

  // ---------- 편집 ----------
  let current = null, saveTimer = null, catSel = null;
  function renderCatChips() {
    const box = $("cats"); box.replaceChildren();
    for (const c of catList()) {
      const b = document.createElement("button"); b.className = "chip"; b.textContent = c.name; b.dataset.cat = c.id;
      b.addEventListener("click", () => { setCat(c.id); ls.set("lastCat", c.id); edited(); });
      box.appendChild(b);
    }
    if (catSel) setCat(catSel);
  }
  function defaultCat() {
    if (filter !== ALL && catById(filter)) return filter;
    const last = ls.get("lastCat", null); if (last && catById(last)) return last;
    return (catById("기타") || catList()[catList().length - 1]).id;
  }
  function setCat(c) { catSel = catById(c) ? c : (c || defaultCat()); for (const b of $("cats").children) b.setAttribute("aria-pressed", String(b.dataset.cat === catSel)); }
  $("btnPin").querySelector(".pin-i").innerHTML = PIN_SVG;
  function updatePinBtn() {
    const n = current && notes.find((v) => v.id === current.id); const on = !!(n && n.pinned);
    $("btnPin").setAttribute("aria-pressed", String(on)); $("btnPin").querySelector(".lbl").textContent = on ? "고정됨" : "고정";
  }
  function setSave(t) { $("saveState").textContent = t; }
  function disarm() { $("btnDelete").classList.remove("armed"); $("btnDelete").textContent = "삭제"; }
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  function openNote(id) {
    const n = notes.find((x) => x.id === id); if (!n) return;
    current = { id };
    $("title").value = n.title || ""; bodyEl.innerHTML = noteHtml(n); setCat(noteCat(n));
    setSave(""); disarm(); updatePinBtn(); show("editView");
  }
  function newNote() {
    current = { id: newId() };
    $("title").value = ""; bodyEl.innerHTML = ""; setCat(defaultCat());
    setSave(""); disarm(); updatePinBtn(); show("editView"); $("title").focus();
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
  function onRemoteChange(catsChanged) {
    if (catsChanged) renderCatChips();
    if (current) {
      const n = notes.find((x) => x.id === current.id);
      const typing = document.activeElement === bodyEl || document.activeElement === $("title");
      if (n && !typing && !saveTimer) { $("title").value = n.title || ""; bodyEl.innerHTML = noteHtml(n); setCat(noteCat(n)); }
      if (n) updatePinBtn();
    }
    if ($("listView").classList.contains("active")) renderList();
    if (catsChanged && $("catView").classList.contains("active") && !catDragging && document.activeElement.tagName !== "INPUT") { catDraft = null; renderCatMan(); }
  }

  // ---------- 고정 · 분류 옮기기 ----------
  function patchNote(id, patch) {
    const i = notes.findIndex((n) => n.id === id); if (i < 0) return;
    notes[i] = { ...notes[i], ...patch, updated: Date.now() };
    saveLocal(); syncSoon();
    if (current && current.id === id) { if ("cat" in patch) setCat(notes[i].cat); updatePinBtn(); }
    if ($("listView").classList.contains("active")) renderList();
  }
  function togglePin(id) {
    const n = notes.find((v) => v.id === id); if (!n) return;
    patchNote(id, n.pinned ? { pinned: false, pinnedAt: 0 } : { pinned: true, pinnedAt: Date.now() });
  }
  function moveNote(id, catId) { const n = notes.find((v) => v.id === id); if (n && noteCat(n) !== catId && catById(catId)) patchNote(id, { cat: catId }); }
  $("btnPin").addEventListener("click", () => {
    if (!current) return; save();
    if (!notes.some((n) => n.id === current.id)) { setSave("내용을 먼저 적어 주세요"); return; }
    togglePin(current.id);
  });
  function closeNoteMenu() { $("menuSheet").classList.remove("open"); }
  function openBulkMove() {
    if (!selected.size) return;
    $("menuTitle").textContent = selected.size + "개 메모를 어디로 옮길까요?";
    $("menuPin").hidden = true;
    const box = $("menuCats"); box.replaceChildren();
    for (const c of catList()) {
      const b = document.createElement("button"); b.className = "menu-row"; b.textContent = c.name;
      b.onclick = () => {
        closeNoteMenu(); const ids = new Set(selected); const k = ids.size;
        patchMany(new Set([...ids].filter((id) => noteCat(notes.find((n) => n.id === id) || {}) !== c.id)), () => ({ cat: c.id }));
        exitSelect(); toast("메모 " + k + "개를 " + c.name + "(으)로 옮겼어요");
      };
      box.appendChild(b);
    }
    $("menuSheet").classList.add("open");
  }
  function openNoteMenu(id) {
    const n = notes.find((v) => v.id === id); if (!n) return;
    $("menuTitle").textContent = n.title || "제목 없음";
    const pin = $("menuPin"); pin.replaceChildren(); pin.hidden = false;
    const pi = document.createElement("span"); pi.className = "pin-i"; pi.innerHTML = PIN_SVG;
    pin.append(pi, n.pinned ? "고정 풀기" : "이 분류 맨 위에 고정");
    pin.onclick = () => { closeNoteMenu(); togglePin(id); };
    const box = $("menuCats"); box.replaceChildren();
    for (const c of catList()) {
      const b = document.createElement("button"); b.className = "menu-row"; b.setAttribute("role", "menuitemradio");
      const on = noteCat(n) === c.id; b.setAttribute("aria-checked", String(on));
      b.textContent = (on ? "✓  " : "    ") + c.name;
      b.onclick = () => { closeNoteMenu(); moveNote(id, c.id); };
      box.appendChild(b);
    }
    $("menuSheet").classList.add("open");
  }
  $("menuClose").addEventListener("click", closeNoteMenu);
  $("menuSheet").addEventListener("click", (e) => { if (e.target === $("menuSheet")) closeNoteMenu(); });

  // ---------- 분류 편집 ----------
  let catDraft = null, catDragging = false;
  function openCatMan() { catDraft = null; show("catView"); renderCatMan(); $("catHint").textContent = ""; }
  // 편집 중인 목록(catDraft)의 객체는 바꿔치기하지 않고 그대로 고쳐요. 입력칸들이 이 객체에 연결돼 있어요.
  function commitCats() {
    for (const c of catDraft) c.name = (c.name || "").trim().slice(0, 20) || "이름 없음";
    const clean = catDraft.map((c) => ({ id: c.id, name: c.name }));
    if (JSON.stringify(clean) !== JSON.stringify(catList())) { catsDoc = { list: clean, updated: Date.now() }; saveLocal(); syncSoon(1200); renderCatChips(); }
  }
  function renderCatMan() {
    if (!catDraft) catDraft = catList().map((c) => ({ ...c }));
    const box = $("catList"); box.replaceChildren();
    catDraft.forEach((c, idx) => {
      const row = document.createElement("div"); row.className = "cat-row"; row.setAttribute("role", "listitem");
      const h = document.createElement("span"); h.className = "handle"; h.setAttribute("aria-label", c.name + " 순서 바꾸기");
      h.innerHTML = '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M3 5h10M3 8h10M3 11h10"/></svg>';
      const inp = document.createElement("input"); inp.value = c.name; inp.maxLength = 20; inp.setAttribute("aria-label", "분류 이름"); inp.enterKeyHint = "done";
      inp.addEventListener("input", () => { c.name = inp.value; });
      inp.addEventListener("change", () => { commitCats(); if (!inp.value.trim()) inp.value = c.name; });
      inp.addEventListener("keydown", (e) => {
        // 한글 조합 중 Enter(맥 크롬 등)는 입력기가 글자를 마무리하게 두고, 여기서는 무시해요. 안 그러면 끝 글자가 두 번 들어가요.
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === "Enter") { e.preventDefault(); inp.blur(); }
      });
      const count = notes.filter((n) => noteCat(n) === c.id).length;
      const cnt = document.createElement("span"); cnt.className = "cnt"; cnt.textContent = count + "개";
      const del = document.createElement("button"); del.className = "del"; del.setAttribute("aria-label", c.name + " 분류 삭제");
      del.innerHTML = '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M7 7v4M9 7v4"/></svg>';
      del.addEventListener("click", () => askDelete(row, c, count));
      h.addEventListener("pointerdown", (e) => startCatDrag(e, row, idx));
      row.append(h, inp, cnt, del); box.appendChild(row);
    });
  }
  function askDelete(row, c, count) {
    if (catDraft.length <= 1) { $("catHint").textContent = "분류는 하나 이상 있어야 해요."; return; }
    row.className = "cat-row confirm"; row.replaceChildren();
    const msg = document.createElement("span"); msg.className = "msg";
    msg.textContent = count ? "‘" + c.name + "’ 분류와 그 안의 메모 " + count + "개가 모두 삭제돼요. 되돌릴 수 없어요." : "‘" + c.name + "’ 분류를 삭제할까요?";
    const yes = document.createElement("button"); yes.className = "ghost-btn danger"; yes.textContent = count ? "메모까지 삭제" : "삭제";
    const no = document.createElement("button"); no.className = "ghost-btn"; no.textContent = "취소";
    no.addEventListener("click", renderCatMan);
    yes.addEventListener("click", () => {
      const now = Date.now();
      const ids = notes.filter((n) => noteCat(n) === c.id).map((n) => n.id);
      notes = notes.filter((n) => noteCat(n) !== c.id); ids.forEach((id) => { tombs[id] = now; });
      if (current && ids.includes(current.id)) { clearTimeout(saveTimer); saveTimer = null; current = null; }
      catDraft = catDraft.filter((x) => x.id !== c.id);
      if (filter === c.id) { filter = ALL; ls.set("filter", ALL); }
      commitCats(); saveLocal(); syncSoon(800); renderCatMan();
      $("catHint").textContent = "‘" + c.name + "’ 분류" + (ids.length ? "와 메모 " + ids.length + "개" : "") + "를 삭제했어요.";
    });
    row.append(msg, yes, no);
  }
  function startCatDrag(e, row, fromIdx) {
    e.preventDefault(); catDragging = true;
    const rows = [...$("catList").children];
    const rects = rows.map((x) => x.getBoundingClientRect());
    const startY = e.clientY; let to = fromIdx;
    row.classList.add("drag"); try { row.setPointerCapture(e.pointerId); } catch {}
    if (navigator.vibrate) try { navigator.vibrate(8); } catch {}
    const move = (ev) => {
      const dy = ev.clientY - startY;
      row.style.transform = "translateY(" + dy + "px)";
      const mid = rects[fromIdx].top + rects[fromIdx].height / 2 + dy;
      to = fromIdx;
      for (let i = 0; i < rects.length; i++) {
        if (i < fromIdx && mid < rects[i].top + rects[i].height / 2) { to = i; break; }
        if (i > fromIdx && mid > rects[i].top + rects[i].height / 2) to = i;
      }
      const h = rects[fromIdx].height + 6;
      rows.forEach((x, i) => {
        if (i === fromIdx) return;
        let sh = 0;
        if (fromIdx < to && i > fromIdx && i <= to) sh = -h;
        if (fromIdx > to && i < fromIdx && i >= to) sh = h;
        x.style.transition = "transform .12s"; x.style.transform = sh ? "translateY(" + sh + "px)" : "";
      });
    };
    const up = () => {
      row.removeEventListener("pointermove", move); row.removeEventListener("pointerup", up); row.removeEventListener("pointercancel", up);
      catDragging = false;
      if (to !== fromIdx) { catDraft.splice(to, 0, catDraft.splice(fromIdx, 1)[0]); commitCats(); }
      renderCatMan();
    };
    row.addEventListener("pointermove", move); row.addEventListener("pointerup", up); row.addEventListener("pointercancel", up);
  }
  $("btnAddCat").addEventListener("click", () => {
    let name = "새 분류", k = 2; while (catDraft.some((c) => c.name === name)) name = "새 분류 " + k++;
    catDraft.push({ id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name });
    commitCats(); renderCatMan();
    const ins = $("catList").querySelectorAll("input"); const last = ins[ins.length - 1]; if (last) { last.focus(); last.select(); }
  });
  $("btnCatDone").addEventListener("click", () => {
    if (document.activeElement && document.activeElement.tagName === "INPUT") { catDraft && commitCats(); document.activeElement.blur(); }
    if (catDraft) commitCats();
    catDraft = null; show("listView"); renderList();
  });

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
    ["notes", "tombs", "cats", "email", "token", "driveId", "lastSync"].forEach(ls.del);
    notes = []; tombs = {}; catsDoc = null; email = null; tok = null; driveId = null; renderCatChips();
    $("sheet").classList.remove("open"); show("loginView");
  });
  $("btnLogin").addEventListener("click", () => startAuth(false));
  $("btnReconnect").addEventListener("click", () => { save(); startAuth(false); });

  renderCatChips();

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
