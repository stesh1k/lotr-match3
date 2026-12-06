(() => {
  const SAVE_KEY = "lotr_shire_save_v1";
  let save = JSON.parse(localStorage.getItem(SAVE_KEY) || '{"unlocked":1,"stars":{}}');
  const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));

  // DOM
  const $ = id => document.getElementById(id);
  const screenMap = $("screen-map"), screenGame = $("screen-game");
  const canvas = $("game-canvas"), ctx = canvas.getContext("2d");
  const modalStory = $("modal-story"), modalResult = $("modal-result"), modalChron = $("modal-chronicles");

  // Ассет фишек (сетка 3x2)
  const gemImg = new Image();
  gemImg.src = "img/gems.jpg";
  const GEM_COLORS = ["#f5c542", "#4cd964", "#5ac8fa", "#d8c8ff", "#70a1ff", "#ff5e3a"];

  // Состояние игры
  let cfg = null, grid = [], dark = [], chains = [], drops = [];
  let movesLeft = 0, progress = 0, busy = false, selected = null, touchStart = null;
  let cellSize = 46;
  const allyCharge = { sam: 0, gandalf: 0, merry: 0 };
  const ALLY_UNLOCK = { sam: 20, gandalf: 26, merry: 30 };

  // === КАРТА И СВИТКИ ===
  function renderMap() {
    const wrap = $("map-nodes");
    wrap.innerHTML = "";
    MAP_POINTS.forEach((pt, i) => {
      const lvl = i + 1;
      const btn = document.createElement("button");
      const locked = lvl > save.unlocked;
      const current = lvl === save.unlocked;
      btn.className = "level-node" + (locked ? " locked" : "") + (current ? " current" : "") + (STORY_SCROLLS[lvl] ? " story-mark" : "");
      btn.style.left = pt.x + "%";
      btn.style.top = pt.y + "%";
      const st = save.stars[lvl] || 0;
      btn.innerHTML = `<span>${lvl}</span>` + (st ? `<span class="node-stars">${"★".repeat(st)}</span>` : "");
      if (!locked) btn.onclick = () => startLevel(lvl);
      wrap.appendChild(btn);
    });
    setTimeout(() => {
      const cur = wrap.querySelector(".current");
      if (cur) cur.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
  }

  function openChronicles() {
    const list = $("chronicles-list");
    list.innerHTML = "";
    Object.keys(STORY_SCROLLS).forEach(k => {
      const lvl = Number(k);
      const item = document.createElement("div");
      item.className = "chron-item";
      if (lvl <= save.unlocked - 1 || save.stars[lvl]) {
        const s = STORY_SCROLLS[lvl];
        item.innerHTML = `<h4>Уровень ${lvl}: ${s.title}</h4><p>${s.short}</p>`;
      } else {
        item.innerHTML = `<h4>Уровень ${lvl}: ???</h4><p>Пройди уровень ${lvl}, чтобы открыть свиток.</p>`;
      }
      list.appendChild(item);
    });
    modalChron.classList.remove("hidden");
  }

  function showStory(lvl, onClose) {
    const s = STORY_SCROLLS[lvl];
    if (!s) return onClose && onClose();
    $("story-chapter").textContent = `УРОВЕНЬ ${lvl} — ХРОНИКИ ШИРА`;
    $("story-title").textContent = s.title;
    $("story-short").textContent = s.short;
    $("story-full").textContent = s.full;
    $("story-full").classList.add("hidden");
    $("btn-story-more").classList.remove("hidden");
    $("btn-story-more").onclick = () => {
      $("story-full").classList.remove("hidden");
      $("btn-story-more").classList.add("hidden");
    };
    $("btn-story-close").onclick = () => {
      modalStory.classList.add("hidden");
      onClose && onClose();
    };
    modalStory.classList.remove("hidden");
  }

  // === ЗАПУСК УРОВНЯ ===
  function startLevel(lvl) {
    cfg = getLevelConfig(lvl);
    movesLeft = cfg.moves;
    progress = 0;
    busy = false;
    selected = null;
    allyCharge.sam = allyCharge.gandalf = allyCharge.merry = 0;

    screenMap.classList.remove("active");
    screenGame.classList.add("active");

    const maxW = Math.min(window.innerWidth - 24, 380);
    cellSize = Math.floor(maxW / cfg.cols);
    canvas.width = cellSize * cfg.cols;
    canvas.height = cellSize * cfg.rows;

    const tut = $("tutorial-banner");
    if (cfg.tutorial) { tut.textContent = cfg.tutorial; tut.classList.remove("hidden"); }
    else tut.classList.add("hidden");

    initBoard();
    updateHUD();
    updateAlliesUI();
    draw();
  }

  function initBoard() {
    grid = Array.from({ length: cfg.rows }, () => Array(cfg.cols).fill(null));
    dark = Array.from({ length: cfg.rows }, () => Array(cfg.cols).fill(false));
    chains = Array.from({ length: cfg.rows }, () => Array(cfg.cols).fill(false));
    drops = [];

    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        let t;
        do {
          t = Math.floor(Math.random() * cfg.gemTypes);
        } while (
          (c >= 2 && grid[r][c-1].t === t && grid[r][c-2].t === t) ||
          (r >= 2 && grid[r-1][c].t === t && grid[r-2][c].t === t)
        );
        grid[r][c] = { t, sp: null };
      }
    }

    if (cfg.goalType === "darkness") placeRandomMask(dark, cfg.goalTarget);
    if (cfg.goalType === "chains") placeRandomMask(chains, cfg.goalTarget);
    if (cfg.goalType === "drop") {
      for (let i = 0; i < cfg.goalTarget; i++) {
        const c = (i * 2 + 1) % cfg.cols;
        grid[0][c] = { t: -1, sp: "drop" };
      }
    }
  }

  function placeRandomMask(mask, count) {
    let placed = 0;
    while (placed < count) {
      const r = 1 + Math.floor(Math.random() * (cfg.rows - 2));
      const c = Math.floor(Math.random() * cfg.cols);
      if (!mask[r][c]) { mask[r][c] = true; placed++; }
    }
  }

  // === ОТРИСОВКА ===
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        const x = c * cellSize, y = r * cellSize;
        ctx.fillStyle = dark[r][c] ? "rgba(35,10,45,0.85)" : ((r + c) % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.12)");
        ctx.fillRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
        if (dark[r][c]) {
          ctx.strokeStyle = "#a855f7";
          ctx.strokeRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
        }

        const cell = grid[r][c];
        if (!cell) continue;

        if (cell.sp === "drop") {
          ctx.font = `${Math.floor(cellSize * 0.62)}px serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("👑", x + cellSize / 2, y + cellSize / 2);
        } else {
          drawGem(cell, x, y);
        }

        if (chains[r][c]) {
          ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(x + 6, y + 6); ctx.lineTo(x + cellSize - 6, y + cellSize - 6);
          ctx.moveTo(x + cellSize - 6, y + 6); ctx.lineTo(x + 6, y + cellSize - 6);
          ctx.stroke(); ctx.lineWidth = 1;
        }

        if (selected && selected.r === r && selected.c === c) {
          ctx.strokeStyle = "#ffe37a"; ctx.lineWidth = 3;
          ctx.strokeRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
          ctx.lineWidth = 1;
        }
      }
    }
  }

  function drawGem(cell, x, y) {
    const pad = 4, s = cellSize - pad * 2;
    if (gemImg.complete && gemImg.naturalWidth > 0) {
      const col = cell.t % 3, row = Math.floor(cell.t / 3);
      const sw = gemImg.naturalWidth / 3, sh = gemImg.naturalHeight / 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x + cellSize / 2, y + cellSize / 2, s / 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(gemImg, col * sw + sw * 0.12, row * sh + sh * 0.08, sw * 0.76, sh * 0.76, x + pad, y + pad, s, s);
      ctx.restore();
    } else {
      ctx.fillStyle = GEM_COLORS[cell.t];
      ctx.beginPath();
      ctx.arc(x + cellSize / 2, y + cellSize / 2, s / 2 - 2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (cell.sp === "line" || cell.sp === "bomb" || cell.sp === "color") {
      ctx.strokeStyle = cell.sp === "color" ? "#fff" : "#ffe37a";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x + cellSize / 2, y + cellSize / 2, s / 2 - 1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.font = "bold 14px sans-serif"; ctx.fillStyle = "#fff";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(cell.sp === "line" ? "⚡" : cell.sp === "bomb" ? "💥" : "✦", x + cellSize / 2, y + cellSize / 2);
    }
  }

  // === ЛОГИКА ХОДОВ ===
  function getCellFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const p = e.touches ? e.touches[0] : e;
    const c = Math.floor((p.clientX - rect.left) / cellSize);
    const r = Math.floor((p.clientY - rect.top) / cellSize);
    if (r < 0 || r >= cfg.rows || c < 0 || c >= cfg.cols) return null;
    return { r, c };
  }

  canvas.addEventListener("pointerdown", e => {
    if (busy) return;
    const pos = getCellFromEvent(e);
    if (!pos || chains[pos.r][pos.c]) return;
    touchStart = { x: e.clientX, y: e.clientY, pos };
    if (selected && Math.abs(selected.r - pos.r) + Math.abs(selected.c - pos.c) === 1) {
      trySwap(selected, pos);
      selected = null;
    } else {
      selected = pos;
      draw();
    }
  });

  canvas.addEventListener("pointermove", e => {
    if (!touchStart || busy) return;
    const dx = e.clientX - touchStart.x, dy = e.clientY - touchStart.y;
    if (Math.hypot(dx, dy) < 18) return;
    const { r, c } = touchStart.pos;
    const nr = r + (Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) : 0);
    const nc = c + (Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0);
    touchStart = null; selected = null;
    if (nr >= 0 && nr < cfg.rows && nc >= 0 && nc < cfg.cols) trySwap({ r, c }, { r: nr, c: nc });
  });

  async function trySwap(a, b) {
    if (chains[a.r][a.c] || chains[b.r][b.c]) return;
    busy = true;
    [grid[a.r][a.c], grid[b.r][b.c]] = [grid[b.r][b.c], grid[a.r][a.c]];
    draw();

    const ca = grid[a.r][a.c], cb = grid[b.r][b.c];
    const comboBonus = ca && cb && ca.sp && cb.sp && ca.sp !== "drop" && cb.sp !== "drop";
    const colorSwap = (ca?.sp === "color" && cb?.sp !== "drop") || (cb?.sp === "color" && ca?.sp !== "drop");

    if (comboBonus || colorSwap) {
      movesLeft--;
      if (comboBonus) blastArea(a.r, a.c, 2);
      else {
        const targetT = ca.sp === "color" ? cb.t : ca.t;
        clearColor(targetT);
        grid[a.r][a.c] = grid[b.r][b.c] = null;
      }
      await settleBoard();
      checkEnd();
      return;
    }

    const matches = findMatches();
    if (!matches.length) {
      await delay(140);
      [grid[a.r][a.c], grid[b.r][b.c]] = [grid[b.r][b.c], grid[a.r][a.c]];
      draw(); busy = false;
      return;
    }

    movesLeft--;
    await processMatches(matches);
    await settleBoard();
    checkEnd();
  }

  function findMatches() {
    const sets = [];
    for (let r = 0; r < cfg.rows; r++) {
      let run = [{ r, c: 0 }];
      for (let c = 1; c <= cfg.cols; c++) {
        const prev = grid[r][c - 1], cur = c < cfg.cols ? grid[r][c] : null;
        if (cur && prev && cur.t >= 0 && cur.t === prev.t) run.push({ r, c });
        else { if (run.length >= 3) sets.push(run); run = [{ r, c }]; }
      }
    }
    for (let c = 0; c < cfg.cols; c++) {
      let run = [{ r: 0, c }];
      for (let r = 1; r <= cfg.rows; r++) {
        const prev = grid[r - 1][c], cur = r < cfg.rows ? grid[r][c] : null;
        if (cur && prev && cur.t >= 0 && cur.t === prev.t) run.push({ r, c });
        else { if (run.length >= 3) sets.push(run); run = [{ r, c }]; }
      }
    }
    return sets;
  }

  async function processMatches(sets) {
    const toClear = new Set();
    const spawns = [];
    sets.forEach(run => {
      run.forEach(p => toClear.add(`${p.r},${p.c}`));
      const mid = run[Math.floor(run.length / 2)];
      if (run.length >= 5) spawns.push({ r: mid.r, c: mid.c, t: grid[mid.r][mid.c].t, sp: "color" });
      else if (run.length === 4) spawns.push({ r: mid.r, c: mid.c, t: grid[mid.r][mid.c].t, sp: "line" });
    });

    toClear.forEach(key => {
      const [r, c] = key.split(",").map(Number);
      clearCell(r, c);
    });
    spawns.forEach(s => { grid[s.r][s.c] = { t: s.t, sp: s.sp }; });

    chargeAllies(toClear.size * 6);
    draw();
    await delay(160);
  }

  function clearCell(r, c) {
    const cell = grid[r][c];
    if (!cell || cell.sp === "drop") return;
    if (chains[r][c]) {
      chains[r][c] = false;
      if (cfg.goalType === "chains") progress++;
      return;
    }
    if (dark[r][c]) {
      dark[r][c] = false;
      if (cfg.goalType === "darkness") progress++;
    }
    if (cfg.goalType === "gems" && cell.t === cfg.targetGem) progress++;

    const sp = cell.sp;
    grid[r][c] = null;
    if (sp === "line") {
      for (let i = 0; i < cfg.cols; i++) clearCell(r, i);
    } else if (sp === "bomb") {
      blastArea(r, c, 1);
    }
  }

  function blastArea(cr, cc, rad) {
    for (let r = Math.max(0, cr - rad); r <= Math.min(cfg.rows - 1, cr + rad); r++)
      for (let c = Math.max(0, cc - rad); c <= Math.min(cfg.cols - 1, cc + rad); c++)
        clearCell(r, c);
  }

  function clearColor(t) {
    for (let r = 0; r < cfg.rows; r++)
      for (let c = 0; c < cfg.cols; c++)
        if (grid[r][c] && grid[r][c].t === t) clearCell(r, c);
  }

  async function settleBoard() {
    while (true) {
      // Гравитация
      for (let c = 0; c < cfg.cols; c++) {
        let wr = cfg.rows - 1;
        for (let r = cfg.rows - 1; r >= 0; r--) {
          if (grid[r][c]) {
            if (wr !== r) { grid[wr][c] = grid[r][c]; grid[r][c] = null; }
            wr--;
          }
        }
        for (let r = wr; r >= 0; r--) {
          grid[r][c] = { t: Math.floor(Math.random() * cfg.gemTypes), sp: null };
        }
      }
      // Проверка спуска артефактов
      if (cfg.goalType === "drop") {
        for (let c = 0; c < cfg.cols; c++) {
          if (grid[cfg.rows - 1][c]?.sp === "drop") {
            grid[cfg.rows - 1][c] = null;
            progress++;
          }
        }
      }
      draw(); updateHUD();
      await delay(140);
      const next = findMatches();
      if (!next.length) break;
      await processMatches(next);
    }
    busy = false;
  }

  // === СОЮЗНИКИ ===
  function chargeAllies(amount) {
    Object.keys(allyCharge).forEach(k => {
      if (cfg.level >= ALLY_UNLOCK[k]) allyCharge[k] = Math.min(100, allyCharge[k] + amount);
    });
    updateAlliesUI();
  }

  function updateAlliesUI() {
    document.querySelectorAll(".ally-card").forEach(btn => {
      const k = btn.dataset.ally;
      const unlocked = cfg.level >= ALLY_UNLOCK[k];
      btn.classList.toggle("locked", !unlocked);
      btn.classList.toggle("ready", unlocked && allyCharge[k] >= 100);
      $(`fill-${k}`).style.width = (unlocked ? allyCharge[k] : 0) + "%";
    });
  }

  document.querySelectorAll(".ally-card").forEach(btn => {
    btn.onclick = async () => {
      const k = btn.dataset.ally;
      if (busy || cfg.level < ALLY_UNLOCK[k] || allyCharge[k] < 100) return;
      busy = true; allyCharge[k] = 0; updateAlliesUI();
      if (k === "sam") {
        movesLeft += 3;
      } else if (k === "gandalf") {
        blastArea(Math.floor(cfg.rows / 2), Math.floor(cfg.cols / 2), 1);
      } else if (k === "merry") {
        clearColor(Math.floor(Math.random() * cfg.gemTypes));
      }
      await settleBoard();
      checkEnd();
    };
  });

  // === HUD И ФИНАЛ ===
  function updateHUD() {
    $("hud-level").textContent = cfg.level;
    $("hud-moves").textContent = movesLeft;
    const names = { gems: "РЕЛИКВИИ", darkness: "ТЬМА", chains: "ЦЕПИ", drop: "КОРОНЫ" };
    $("hud-goal-label").textContent = names[cfg.goalType];
    $("hud-goal-val").textContent = `${Math.min(progress, cfg.goalTarget)}/${cfg.goalTarget}`;
  }

  function checkEnd() {
    updateHUD();
    if (progress >= cfg.goalTarget) {
      const st = movesLeft >= 8 ? 3 : movesLeft >= 4 ? 2 : 1;
      save.stars[cfg.level] = Math.max(save.stars[cfg.level] || 0, st);
      if (cfg.level >= save.unlocked && cfg.level < 50) save.unlocked = cfg.level + 1;
      persist();

      const openRes = () => {
        $("result-title").textContent = "Победа!";
        $("result-stars").textContent = "★".repeat(st) + "☆".repeat(3 - st);
        $("result-desc").textContent = cfg.level === 50 ? "Глава I «Шир» пройдена!" : `Уровень ${cfg.level} завершён.`;
        $("btn-res-next").textContent = cfg.level < 50 ? "Следующий" : "На карту";
        $("btn-res-next").onclick = () => {
          modalResult.classList.add("hidden");
          if (cfg.level < 50) startLevel(cfg.level + 1); else goMap();
        };
        modalResult.classList.remove("hidden");
      };

      if (cfg.hasStory) showStory(cfg.level, openRes);
      else openRes();
    } else if (movesLeft <= 0) {
      $("result-title").textContent = "Ходы закончились";
      $("result-stars").textContent = "☆☆☆";
      $("result-desc").textContent = "Попробуй ещё раз — Шир верит в тебя!";
      $("btn-res-next").textContent = "Повторить";
      $("btn-res-next").onclick = () => {
        modalResult.classList.add("hidden");
        startLevel(cfg.level);
      };
      modalResult.classList.remove("hidden");
    }
  }

  function goMap() {
    modalResult.classList.add("hidden");
    screenGame.classList.remove("active");
    screenMap.classList.add("active");
    renderMap();
  }

  const delay = ms => new Promise(res => setTimeout(res, ms));
  $("btn-back").onclick = goMap;
  $("btn-res-map").onclick = goMap;
  $("btn-chronicles").onclick = openChronicles;
  $("btn-chron-close").onclick = () => modalChron.classList.add("hidden");
  window.onAndroidBack = () => { if (screenGame.classList.contains("active")) goMap(); };

  renderMap();
})();
