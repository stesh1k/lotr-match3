(() => {
  const SAVE_KEY = "lotr_middle_earth_v2";
  const LEGACY_KEY = "lotr_shire_save_v1";

  let save = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
  if (!save) {
    const old = JSON.parse(localStorage.getItem(LEGACY_KEY) || '{"unlocked":1,"stars":{}}');
    save = { unlocked: old.unlocked || 1, stars: old.stars || {}, testAll: false };
  }
  const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));

  const $ = id => document.getElementById(id);
  const screenMap = $("screen-map"), screenGame = $("screen-game");
  const canvas = $("game-canvas"), ctx = canvas.getContext("2d");
  const modalStory = $("modal-story"), modalResult = $("modal-result");
  const modalChron = $("modal-chronicles"), modalChapters = $("modal-chapters");

  const gemImg = new Image();
  gemImg.src = "img/gems.jpg";
  const GEM_COLORS = ["#f5c542", "#4cd964", "#5ac8fa", "#d8c8ff", "#ffffff", "#ff5e3a"];
  const GEM_NAMES = ["КОЛЬЦА", "ЛИСТЬЯ", "КЛИНКИ", "ФИАЛЫ", "ДРЕВА", "ОКО"];

  let cfg = null, grid = [], dark = [], chains = [], ice = [], activeMask = [];
  let movesLeft = 0, timeLeft = 0, timerId = null;
  let progress = 0, busy = false, selected = null, touchStart = null;
  let cellSize = 46, comboCount = 0;

  let currentChapter = getChapterForLevel(Math.min(save.unlocked, TOTAL_LEVELS));
  let currentStage = Math.floor((Math.min(save.unlocked, TOTAL_LEVELS) - currentChapter.startLevel) / 10);
  let chronTabChapter = currentChapter.id;

  const allyCharge = { sam: 0, gandalf: 0, merry: 0 };
  const ALLY_UNLOCK = { sam: 20, gandalf: 26, merry: 30 };

  const particles = [], rings = [], popups = [];
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  const easeOutBack = t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

  function setImgWithFallback(el, src, fallback) {
    el.onerror = () => {
      if (el.src && !el.src.endsWith(fallback)) el.src = fallback;
    };
    el.src = src;
  }

  function animate(ms, onFrame) {
    return new Promise(resolve => {
      const t0 = performance.now();
      function step(now) {
        const p = Math.min(1, (now - t0) / ms);
        onFrame(p);
        if (p < 1) requestAnimationFrame(step);
        else resolve();
      }
      requestAnimationFrame(step);
    });
  }

  function spawnParticles(r, c, color, count = 10) {
    const cx = c * cellSize + cellSize / 2, cy = r * cellSize + cellSize / 2;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1.4 + Math.random() * 3.4;
      particles.push({
        x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8,
        rad: 2.5 + Math.random() * 3, color, life: 1
      });
    }
  }

  function spawnRing(r, c, color, maxR) {
    rings.push({
      x: c * cellSize + cellSize / 2, y: r * cellSize + cellSize / 2,
      r: 8, maxR: maxR || cellSize * 2.2, color, life: 1
    });
  }

  function spawnPopup(r, c, text, color = "#ffe680") {
    popups.push({
      x: c * cellSize + cellSize / 2, y: r * cellSize + cellSize / 2,
      text, color, life: 1
    });
  }

  function stopTimer() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }

  function isLevelUnlocked(lvl) {
    if (save.testAll) return true;
    return lvl <= save.unlocked;
  }

  // === КАРТА ГЛАВЫ И ПЕРЕКЛЮЧАТЕЛЬ ЭТАПОВ ===
  $("btn-stage-prev").onclick = () => {
    if (currentStage > 0) { currentStage--; renderMap(); }
  };
  $("btn-stage-next").onclick = () => {
    const maxStages = Math.ceil(currentChapter.count / 10);
    if (currentStage < maxStages - 1) { currentStage++; renderMap(); }
  };

  function renderMap() {
    const wrap = $("map-nodes");
    wrap.innerHTML = "";
    const maxStages = Math.ceil(currentChapter.count / 10);
    if (currentStage >= maxStages) currentStage = 0;

    const startLvl = currentChapter.startLevel + currentStage * 10;
    const endLvl = Math.min(currentChapter.startLevel + currentChapter.count - 1, startLvl + 9);

    const mapSrc = (currentChapter.stageMaps && currentChapter.stageMaps[currentStage]) || currentChapter.mapImg;
    setImgWithFallback($("map-img"), mapSrc, "img/map_shire.jpg");

    const subName = (currentChapter.stageNames && currentChapter.stageNames[currentStage]) || currentChapter.name;
    $("btn-chapters").textContent = `Глава ${currentChapter.roman}: ${subName} ▾`;
    $("stage-label").textContent = `Этап ${currentStage + 1}/${maxStages} (${startLvl}–${endLvl})`;
    $("btn-stage-prev").disabled = currentStage === 0;
    $("btn-stage-next").disabled = currentStage >= maxStages - 1;

    ROAD_POINTS.forEach((pt, i) => {
      const lvl = startLvl + i;
      if (lvl > endLvl) return;
      const btn = document.createElement("button");
      const locked = !isLevelUnlocked(lvl);
      const current = lvl === save.unlocked;
      btn.className = "level-node" + (locked ? " locked" : "") + (current ? " current" : "") + (STORY_SCROLLS[lvl] ? " story-mark" : "");
      btn.style.left = pt.x + "%";
      btn.style.top = pt.y + "%";
      const st = save.stars[lvl] || 0;
      btn.innerHTML = `<span>${lvl}</span>` + (st ? `<span class="node-stars">${"★".repeat(st)}</span>` : "");
      if (!locked) btn.onclick = () => startLevel(lvl);
      wrap.appendChild(btn);
    });
  }

  // === КАРТА СРЕДИЗЕМЬЯ (ВЫБОР ГЛАВЫ) ===
  function openChaptersModal() {
    const list = $("chapters-list");
    list.innerHTML = "";
    CHAPTERS.forEach(ch => {
      const endLvl = ch.startLevel + ch.count - 1;
      const unlocked = isLevelUnlocked(ch.startLevel);
      let done = 0;
      for (let l = ch.startLevel; l <= endLvl; l++) {
        if (save.stars[l]) done++;
      }

      const item = document.createElement("div");
      item.className = "chapter-item" + (ch.id === currentChapter.id ? " active-chap" : "") + (!unlocked ? " locked" : "");
      item.innerHTML = `
        <div class="chap-info">
          <h4>Глава ${ch.roman}: ${ch.name} (${ch.count} ур.)</h4>
          <p>${ch.subtitle}</p>
          <p style="color:#b89e68;margin-top:2px;">• ${ch.mechanicDesc}</p>
        </div>
        <div class="chap-prog">
          <div>${unlocked ? "Открыто" : "🔒"}</div>
          <div>${done}/${ch.count}</div>
        </div>
      `;
      if (unlocked) {
        item.onclick = () => {
          currentChapter = ch;
          const targetLvl = (save.unlocked >= ch.startLevel && save.unlocked <= endLvl) ? save.unlocked : ch.startLevel;
          currentStage = Math.floor((targetLvl - ch.startLevel) / 10);
          modalChapters.classList.add("hidden");
          renderMap();
        };
      }
      list.appendChild(item);
    });
    $("btn-unlock-all").textContent = save.testAll ? "✅ Все главы открыты" : "🔓 Открыть главы (тест)";
    modalChapters.classList.remove("hidden");
  }

  $("btn-chapters").onclick = openChaptersModal;
  $("btn-chap-close").onclick = () => modalChapters.classList.add("hidden");
  $("btn-unlock-all").onclick = () => {
    save.testAll = !save.testAll;
    persist();
    openChaptersModal();
    renderMap();
  };

  // === СЮЖЕТНЫЕ СВИТКИ ===
  function openChronicles() {
    const tabs = $("chron-tabs");
    tabs.innerHTML = "";
    CHAPTERS.forEach(ch => {
      const b = document.createElement("button");
      b.className = "chron-tab" + (ch.id === chronTabChapter ? " active" : "");
      b.textContent = `Гл. ${ch.roman}`;
      b.onclick = () => { chronTabChapter = ch.id; openChronicles(); };
      tabs.appendChild(b);
    });

    const ch = CHAPTERS.find(c => c.id === chronTabChapter) || CHAPTERS[0];
    const endLvl = ch.startLevel + ch.count - 1;
    const list = $("chronicles-list");
    list.innerHTML = "";

    Object.keys(STORY_SCROLLS).map(Number).sort((a, b) => a - b).forEach(lvl => {
      if (lvl < ch.startLevel || lvl > endLvl) return;
      const item = document.createElement("div");
      item.className = "chron-item";
      if (lvl <= save.unlocked - 1 || save.stars[lvl] || save.testAll) {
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
    const ch = getChapterForLevel(lvl);
    $("story-chapter").textContent = `УРОВЕНЬ ${lvl} — ГЛАВА ${ch.roman}: ${ch.name.toUpperCase()}`;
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
    stopTimer();
    cfg = getLevelConfig(lvl);
    currentChapter = cfg.chapter;
    setImgWithFallback($("game-bg"), cfg.chapter.bgImg, "img/bg_shire.jpg");

    movesLeft = cfg.moves;
    timeLeft = cfg.timeLimit;
    progress = 0; busy = false; selected = null; comboCount = 0;
    particles.length = rings.length = popups.length = 0;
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

    if (cfg.timeLimit > 0) {
      timerId = setInterval(() => {
        if (!screenGame.classList.contains("active")) return stopTimer();
        timeLeft--;
        updateHUD();
        if (timeLeft <= 0) {
          stopTimer();
          checkEnd(true);
        }
      }, 1000);
    }
  }

  function makeGem(t, sp = null) {
    return { t, sp, ox: 0, oy: 0, scale: 1, alpha: 1 };
  }

  function isCellOpen(r, c) {
    return r >= 0 && r < cfg.rows && c >= 0 && c < cfg.cols && activeMask[r][c] === 1;
  }

  function initBoard() {
    activeMask = cfg.mask
      ? cfg.mask.map(row => [...row])
      : Array.from({ length: cfg.rows }, () => Array(cfg.cols).fill(1));

    grid = Array.from({ length: cfg.rows }, () => Array(cfg.cols).fill(null));
    dark = Array.from({ length: cfg.rows }, () => Array(cfg.cols).fill(0));
    chains = Array.from({ length: cfg.rows }, () => Array(cfg.cols).fill(false));
    ice = Array.from({ length: cfg.rows }, () => Array(cfg.cols).fill(false));

    fillRandomGems();

    if (cfg.goalType === "darkness") {
      placeRandomMask(dark, cfg.goalTarget, cfg.doubleDark ? 2 : 1);
    } else if (cfg.doubleDark) {
      placeRandomMask(dark, Math.min(10, 4 + cfg.chapter.id), 2);
    }

    if (cfg.goalType === "chains") {
      placeRandomMask(chains, cfg.goalTarget, true);
    } else if (cfg.chapter.id >= 3 && cfg.level % 4 === 0) {
      placeRandomMask(chains, Math.min(8, 3 + cfg.chapter.id), true);
    }

    if (cfg.goalType === "ice") {
      placeRandomMask(ice, cfg.goalTarget, true);
    } else if (cfg.chapter.id >= 2 && cfg.level % 5 === 2) {
      placeRandomMask(ice, Math.min(8, 3 + cfg.chapter.id), true);
    }

    if (cfg.goalType === "drop") {
      let placed = 0;
      for (let i = 0; i < cfg.cols && placed < cfg.goalTarget; i++) {
        const c = (i * 2 + 1) % cfg.cols;
        for (let r = 0; r < cfg.rows; r++) {
          if (isCellOpen(r, c)) {
            grid[r][c] = makeGem(-1, "drop");
            chains[r][c] = false;
            ice[r][c] = false;
            placed++;
            break;
          }
        }
      }
    }

    if (!hasPossibleMoves()) fillRandomGems();

    const starts = grid.map(row => row.map(g => {
      if (!g) return 0;
      const oy = -cellSize * 4 * Math.random() - cellSize;
      g.oy = oy;
      return oy;
    }));
    animate(340, p => {
      const k = 1 - easeOutCubic(p);
      for (let r = 0; r < cfg.rows; r++)
        for (let c = 0; c < cfg.cols; c++)
          if (grid[r][c]) grid[r][c].oy = starts[r][c] * k;
    });
  }

  function fillRandomGems() {
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        if (!isCellOpen(r, c)) { grid[r][c] = null; continue; }
        if (grid[r][c]?.sp === "drop") continue;
        let t, guard = 0;
        do {
          t = Math.floor(Math.random() * cfg.gemTypes);
          guard++;
        } while (
          guard < 25 && (
            (c >= 2 && grid[r][c-1]?.t === t && grid[r][c-2]?.t === t) ||
            (r >= 2 && grid[r-1][c]?.t === t && grid[r-2][c]?.t === t)
          )
        );
        grid[r][c] = makeGem(t);
      }
    }
  }

  function placeRandomMask(mask, count, val) {
    let placed = 0, tries = 0;
    while (placed < count && tries < 300) {
      tries++;
      const r = Math.floor(Math.random() * cfg.rows);
      const c = Math.floor(Math.random() * cfg.cols);
      if (!isCellOpen(r, c) || grid[r][c]?.sp === "drop") continue;
      if (!mask[r][c]) {
        mask[r][c] = val;
        placed++;
      }
    }
  }

  // === РЕНДЕР 60 FPS ===
  function renderLoop(now) {
    if (screenGame.classList.contains("active") && cfg) {
      draw(now || 0);
    }
    requestAnimationFrame(renderLoop);
  }
  requestAnimationFrame(renderLoop);

  function draw(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pulse = 1 + Math.sin(now / 180) * 0.06;

    // 1. Клетки поля и каменные завалы
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        const x = c * cellSize, y = r * cellSize;
        if (!isCellOpen(r, c)) {
          ctx.fillStyle = "rgba(42,38,34,0.88)";
          ctx.fillRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
          ctx.strokeStyle = "#5c5346";
          ctx.strokeRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
          continue;
        }
        const dLvl = dark[r][c];
        ctx.fillStyle = dLvl === 2
          ? "rgba(88,18,125,0.9)"
          : dLvl === 1
          ? "rgba(45,12,60,0.86)"
          : ((r + c) % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.14)");
        ctx.fillRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
        if (dLvl > 0) {
          ctx.strokeStyle = dLvl === 2 ? "#e879f9" : "#a855f7";
          ctx.lineWidth = dLvl === 2 ? 2 : 1;
          ctx.strokeRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
          ctx.lineWidth = 1;
        }
      }
    }

    // 2. Фишки, лёд и цепи
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        const cell = grid[r][c];
        if (!cell) continue;
        const isSel = selected && selected.r === r && selected.c === c;
        const cx = c * cellSize + cellSize / 2 + cell.ox;
        const cy = r * cellSize + cellSize / 2 + cell.oy;
        const sc = cell.scale * (isSel ? pulse * 1.07 : (cell.sp ? pulse : 1));

        ctx.save();
        ctx.globalAlpha = Math.max(0, cell.alpha);
        ctx.translate(cx, cy);
        ctx.scale(sc, sc);

        if (cell.sp === "drop") {
          ctx.font = `${Math.floor(cellSize * 0.62)}px serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("👑", 0, 0);
        } else {
          drawGem(cell);
        }
        ctx.restore();

        // Лёд Карадраса
        if (ice[r][c]) {
          const x = c * cellSize, y = r * cellSize;
          ctx.fillStyle = "rgba(147, 226, 255, 0.36)";
          ctx.fillRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
          ctx.strokeStyle = "#bae6fd"; ctx.lineWidth = 2;
          ctx.strokeRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
          ctx.lineWidth = 1;
        }

        // Цепи Назгулов
        if (chains[r][c]) {
          const x = c * cellSize, y = r * cellSize;
          ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(x + 6, y + 6); ctx.lineTo(x + cellSize - 6, y + cellSize - 6);
          ctx.moveTo(x + cellSize - 6, y + 6); ctx.lineTo(x + 6, y + cellSize - 6);
          ctx.stroke(); ctx.lineWidth = 1;
        }

        if (isSel) {
          ctx.strokeStyle = "#ffe37a"; ctx.lineWidth = 3;
          ctx.strokeRect(c * cellSize + 3, r * cellSize + 3, cellSize - 6, cellSize - 6);
          ctx.lineWidth = 1;
        }
      }
    }

    // 3. Ударные волны
    for (let i = rings.length - 1; i >= 0; i--) {
      const rg = rings[i];
      rg.life -= 0.05;
      rg.r += (rg.maxR - rg.r) * 0.22;
      if (rg.life <= 0) { rings.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = rg.life;
      ctx.strokeStyle = rg.color; ctx.lineWidth = 4 * rg.life;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // 4. Частицы
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.14;
      pt.life -= 0.035;
      if (pt.life <= 0) { particles.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = pt.life;
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.rad * pt.life, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 5. Всплывающий текст
    for (let i = popups.length - 1; i >= 0; i--) {
      const pp = popups[i];
      pp.y -= 0.9; pp.life -= 0.024;
      if (pp.life <= 0) { popups.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = pp.life;
      ctx.font = "bold 16px Georgia"; ctx.textAlign = "center";
      ctx.strokeStyle = "#1a1105"; ctx.lineWidth = 3;
      ctx.strokeText(pp.text, pp.x, pp.y);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x, pp.y);
      ctx.restore();
    }
  }

  function drawGem(cell) {
    const s = cellSize - 8;
    if (gemImg.complete && gemImg.naturalWidth > 0) {
      const col = cell.t % 3, row = Math.floor(cell.t / 3);
      const sw = gemImg.naturalWidth / 3, sh = gemImg.naturalHeight / 2;
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, s / 2, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(gemImg, col * sw + sw * 0.12, row * sh + sh * 0.08, sw * 0.76, sh * 0.76, -s / 2, -s / 2, s, s);
      ctx.restore();
    } else {
      ctx.fillStyle = GEM_COLORS[cell.t];
      ctx.beginPath(); ctx.arc(0, 0, s / 2 - 2, 0, Math.PI * 2); ctx.fill();
    }

    if (cell.sp === "line" || cell.sp === "bomb" || cell.sp === "color") {
      ctx.strokeStyle = cell.sp === "color" ? "#fff" : "#ffe37a";
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, s / 2 - 1, 0, Math.PI * 2); ctx.stroke();
      ctx.font = "bold 14px sans-serif"; ctx.fillStyle = "#fff";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(cell.sp === "line" ? "⚡" : cell.sp === "bomb" ? "💥" : "✦", 0, 0);
    }
  }

  // === СВАЙПЫ И ЛОГИКА ===
  function canMoveCell(r, c) {
    return isCellOpen(r, c) && grid[r][c] && !chains[r][c] && !ice[r][c];
  }

  function getCellFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const p = e.touches ? e.touches[0] : e;
    const c = Math.floor((p.clientX - rect.left) / cellSize);
    const r = Math.floor((p.clientY - rect.top) / cellSize);
    return isCellOpen(r, c) ? { r, c } : null;
  }

  canvas.addEventListener("pointerdown", e => {
    if (busy) return;
    const pos = getCellFromEvent(e);
    if (!pos || !canMoveCell(pos.r, pos.c)) return;
    touchStart = { x: e.clientX, y: e.clientY, pos };
    if (selected && Math.abs(selected.r - pos.r) + Math.abs(selected.c - pos.c) === 1) {
      const prev = selected; selected = null;
      trySwap(prev, pos);
    } else {
      selected = pos;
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
    if (canMoveCell(nr, nc)) trySwap({ r, c }, { r: nr, c: nc });
  });

  canvas.addEventListener("pointerup", () => { touchStart = null; });
  canvas.addEventListener("pointercancel", () => { touchStart = null; });

  async function animateSwap(a, b) {
    const ca = grid[a.r][a.c], cb = grid[b.r][b.c];
    const dx = (b.c - a.c) * cellSize, dy = (b.r - a.r) * cellSize;
    await animate(150, p => {
      const e = easeOutCubic(p);
      if (ca) { ca.ox = dx * e; ca.oy = dy * e; }
      if (cb) { cb.ox = -dx * e; cb.oy = -dy * e; }
    });
    if (ca) ca.ox = ca.oy = 0;
    if (cb) cb.ox = cb.oy = 0;
  }

  async function trySwap(a, b) {
    if (!canMoveCell(a.r, a.c) || !canMoveCell(b.r, b.c)) return;
    busy = true; comboCount = 0;
    await animateSwap(a, b);
    [grid[a.r][a.c], grid[b.r][b.c]] = [grid[b.r][b.c], grid[a.r][a.c]];

    const ca = grid[a.r][a.c], cb = grid[b.r][b.c];
    const comboBonus = ca && cb && ca.sp && cb.sp && ca.sp !== "drop" && cb.sp !== "drop";
    const colorSwap = (ca?.sp === "color" && cb?.sp !== "drop") || (cb?.sp === "color" && ca?.sp !== "drop");

    if (comboBonus || colorSwap) {
      if (!cfg.timeLimit) movesLeft--;
      if (cfg.goalType === "combos") progress++;
      spawnRing(a.r, a.c, "#ffe37a", cellSize * 3);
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
      await animateSwap(a, b);
      [grid[a.r][a.c], grid[b.r][b.c]] = [grid[b.r][b.c], grid[a.r][a.c]];
      busy = false;
      return;
    }

    if (!cfg.timeLimit) movesLeft--;
    await processMatches(matches);
    await settleBoard();
    checkEnd();
  }

  function findMatches() {
    const sets = [];
    for (let r = 0; r < cfg.rows; r++) {
      let run = [];
      for (let c = 0; c <= cfg.cols; c++) {
        const cur = c < cfg.cols ? grid[r][c] : null;
        if (cur && cur.t >= 0 && (!run.length || cur.t === grid[run[0].r][run[0].c].t)) {
          run.push({ r, c });
        } else {
          if (run.length >= 3) sets.push(run);
          run = cur && cur.t >= 0 ? [{ r, c }] : [];
        }
      }
    }
    for (let c = 0; c < cfg.cols; c++) {
      let run = [];
      for (let r = 0; r <= cfg.rows; r++) {
        const cur = r < cfg.rows ? grid[r][c] : null;
        if (cur && cur.t >= 0 && (!run.length || cur.t === grid[run[0].r][run[0].c].t)) {
          run.push({ r, c });
        } else {
          if (run.length >= 3) sets.push(run);
          run = cur && cur.t >= 0 ? [{ r, c }] : [];
        }
      }
    }
    return sets;
  }

  function hasPossibleMoves() {
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        if (!canMoveCell(r, c) || grid[r][c].sp === "drop") continue;
        const a = grid[r][c];
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const nr = r + dr, nc = c + dc;
          if (!canMoveCell(nr, nc) || grid[nr][nc].sp === "drop") continue;
          const b = grid[nr][nc];
          if (a.sp === "color" || b.sp === "color" || (a.sp && b.sp)) return true;
          [grid[r][c], grid[nr][nc]] = [b, a];
          const ok = findMatches().length > 0;
          [grid[r][c], grid[nr][nc]] = [a, b];
          if (ok) return true;
        }
      }
    }
    return false;
  }

  async function shuffleBoard() {
    spawnPopup(Math.floor(cfg.rows / 2), Math.floor(cfg.cols / 2), "Нет ходов! Сброс...", "#ffd95e");
    await animate(260, p => {
      const s = 1 - p * 0.85;
      for (let r = 0; r < cfg.rows; r++)
        for (let c = 0; c < cfg.cols; c++)
          if (grid[r][c] && grid[r][c].sp !== "drop") grid[r][c].scale = s;
    });
    let tries = 0;
    do {
      fillRandomGems();
      tries++;
    } while (!hasPossibleMoves() && tries < 25);
    await animate(260, p => {
      const s = 0.15 + easeOutBack(p) * 0.85;
      for (let r = 0; r < cfg.rows; r++)
        for (let c = 0; c < cfg.cols; c++)
          if (grid[r][c] && grid[r][c].sp !== "drop") grid[r][c].scale = s;
    });
    for (let r = 0; r < cfg.rows; r++)
      for (let c = 0; c < cfg.cols; c++)
        if (grid[r][c]) grid[r][c].scale = 1;
  }

  async function processMatches(sets) {
    comboCount++;
    const toClear = new Set(), spawns = [];
    const cellCount = {};

    sets.forEach(run => {
      run.forEach(p => {
        const k = `${p.r},${p.c}`;
        toClear.add(k);
        cellCount[k] = (cellCount[k] || 0) + 1;
      });
    });

    // Пересечения Г или Т -> Бомба 3x3
    const cornerKeys = new Set();
    Object.keys(cellCount).forEach(k => {
      if (cellCount[k] >= 2) {
        cornerKeys.add(k);
        const [r, c] = k.split(",").map(Number);
        spawns.push({ r, c, t: grid[r][c].t, sp: "bomb" });
      }
    });

    sets.forEach(run => {
      if (run.some(p => cornerKeys.has(`${p.r},${p.c}`))) return;
      const mid = run[Math.floor(run.length / 2)];
      if (run.length >= 5) spawns.push({ r: mid.r, c: mid.c, t: grid[mid.r][mid.c].t, sp: "color" });
      else if (run.length === 4) spawns.push({ r: mid.r, c: mid.c, t: grid[mid.r][mid.c].t, sp: "line" });
    });

    const cells = [...toClear].map(k => k.split(",").map(Number));
    if (comboCount >= 2 && cells.length) {
      spawnPopup(cells[0][0], cells[0][1], `Комбо x${comboCount}!`, "#ffd95e");
    }

    // Соседний лёд тоже тает от совпадения рядом
    const meltIce = new Set();
    cells.forEach(([r, c]) => {
      [[0,1],[0,-1],[1,0],[-1,0]].forEach(([dr, dc]) => {
        const nr = r + dr, nc = c + dc;
        if (isCellOpen(nr, nc) && ice[nr][nc]) meltIce.add(`${nr},${nc}`);
      });
    });

    await animate(170, p => {
      const s = 1 - easeOutCubic(p);
      cells.forEach(([r, c]) => {
        if (grid[r][c] && !chains[r][c] && !ice[r][c]) {
          grid[r][c].scale = Math.max(0.05, s);
          grid[r][c].alpha = s;
        }
      });
    });

    cells.forEach(([r, c]) => clearCell(r, c));
    meltIce.forEach(k => {
      const [r, c] = k.split(",").map(Number);
      if (ice[r][c]) {
        ice[r][c] = false;
        spawnParticles(r, c, "#bae6fd", 10);
        if (cfg.goalType === "ice") progress++;
      }
    });

    spawns.forEach(s => {
      if (!chains[s.r][s.c] && !ice[s.r][s.c]) {
        grid[s.r][s.c] = makeGem(s.t, s.sp);
        spawnRing(s.r, s.c, "#ffe37a", cellSize * 1.4);
        if (cfg.goalType === "combos") progress++;
      }
    });

    chargeAllies(cells.length * 6);
    updateHUD();
  }

  function clearCell(r, c) {
    if (!isCellOpen(r, c)) return;
    const cell = grid[r][c];
    if (!cell || cell.sp === "drop") return;

    if (ice[r][c]) {
      ice[r][c] = false;
      cell.scale = 1; cell.alpha = 1;
      spawnParticles(r, c, "#bae6fd", 12);
      if (cfg.goalType === "ice") progress++;
      return;
    }

    if (chains[r][c]) {
      chains[r][c] = false;
      cell.scale = 1; cell.alpha = 1;
      spawnParticles(r, c, "#e2e8f0", 12);
      if (cfg.goalType === "chains") progress++;
      return;
    }

    if (dark[r][c] > 0) {
      dark[r][c]--;
      spawnParticles(r, c, "#c084fc", 10);
      if (dark[r][c] === 0 && cfg.goalType === "darkness") progress++;
    }

    if (cfg.goalType === "gems" && cell.t === cfg.targetGem) progress++;

    spawnParticles(r, c, GEM_COLORS[cell.t] || "#ffe37a", 8);
    const sp = cell.sp;
    grid[r][c] = null;

    if (sp === "line") {
      spawnRing(r, c, "#5ac8fa", cellSize * 3.2);
      for (let i = 0; i < cfg.cols; i++) clearCell(r, i);
    } else if (sp === "bomb") {
      spawnRing(r, c, "#ff9f43", cellSize * 2.4);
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
      const falling = [];
      for (let c = 0; c < cfg.cols; c++) {
        const openRows = [];
        for (let r = 0; r < cfg.rows; r++) {
          if (isCellOpen(r, c)) openRows.push(r);
        }
        let wi = openRows.length - 1;
        for (let i = openRows.length - 1; i >= 0; i--) {
          const r = openRows[i];
          if (grid[r][c]) {
            const targetR = openRows[wi];
            if (targetR !== r) {
              const g = grid[r][c];
              const dy = (targetR - r) * cellSize;
              grid[targetR][c] = g;
              grid[r][c] = null;
              g.oy = -dy;
              falling.push({ g, startOy: -dy });
            }
            wi--;
          }
        }
        for (let i = wi; i >= 0; i--) {
          const targetR = openRows[i];
          const g = makeGem(Math.floor(Math.random() * cfg.gemTypes));
          const dy = (wi + 1) * cellSize + (wi - i) * 10;
          g.oy = -dy;
          grid[targetR][c] = g;
          falling.push({ g, startOy: -dy });
        }
      }

      if (falling.length) {
        await animate(230, p => {
          const k = 1 - easeOutBack(p);
          falling.forEach(item => { item.g.oy = item.startOy * Math.max(0, k); });
        });
        falling.forEach(item => { item.g.oy = 0; });
      }

      if (cfg.goalType === "drop") {
        for (let c = 0; c < cfg.cols; c++) {
          let bottomR = -1;
          for (let r = cfg.rows - 1; r >= 0; r--) {
            if (isCellOpen(r, c)) { bottomR = r; break; }
          }
          if (bottomR >= 0 && grid[bottomR][c]?.sp === "drop") {
            spawnParticles(bottomR, c, "#ffd754", 16);
            grid[bottomR][c] = null;
            progress++;
          }
        }
      }

      updateHUD();
      const next = findMatches();
      if (!next.length) break;
      await processMatches(next);
    }

    if (progress < cfg.goalTarget && (cfg.timeLimit ? timeLeft > 0 : movesLeft > 0) && !hasPossibleMoves()) {
      await shuffleBoard();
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
      const midR = Math.floor(cfg.rows / 2), midC = Math.floor(cfg.cols / 2);
      if (k === "sam") {
        if (cfg.timeLimit) {
          timeLeft += 10;
          spawnPopup(midR, midC, "+10 СЕК!", "#4cd964");
        } else {
          movesLeft += 3;
          spawnPopup(midR, midC, "+3 ХОДА!", "#4cd964");
        }
      } else if (k === "gandalf") {
        spawnRing(midR, midC, "#ffe37a", cellSize * 3.5);
        spawnPopup(midR, midC, "Удар посохом!", "#ffe37a");
        blastArea(midR, midC, 1);
      } else if (k === "merry") {
        spawnRing(midR, midC, "#ff5e3a", cellSize * 3.8);
        spawnPopup(midR, midC, "Фейерверк!", "#ff9f43");
        clearColor(Math.floor(Math.random() * cfg.gemTypes));
      }
      await settleBoard();
      checkEnd();
    };
  });

  // === HUD И ФИНАЛ ===
  function updateHUD() {
    $("hud-level").textContent = cfg.level;
    if (cfg.timeLimit > 0) {
      $("hud-moves-label").textContent = "ВРЕМЯ";
      $("hud-moves").textContent = `${Math.max(0, timeLeft)}с`;
    } else {
      $("hud-moves-label").textContent = "ХОДЫ";
      $("hud-moves").textContent = movesLeft;
    }
    const names = {
      gems: GEM_NAMES[cfg.targetGem] || "РЕЛИКВИИ",
      darkness: "ТЬМА",
      chains: "ЦЕПИ",
      drop: "КОРОНЫ",
      combos: "БОНУСЫ",
      ice: "ЛЁД"
    };
    $("hud-goal-label").textContent = names[cfg.goalType];
    $("hud-goal-val").textContent = `${Math.min(progress, cfg.goalTarget)}/${cfg.goalTarget}`;
  }

  function checkEnd(timeOut = false) {
    updateHUD();
    if (progress >= cfg.goalTarget) {
      stopTimer();
      const left = cfg.timeLimit > 0 ? timeLeft : movesLeft;
      const st = cfg.timeLimit > 0
        ? (left >= 18 ? 3 : left >= 8 ? 2 : 1)
        : (left >= 6 ? 3 : left >= 3 ? 2 : 1);
      save.stars[cfg.level] = Math.max(save.stars[cfg.level] || 0, st);
      if (cfg.level >= save.unlocked && cfg.level < TOTAL_LEVELS) {
        save.unlocked = cfg.level + 1;
      }
      const nextCh = getChapterForLevel(Math.min(cfg.level + 1, TOTAL_LEVELS));
      currentChapter = nextCh;
      currentStage = Math.floor((Math.min(cfg.level + 1, TOTAL_LEVELS) - nextCh.startLevel) / 10);
      persist();

      const chEnd = cfg.chapter.startLevel + cfg.chapter.count - 1;
      const isChapterFinal = cfg.level === chEnd;

      const openRes = () => {
        $("result-title").textContent = cfg.level === TOTAL_LEVELS ? "Средиземье спасено!" : "Победа!";
        $("result-stars").textContent = "★".repeat(st) + "☆".repeat(3 - st);
        $("result-desc").textContent = isChapterFinal
          ? `Глава ${cfg.chapter.roman} «${cfg.chapter.name}» пройдена!`
          : `Уровень ${cfg.level} завершён.`;
        $("btn-res-next").textContent = cfg.level < TOTAL_LEVELS ? "Следующий" : "На карту";
        $("btn-res-next").onclick = () => {
          modalResult.classList.add("hidden");
          if (cfg.level < TOTAL_LEVELS) startLevel(cfg.level + 1);
          else goMap();
        };
        modalResult.classList.remove("hidden");
      };
      if (cfg.hasStory) showStory(cfg.level, openRes);
      else openRes();
    } else if (timeOut || (!cfg.timeLimit && movesLeft <= 0)) {
      stopTimer();
      busy = true;
      $("result-title").textContent = timeOut ? "Время вышло!" : "Ходы закончились";
      $("result-stars").textContent = "☆☆☆";
      $("result-desc").textContent = "Попробуй ещё раз — Средиземье верит в тебя!";
      $("btn-res-next").textContent = "Повторить";
      $("btn-res-next").onclick = () => {
        modalResult.classList.add("hidden");
        startLevel(cfg.level);
      };
      modalResult.classList.remove("hidden");
    }
  }

  function goMap() {
    stopTimer();
    modalResult.classList.add("hidden");
    screenGame.classList.remove("active");
    screenMap.classList.add("active");
    renderMap();
  }

  $("btn-back").onclick = goMap;
  $("btn-res-map").onclick = goMap;
  $("btn-chronicles").onclick = openChronicles;
  $("btn-chron-close").onclick = () => modalChron.classList.add("hidden");
  window.onAndroidBack = () => {
    if (!modalChapters.classList.contains("hidden")) modalChapters.classList.add("hidden");
    else if (!modalChron.classList.contains("hidden")) modalChron.classList.add("hidden");
    else if (screenGame.classList.contains("active")) goMap();
  };

  renderMap();
})();
