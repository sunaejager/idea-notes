// 단락 서식(글머리 목록 · 구분선 · 토글)과 둥근 따옴표 — PC 앱과 휴대폰 웹이 같이 쓰는 파일이에요.
// 토글은 <div data-toggle="1|0"><div data-tg="h">제목</div><div data-tg="b"><div>내용</div></div></div> 로 저장돼요.
// (data-toggle="1" 펼침, "0" 접힘)
(function () {
  "use strict";
  const T = () => window.IdeaTodo;
  const isTg = (el, v) => !!(el && el.nodeType === 1 && el.getAttribute("data-tg") === v);
  const isWrap = (el) => !!(el && el.nodeType === 1 && el.hasAttribute("data-toggle"));
  const kids = (w, v) => (w ? [...w.children].find((c) => isTg(c, v)) || null : null);
  function newLine() { const d = document.createElement("div"); d.appendChild(document.createElement("br")); return d; }
  function placeCaret(el, atStart) { T().placeCaret(el, atStart); }
  function upTo(root, node, test) { while (node && node !== root) { if (node.nodeType === 1 && test(node)) return node; node = node.parentNode; } return null; }
  const headerOf = (root, node) => upTo(root, node, (n) => isTg(n, "h"));
  const blank = (el) => !el.textContent.replace(/​/g, "").trim() && !el.querySelector("hr,ul,ol,[data-toggle]");
  function ensureFocus(root) {
    root.focus();
    const s = getSelection();
    if (!s.rangeCount || !root.contains(s.anchorNode)) { if (!root.lastChild) root.appendChild(newLine()); placeCaret(root.lastElementChild || root, false); }
  }
  function atStartOf(el) {
    const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return false;
    const r = s.getRangeAt(0); const pre = document.createRange();
    pre.setStart(el, 0); pre.setEnd(r.startContainer, r.startOffset);
    return pre.toString().replace(/​/g, "") === "";
  }
  function curLine(root) {
    const s = getSelection(); if (!s.rangeCount || !root.contains(s.anchorNode)) return null;
    return T().blockOf(root, s.anchorNode);
  }

  // ---------- 커서 지키면서 구조 정리 ----------
  function saveSel(root) {
    const s = getSelection();
    return s.rangeCount && root.contains(s.anchorNode) ? [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset] : null;
  }
  function restoreSel(root, v) {
    if (v && root.contains(v[0]) && root.contains(v[2])) { try { getSelection().setBaseAndExtent(v[0], v[1], v[2], v[3]); return true; } catch {} }
    return false;
  }
  const BLOCK = new Set(["UL", "OL", "HR", "DIV"]);
  // 브라우저가 만든 <div><ul>…</ul></div> 같은 겹친 껍데기를 풀고, 맨 바깥에 떠 있는 글자는 줄로 감싸요.
  function normalize(root) {
    const sv = saveSel(root);
    const boxes = [root, ...root.querySelectorAll('[data-tg="b"]')];
    for (const box of boxes) {
      for (const el of [...box.children]) {
        if (el.tagName !== "DIV" || el.attributes.length) continue;
        if (![...el.children].some((c) => BLOCK.has(c.tagName))) continue;
        let run = [];
        const flush = (ref) => {
          if (!run.length) return;
          if (run.every((n) => (n.nodeType === 3 && !n.nodeValue.trim()) || n.tagName === "BR")) { run.forEach((n) => n.remove()); run = []; return; }
          const d = document.createElement("div"); ref.before(d); run.forEach((n) => d.appendChild(n)); run = [];
        };
        for (const n of [...el.childNodes]) {
          if (n.nodeType === 1 && BLOCK.has(n.tagName)) { flush(el); el.before(n); }
          else run.push(n);
        }
        flush(el); el.remove();
      }
      // 이웃한 목록은 하나로
      for (const ul of [...box.querySelectorAll(":scope > ul")]) {
        const p = ul.previousElementSibling;
        if (p && p.tagName === "UL" && ul.parentNode) { while (ul.firstChild) p.appendChild(ul.firstChild); ul.remove(); }
      }
    }
    restoreSel(root, sv);
  }

  // ---------- 글머리 목록 ----------
  const subList = (li) => [...li.children].find((c) => c.tagName === "UL" || c.tagName === "OL") || null;
  // 한 단계 안으로 (앞 항목의 하위 목록으로)
  function indentLi(root, li) {
    const prev = li.previousElementSibling;
    if (!prev || prev.tagName !== "LI") return false;
    const sv = saveSel(root);
    let sub = subList(prev);
    if (!sub) { sub = document.createElement("ul"); prev.appendChild(sub); }
    sub.appendChild(li);
    // 내 하위 항목들은 같은 단계로 펼쳐 둬요
    const mine = subList(li);
    if (mine) { while (mine.firstChild) sub.appendChild(mine.firstChild); mine.remove(); }
    if (!restoreSel(root, sv)) placeCaret(li, false);
    return true;
  }
  // 한 단계 밖으로. 맨 바깥 항목이면 일반 줄로 돼요.
  function outdentLi(root, li) {
    const ul = li.parentNode, parentLi = ul.parentNode;
    if (!parentLi || parentLi.tagName !== "LI") { const d = liToDiv(li); placeCaret(d, true); return d; }
    const sv = saveSel(root);
    const after = []; for (let n = li.nextElementSibling; n; n = n.nextElementSibling) after.push(n);
    if (after.length) {
      let mine = subList(li); if (!mine) { mine = document.createElement("ul"); li.appendChild(mine); }
      after.forEach((a) => mine.appendChild(a));
    }
    parentLi.after(li);
    if (!ul.children.length) ul.remove();
    if (!restoreSel(root, sv)) placeCaret(li, true);
    return li;
  }
  function liToDiv(li) {
    const ul = li.parentNode;
    const d = document.createElement("div");
    const nested = subList(li); if (nested) nested.remove();
    while (li.firstChild) d.appendChild(li.firstChild);
    if (!d.firstChild) d.appendChild(document.createElement("br"));
    const after = []; for (let n = li.nextElementSibling; n; n = n.nextElementSibling) after.push(n);
    ul.after(d);
    let tail = d;
    if (nested) { d.after(nested); tail = nested; }
    if (after.length) { const u2 = document.createElement("ul"); after.forEach((a) => u2.appendChild(a)); tail.after(u2); }
    li.remove(); if (!ul.children.length) ul.remove();
    return d;
  }
  function selectedLines(root, r) {
    if (r && !r.collapsed) {
      const first = curLine(root);
      const box = first ? first.parentNode : root;
      return [...box.children].filter((b) => r.intersectsNode(b));
    }
    const b = curLine(root); return b ? [b] : [];
  }
  function bullet(root) {
    ensureFocus(root); T().wrapLooseLines(root); normalize(root);
    const s = getSelection(); const r = s.rangeCount ? s.getRangeAt(0) : null;
    if (headerOf(root, s.anchorNode)) return; // 토글 제목에는 넣지 않아요
    const li = upTo(root, s.anchorNode, (n) => n.tagName === "LI");
    if (li) { // 목록 → 일반 줄
      const ul = li.parentNode;
      const items = r && !r.collapsed ? [...ul.children].filter((x) => r.intersectsNode(x)) : [li];
      const sv = saveSel(root); let last = null;
      for (const x of items) last = liToDiv(x);
      if (!restoreSel(root, sv) && last) placeCaret(last, true);
      return;
    }
    const lines = selectedLines(root, r).filter((b) => b.tagName === "DIV" && !isWrap(b));
    if (!lines.length) return;
    const sv = saveSel(root);
    const ul = document.createElement("ul"); lines[0].before(ul);
    for (const l of lines) {
      const it = document.createElement("li");
      while (l.firstChild) it.appendChild(l.firstChild);
      if (!it.firstChild) it.appendChild(document.createElement("br"));
      ul.appendChild(it); l.remove();
    }
    const firstLi = ul.firstElementChild;
    normalize(root);
    if (!restoreSel(root, sv) && firstLi && root.contains(firstLi)) placeCaret(firstLi, true);
  }

  // ---------- 구분선 ----------
  function divider(root) {
    ensureFocus(root);
    T().wrapLooseLines(root); normalize(root);
    const line = curLine(root);
    const hr = document.createElement("hr");
    if (!line) { root.appendChild(hr); }
    else if (line.tagName === "DIV" && !isWrap(line) && !line.hasAttribute("data-todo") && blank(line)) {
      // 빈 줄에서 누르면: 선을 긋고, 커서는 그 아래 빈 줄에
      line.before(hr); placeCaret(line, true); return;
    } else line.after(hr);
    let nx = hr.nextElementSibling;
    if (!nx || nx.tagName !== "DIV" || isWrap(nx)) { nx = newLine(); hr.after(nx); }
    placeCaret(nx, true);
  }

  // ---------- 토글 ----------
  function unwrap(w) {
    const h = kids(w, "h"), b = kids(w, "b");
    const d = document.createElement("div");
    if (h) while (h.firstChild) d.appendChild(h.firstChild);
    if (!d.firstChild) d.appendChild(document.createElement("br"));
    w.before(d);
    if (b) while (b.firstChild) w.before(b.firstChild);
    w.remove(); placeCaret(d, false);
  }
  function makeToggle(root) {
    ensureFocus(root);
    const s = getSelection();
    const h0 = headerOf(root, s.anchorNode);
    if (h0) { unwrap(h0.parentNode); return; } // 이미 토글이면 풀어요
    T().wrapLooseLines(root); normalize(root);
    const r = s.rangeCount ? s.getRangeAt(0) : null;
    if (upTo(root, s.anchorNode, (n) => n.tagName === "LI")) return; // 목록 안에서는 만들지 않아요
    let lines = selectedLines(root, r);
    lines = lines.filter((b) => b.tagName === "DIV" && !isWrap(b));
    if (!lines.length) { const d = newLine(); root.appendChild(d); lines = [d]; }
    const first = lines[0];
    const w = document.createElement("div"); w.setAttribute("data-toggle", "1");
    const h = document.createElement("div"); h.setAttribute("data-tg", "h");
    const body = document.createElement("div"); body.setAttribute("data-tg", "b");
    first.before(w);
    while (first.firstChild) h.appendChild(first.firstChild);
    if (!h.textContent) h.replaceChildren(document.createElement("br"));
    first.remove();
    for (const l of lines.slice(1)) body.appendChild(l);
    if (!body.firstChild) body.appendChild(newLine());
    w.append(h, body);
    if (!w.nextSibling) w.after(newLine());
    placeCaret(h, false);
  }
  function flip(w) {
    const closing = w.getAttribute("data-toggle") !== "0";
    w.setAttribute("data-toggle", closing ? "0" : "1");
    if (closing) { // 접힌 안쪽에 커서가 있으면 제목 끝으로 옮겨요
      const s = getSelection(); const b = kids(w, "b");
      if (s.rangeCount && b && b.contains(s.anchorNode)) placeCaret(kids(w, "h"), false);
    }
  }

  function attach(root, onChange) {
    const ARROW = 22; // 왼쪽 ▸ 영역(px)
    const hitHead = (t, x) => {
      const h = t && t.closest ? t.closest('[data-tg="h"]') : null;
      if (!h || !root.contains(h)) return null;
      return x - h.getBoundingClientRect().left <= ARROW ? h : null;
    };
    root.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      const h = hitHead(e.target, e.clientX); if (!h) return;
      e.preventDefault(); flip(h.parentNode); onChange();
    });
    root.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      const h = hitHead(document.elementFromPoint(t.clientX, t.clientY) || e.target, t.clientX); if (!h) return;
      e.preventDefault(); flip(h.parentNode); onChange();
    }, { passive: false });

    root.addEventListener("input", (e) => {
      if (e.isComposing) return;
      if (root.querySelector(":scope > div:not([data-todo]):not([data-toggle]) > :is(ul,ol,hr,div)")) normalize(root);
    });
    root.addEventListener("keydown", (e) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const s = getSelection(); if (!s.rangeCount || !root.contains(s.anchorNode)) return;
      const h = headerOf(root, s.anchorNode);
      if (h) {
        const w = h.parentNode;
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); flip(w); onChange(); return; }
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          const r = s.getRangeAt(0); r.deleteContents();
          const tail = document.createRange(); tail.setStart(r.startContainer, r.startOffset); tail.setEnd(h, h.childNodes.length);
          const frag = tail.extractContents();
          const moved = frag.textContent.length > 0;
          if (!h.textContent) h.replaceChildren(document.createElement("br"));
          if (w.getAttribute("data-toggle") === "0") {
            const d = newLine(); if (moved) d.replaceChildren(frag);
            w.after(d); placeCaret(d, true);
          } else {
            let body = kids(w, "b"); if (!body) { body = document.createElement("div"); body.setAttribute("data-tg", "b"); w.appendChild(body); }
            const f = body.firstElementChild;
            if (!moved && f && f.tagName === "DIV" && !isWrap(f) && blank(f)) placeCaret(f, true);
            else { const d = newLine(); if (moved) d.replaceChildren(frag); body.prepend(d); placeCaret(d, true); }
          }
          onChange(); return;
        }
        if (e.key === "Backspace" && atStartOf(h)) { e.preventDefault(); unwrap(w); onChange(); }
        return;
      }
      // 구분선 바로 아래 줄 맨 앞에서 지우기 → 구분선만 지워요
      if (e.key === "Backspace" && s.isCollapsed) {
        const line = curLine(root);
        if (line && line.previousElementSibling && line.previousElementSibling.tagName === "HR" && atStartOf(line)) {
          e.preventDefault(); line.previousElementSibling.remove(); onChange(); return;
        }
      }
      const li = upTo(root, s.anchorNode, (n) => n.tagName === "LI");
      // Tab → 안으로, Shift+Tab → 밖으로
      if (li && e.key === "Tab" && !(e.ctrlKey || e.metaKey || e.altKey)) {
        e.preventDefault();
        if (e.shiftKey) outdentLi(root, li); else indentLi(root, li);
        onChange(); return;
      }
      if (li && s.isCollapsed) {
        // 빈 항목에서 Enter, 또는 항목 맨 앞에서 지우기 → 한 단계 밖으로 (맨 바깥이면 일반 줄로)
        if ((e.key === "Enter" && !e.shiftKey && !(e.ctrlKey || e.metaKey) && blank(li)) || (e.key === "Backspace" && atStartOf(li))) {
          e.preventDefault(); outdentLi(root, li); onChange();
        }
        return;
      }
      // 토글 안쪽 맨 끝 빈 줄에서 Enter → 토글 밖으로 나가요
      if (e.key === "Enter" && !e.shiftKey && !(e.ctrlKey || e.metaKey) && s.isCollapsed) {
        const line = curLine(root);
        if (line && line.tagName === "DIV" && !isWrap(line) && isTg(line.parentNode, "b") && !line.hasAttribute("data-todo") && blank(line) && !line.nextElementSibling) {
          e.preventDefault();
          const body = line.parentNode, w = body.parentNode;
          if (body.children.length > 1) line.remove();
          const d = newLine(); w.after(d); placeCaret(d, true); onChange();
        }
      }
    });
  }

  // ---------- 빠른 입력: 줄 맨 앞에서 "- " → 글머리, "> " → 토글, "---" → 구분선 ----------
  function lineTextBefore(root) {
    const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return null;
    const r = s.getRangeAt(0);
    const line = upTo(root, r.startContainer, (n) => n.tagName === "LI" || isTg(n, "h") || (n.tagName === "DIV" && !isWrap(n) && !isTg(n, "b")));
    const pre = document.createRange(); pre.setStart(line || root, 0); pre.setEnd(r.startContainer, r.startOffset);
    return { line, text: pre.toString() };
  }
  function deleteBack(n) { for (let i = 0; i < n; i++) document.execCommand("delete"); }
  // 줄 맨 앞의 기호만 지워요 (브라우저가 줄을 합치지 않게)
  function clearLineStart(line) {
    const s = getSelection(); const r = s.getRangeAt(0);
    const pre = document.createRange(); pre.setStart(line, 0); pre.setEnd(r.startContainer, r.startOffset);
    pre.deleteContents();
    if (!line.textContent && !line.querySelector("br")) line.appendChild(document.createElement("br"));
    placeCaret(line, true);
  }

  // ---------- 둥근 따옴표 · 말줄임표(⋯) ----------
  const OPENERS = /[\s(\[{<“‘「『《〈—–\-/]/;
  const isOpening = (c) => !c || OPENERS.test(c);
  function textBefore(el, n) {
    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") { const p = el.selectionStart || 0; return el.value.slice(Math.max(0, p - n), p); }
    const s = getSelection(); if (!s.rangeCount) return "";
    const r = s.getRangeAt(0);
    const line = T().blockOf(el, r.startContainer);
    const lineEl = line && isWrap(line) ? headerOf(el, r.startContainer) || line : line;
    const pre = document.createRange(); pre.setStart(lineEl || el, 0); pre.setEnd(r.startContainer, r.startOffset);
    const t = pre.toString(); return t.slice(Math.max(0, t.length - n));
  }
  function collapsed(el) {
    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") return el.selectionStart === el.selectionEnd;
    const s = getSelection(); return !!(s.rangeCount && s.isCollapsed);
  }
  function smartChar(ch, before) {
    if (ch === '"') return { rep: isOpening(before.slice(-1)) ? "“" : "”", del: 0 };
    if (ch === "'") return { rep: isOpening(before.slice(-1)) ? "‘" : "’", del: 0 };
    if (ch === "…") return { rep: "⋯", del: 0 };
    if (ch === "." && before.endsWith("..")) return { rep: "⋯", del: 2 };
    return null;
  }
  // 한글 입력 중에 들어온 곧은 따옴표는 조합이 끝난 뒤에 바꿔요
  function fixLast(el) {
    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
      const p = el.selectionStart; if (p == null || p !== el.selectionEnd || p < 1) return;
      const c = el.value[p - 1]; if (c !== '"' && c !== "'") return;
      const rep = c === '"' ? (isOpening(el.value[p - 2]) ? "“" : "”") : (isOpening(el.value[p - 2]) ? "‘" : "’");
      el.setRangeText(rep, p - 1, p, "end"); el.dispatchEvent(new Event("input", { bubbles: true })); return;
    }
    const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return;
    const r = s.getRangeAt(0); const n = r.startContainer;
    if (n.nodeType !== 3 || r.startOffset < 1) return;
    const c = n.nodeValue[r.startOffset - 1]; if (c !== '"' && c !== "'") return;
    const prev = textBefore(el, 2).slice(0, -1);
    const rep = c === '"' ? (isOpening(prev) ? "“" : "”") : (isOpening(prev) ? "‘" : "’");
    const off = r.startOffset;
    n.replaceData(off - 1, 1, rep);
    const nr = document.createRange(); nr.setStart(n, off); nr.collapse(true); s.removeAllRanges(); s.addRange(nr);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }

  // el: 제목 입력칸 또는 본문. opts.smart(): 따옴표 자동 변환 켜짐 여부, opts.shortcuts: 빠른 입력 쓸지, opts.onChange
  function typing(el, opts) {
    const smartOn = opts.smart || (() => true);
    let busy = false;
    el.addEventListener("beforeinput", (e) => {
      if (busy || e.inputType !== "insertText" || e.isComposing || !e.data) return;
      const ch = e.data;
      // 빠른 입력 (본문만)
      if (opts.shortcuts && (ch === " " || ch === "-")) {
        if ([...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue)) T().wrapLooseLines(el);
        const lt = lineTextBefore(el);
        if (lt && lt.line && lt.line.tagName === "DIV" && !isTg(lt.line, "h") && !lt.line.closest("li")) {
          const t = lt.text;
          const nest = ch === " " && /^[\s\u00a0]+[-*•]$/.test(t) ? lt.line.previousElementSibling : null;
          if (nest && nest.tagName === "UL" && nest.lastElementChild) {
            e.preventDefault(); clearLineStart(lt.line);
            const line = lt.line; const it = document.createElement("li");
            while (line.firstChild) it.appendChild(line.firstChild);
            if (!it.firstChild) it.appendChild(document.createElement("br"));
            nest.appendChild(it); line.remove(); indentLi(el, it); placeCaret(it, true);
            opts.onChange && opts.onChange(); return;
          }
          if (ch === " " && (t === "-" || t === "*" || t === "•")) {
            e.preventDefault(); clearLineStart(lt.line);
            bullet(el); opts.onChange && opts.onChange(); return;
          }
          if (ch === " " && t === ">") {
            e.preventDefault(); clearLineStart(lt.line);
            makeToggle(el); opts.onChange && opts.onChange(); return;
          }
          if (ch === "-" && t === "--" && !lt.line.hasAttribute("data-todo") && lt.line.textContent === "--") {
            e.preventDefault(); clearLineStart(lt.line);
            divider(el); opts.onChange && opts.onChange(); return;
          }
        }
      }
      if (!smartOn()) return;
      if (ch !== '"' && ch !== "'" && ch !== "." && ch !== "…") return;
      const sm = smartChar(ch, textBefore(el, 2));
      if (!sm) return;
      if (sm.del && !collapsed(el)) return;
      e.preventDefault();
      busy = true;
      try { deleteBack(sm.del); document.execCommand("insertText", false, sm.rep); } finally { busy = false; }
    });
    el.addEventListener("compositionend", () => { if (smartOn()) setTimeout(() => fixLast(el), 0); });
  }

  // 목록·검색용 글자 버전에 단락 표시를 붙여요 (d: 본문 HTML을 담은 div)
  function textMarks(d) {
    d.querySelectorAll("hr").forEach((x) => x.replaceWith("\n———"));
    d.querySelectorAll("li").forEach((x) => {
      let depth = 0; for (let p = x.parentNode; p && p !== d; p = p.parentNode) if (p.tagName === "LI") depth++;
      x.prepend("\n" + "   ".repeat(depth) + (depth % 3 === 0 ? "• " : depth % 3 === 1 ? "◦ " : "▪ "));
    });
    d.querySelectorAll('[data-tg="h"]').forEach((x) => x.prepend("▸ "));
    d.querySelectorAll('[data-tg="b"] > *').forEach((x) => x.prepend("   "));
  }
  // 줄바꿈을 붙이면 안 되는 껍데기 div
  const isShell = (x) => x.hasAttribute("data-toggle") || x.getAttribute("data-tg") === "b";

  function shift(root, out) {
    const s = getSelection(); if (!s.rangeCount || !root.contains(s.anchorNode)) return false;
    const li = upTo(root, s.anchorNode, (n) => n.tagName === "LI"); if (!li) return false;
    if (out) outdentLi(root, li); else indentLi(root, li);
    return true;
  }
  window.IdeaBlocks = { normalize, indent: (r) => shift(r, false), outdent: (r) => shift(r, true), bullet, divider, toggle: makeToggle, attach, typing, textMarks, isShell };
})();
