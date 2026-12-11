// 체크리스트(할 일) — PC 앱과 휴대폰 웹이 같이 쓰는 파일이에요.
// 체크리스트 한 줄은 <div data-todo="0">할 일</div> (체크하면 data-todo="1") 로 저장돼요.
(function () {
  "use strict";
  const isTodo = (el) => !!(el && el.nodeType === 1 && el.tagName === "DIV" && el.hasAttribute("data-todo"));

  // 줄(블록)을 담는 곳: 본문 맨 바깥, 또는 토글 안쪽 내용
  const isLineBox = (root, el) => el === root || !!(el && el.nodeType === 1 && el.getAttribute("data-tg") === "b" && root.contains(el));
  // 커서가 있는 줄(블록)을 찾아요.
  function blockOf(root, node) {
    if (!node || node === root || !root.contains(node)) return null;
    while (node && !isLineBox(root, node.parentNode)) node = node.parentNode;
    return node && node.parentNode ? node : null;
  }
  const isPlainLine = (b) => !!(b && b.nodeType === 1 && b.tagName === "DIV" && !b.hasAttribute("data-toggle") && !b.hasAttribute("data-tg"));
  function placeCaret(el, atStart) {
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(!!atStart);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  function ensureNotEmpty(el) {
    if (!el.textContent && !el.querySelector("br")) el.appendChild(document.createElement("br"));
  }

  // "글자<br>글자" 처럼 줄 단위로 묶이지 않은 부분을 줄마다 <div>로 감싸요. (커서 위치는 유지)
  function wrapLooseLines(root) {
    const sel = getSelection();
    const saved = sel.rangeCount && root.contains(sel.anchorNode)
      ? [sel.anchorNode, sel.anchorOffset, sel.focusNode, sel.focusOffset] : null;
    let run = [];
    const flush = () => {
      if (!run.length) return;
      const d = document.createElement("div");
      root.insertBefore(d, run[0]);
      run.forEach((n) => d.appendChild(n));
      ensureNotEmpty(d);
      run = [];
    };
    for (const n of [...root.childNodes]) {
      if (n.nodeType === 1 && n.tagName === "DIV") { flush(); continue; }
      if (n.nodeType === 1 && n.tagName === "BR") {
        if (run.length) { flush(); n.remove(); }
        else { const d = document.createElement("div"); root.insertBefore(d, n); d.appendChild(n); }
        continue;
      }
      if (n.nodeType === 3 && !run.length && !n.nodeValue.trim() && n.nextSibling && n.nextSibling.nodeType === 1 && n.nextSibling.tagName === "DIV") { n.remove(); continue; }
      run.push(n);
    }
    flush();
    if (saved && root.contains(saved[0]) && root.contains(saved[2])) { try { sel.setBaseAndExtent(saved[0], saved[1], saved[2], saved[3]); } catch {} }
  }

  // 선택한 줄들을 체크리스트로 바꾸거나, 모두 체크리스트면 일반 줄로 되돌려요.
  function toggle(root) {
    root.focus();
    const sel = getSelection();
    if (!root.firstChild || (!root.textContent && !root.querySelector("div"))) {
      root.innerHTML = "";
      const d = document.createElement("div"); d.setAttribute("data-todo", "0"); d.appendChild(document.createElement("br"));
      root.appendChild(d); placeCaret(d, true); return;
    }
    wrapLooseLines(root);
    let blocks = [];
    if (sel.rangeCount && root.contains(sel.anchorNode)) {
      const r = sel.getRangeAt(0);
      if (r.collapsed) {
        let b = blockOf(root, r.startContainer);
        if (!b && r.startContainer === root) b = root.childNodes[Math.min(r.startOffset, root.childNodes.length - 1)];
        if (b) blocks = [b];
      } else {
        blocks = [...root.querySelectorAll(":scope > div, [data-tg=\"b\"] > div")].filter((b) => r.intersectsNode(b) && isPlainLine(b));
      }
    }
    const had = blocks.length;
    blocks = blocks.filter(isPlainLine);
    if (had && !blocks.length) return; // 토글 제목·구분선 같은 줄은 그대로
    if (!blocks.length) {
      let last = root.lastElementChild;
      if (!isPlainLine(last)) { last = document.createElement("div"); last.appendChild(document.createElement("br")); root.appendChild(last); }
      blocks = [last]; placeCaret(last, false);
    }
    const allTodo = blocks.length && blocks.every(isTodo);
    blocks.forEach((b) => { if (allTodo) b.removeAttribute("data-todo"); else if (!isTodo(b)) b.setAttribute("data-todo", "0"); });
  }

  function flip(b) { b.setAttribute("data-todo", b.getAttribute("data-todo") === "1" ? "0" : "1"); }

  function attach(root, onChange) {
    const HIT = 30; // 왼쪽 체크칸 영역(px)
    const hitTodo = (target, x) => {
      const b = target && target.closest ? target.closest("div[data-todo]") : null;
      if (!b || !root.contains(b)) return null;
      return x - b.getBoundingClientRect().left <= HIT ? b : null;
    };
    // 마우스: 체크칸을 누르면 체크/해제 (커서는 움직이지 않게)
    root.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      const b = hitTodo(e.target, e.clientX); if (!b) return;
      e.preventDefault(); flip(b); onChange();
    });
    // 터치: 체크칸을 톡 치면 체크/해제 (키보드가 올라오지 않게)
    root.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      const b = hitTodo(document.elementFromPoint(t.clientX, t.clientY) || e.target, t.clientX); if (!b) return;
      e.preventDefault(); flip(b); onChange();
    }, { passive: false });

    root.addEventListener("keydown", (e) => {
      if (e.isComposing || e.keyCode === 229) return; // 한글 조합 중에는 입력기에 맡겨요
      const sel = getSelection(); if (!sel.rangeCount) return;
      const b = blockOf(root, sel.anchorNode); if (!isTodo(b)) return;
      // Ctrl/⌘ + Enter: 지금 줄 체크/해제
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); flip(b); onChange(); return; }
      if (!sel.isCollapsed) return;
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        // 빈 항목에서 Enter → 체크리스트에서 빠져나와요
        if (!b.textContent.trim()) { b.removeAttribute("data-todo"); onChange(); return; }
        const r = sel.getRangeAt(0);
        const tail = document.createRange(); tail.setStart(r.startContainer, r.startOffset); tail.setEnd(b, b.childNodes.length);
        const frag = tail.extractContents();
        const nb = document.createElement("div"); nb.setAttribute("data-todo", "0"); nb.appendChild(frag);
        if (!nb.textContent) nb.replaceChildren(document.createElement("br"));
        if (!b.textContent) b.replaceChildren(document.createElement("br"));
        b.after(nb); placeCaret(nb, true); onChange();
        return;
      }
      if (e.key === "Backspace") {
        const r = sel.getRangeAt(0);
        const pre = document.createRange(); pre.setStart(b, 0); pre.setEnd(r.startContainer, r.startOffset);
        // 항목 맨 앞에서 지우기 → 체크칸만 없애고 일반 줄로
        if (pre.toString() === "") { e.preventDefault(); b.removeAttribute("data-todo"); onChange(); }
      }
    });
    // 브라우저가 직접 줄을 나눈 경우(일부 입력기) 새 줄은 체크 안 된 상태로
    root.addEventListener("input", (e) => {
      if (e.inputType !== "insertParagraph") return;
      const sel = getSelection(); const b = sel.rangeCount ? blockOf(root, sel.anchorNode) : null;
      if (isTodo(b) && b.getAttribute("data-todo") === "1" && isTodo(b.previousElementSibling)) b.setAttribute("data-todo", "0");
    });
  }

  // 목록에 보여 줄 진행도: { done, total }
  function stats(html) {
    if (!html || html.indexOf("data-todo") < 0) return null;
    const total = (html.match(/data-todo="[01]"/g) || []).length;
    if (!total) return null;
    return { done: (html.match(/data-todo="1"/g) || []).length, total };
  }

  window.IdeaTodo = { toggle, attach, stats, isTodo, blockOf, wrapLooseLines, placeCaret };
})();
