(() => {
  const SAVE_KEY = "lotr_shire_save_v1";
  let save = JSON.parse(localStorage.getItem(SAVE_KEY) || '{"unlocked":1,"stars":{}}');
  const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));

  const $ = id => document.getElementById(id);
  const screenMap = $("screen-map"), screenGame = $("screen-game");
  const canvas = $("game-canvas"), ctx = canvas.getContext("2d");
  const modalStory = $("modal-story"), modalResult = $("modal-result"), modalChron = $("modal-chronicles");

  const gemImg = new Image();
  gemImg.src = "img/gems.jpg";
  const GEM_COLORS = ["#f5c542", "#4cd964", "#5ac8fa", "#d8c8ff", "#ffffff", "#ff5e3a"];

  const STAGE_MAPS = [
    "img/map_shire.jpg",
    "img/map_shire_2.jpg",
    "img/map_shire_3.jpg",
    "img/map_shire_4.jpg",
    "img/map_shire_5.jpg"
  ];
  const STAGE_NAMES = [
    "Хоббитон",
    "Поля Мэггота",
    "Переправа",
    "Вековечный лес",
    "Бри и Заветерь"
  ];

  let cfg = null, grid = [], dark = [], chains = [];
  let movesLeft = 0, progress = 0, busy = false, selected = null, touchStart = null;
  let cellSize = 46, comboCount = 0;
  let currentStage = Math.floor((save.unlocked - 1) / 10);
  const allyCharge = { sam: 0, gandalf: 0, merry: 0 };
  const ALLY_UNLOCK = { sam: 20, gandalf: 26, merry: 30 };

  const particles = [], rings = [], popups = [];
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  const easeOutBack = t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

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

  const stageNav = document.createElement("div");
  stageNav.className = "stage-nav";
  stageNav.innerHTML = `
    <button id="btn-stage-prev" class="stage-btn">◀</button>
    <span id="stage-label" class="stage-label">Этап 1 (1–10)</span>
    <button id="btn-stage-next" class="stage-btn">▶</button>
  `;
  screenMap.appendChild(stageNav);

  $("btn-stage-prev").onclick = () => { if (currentStage > 0) { currentStage--; renderMap(); } };
  $("btn-stage-next").onclick = () => { if (currentStage < 4) { currentStage++; renderMap(); } };

  function renderMap() {
    const wrap = $("map-nodes");
    wrap.innerHTML = "";
    const startLvl = currentStage * 10 + 1;

    document.querySelector(".map-img").src = STAGE_MAPS[currentStage];
    document.querySelector(".title-badge").textContent = `Глава I: ${STAGE_NAMES[currentStage]}`;
    $("stage-label").textContent = `Этап ${currentStage + 1} (${startLvl}–${startLvl + 9})`;
    $("btn-stage-prev").disabled = currentStage === 0;
    $("btn-stage-next").disabled = currentStage === 4;

    ROAD_POINTS.forEach((pt, i) => {
      const lvl = startLvl + i;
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

  function startLevel(lvl) {
    cfg = getLevelConfig(lvl);
    movesLeft = cfg.moves;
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
  }

  function makeGem(t, sp = null) {
    return { t, sp, ox: 0, oy: 0, scale: 1, alpha: 1 };
  }

  function initBoard() {
    grid = Array.from({ length: cfg.rows }, () => Array(cfg.cols).fill(null));
    dark = Array.from({ length: cfg.rows }, () => Array(cfg.cols).fill(false));
    chains = Array.from({ length: cfg.rows }, () => Array(cfg.cols).fill(false));

    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        let t;
        do {
          t = Math.floor(Math.random() * cfg.gemTypes);
        } while (
          (c >= 2 && grid[r][c-1].t === t && grid[r][c-2].t === t) ||
          (r >= 2 && grid[r-1][c].t === t && grid[r-2][c].t === t)
        );
        const g = makeGem(t);
        g.oy = -cellSize * (cfg.rows - r + 1) * 0.45;
        grid[r][c] = g;
      }
    }

    if (cfg.goalType === "darkness") placeRandomMask(dark, cfg.goalTarget);
    if (cfg.goalType === "chains") placeRandomMask(chains, cfg.goalTarget);
    if (cfg.goalType === "drop") {
      for (let i = 0; i < cfg.goalTarget; i++) {
        grid[0][(i * 2 + 1) % cfg.cols] = makeGem(-1, "drop");
      }
    }

    const starts = grid.map(row => row.map(g => g.oy));
    animate(340, p => {
      const k = 1 - easeOutCubic(p);
      for (let r = 0; r < cfg.rows; r++)
        for (let c = 0; c < cfg.cols; c++)
          if (grid[r][c]) grid[r][c].oy = starts[r][c] * k;
    });
  }

  function placeRandomMask(mask, count) {
    let placed = 0;
    while (placed < count) {
      const r = 1 + Math.floor(Math.random() * (cfg.rows - 2));
      const c = Math.floor(Math.random() * cfg.cols);
      if (!mask[r][c]) { mask[r][c] = true; placed++; }
    }
  }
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

    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        const x = c * cellSize, y = r * cellSize;
        ctx.fillStyle = dark[r][c] ? "rgba(45,12,60,0.86)" : ((r + c) % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.14)");
        ctx.fillRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
        if (dark[r][c]) {
          ctx.strokeStyle = "#b56bff";
          ctx.strokeRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
        }
      }
    }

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
  function getCellFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const p = e.touches ? e.touches[0] : e;
    const c = Math.floor((p.clientX - rect.left) / cellSize);
    const r = Math.floor((p.clientY - rect.top) / cellSize);
    return (r >= 0 && r < cfg.rows && c >= 0 && c < cfg.cols) ? { r, c } : null;
  }

  canvas.addEventListener("pointerdown", e => {
    if (busy) return;
    const pos = getCellFromEvent(e);
    if (!pos || chains[pos.r][pos.c]) return;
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
    if (nr >= 0 && nr < cfg.rows && nc >= 0 && nc < cfg.cols) trySwap({ r, c }, { r: nr, c: nc });
  });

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
    if (chains[a.r][a.c] || chains[b.r][b.c]) return;
    busy = true; comboCount = 0;
    await animateSwap(a, b);
    [grid[a.r][a.c], grid[b.r][b.c]] = [grid[b.r][b.c], grid[a.r][a.c]];

    const ca = grid[a.r][a.c], cb = grid[b.r][b.c];
    const comboBonus = ca && cb && ca.sp && cb.sp && ca.sp !== "drop" && cb.sp !== "drop";
    const colorSwap = (ca?.sp === "color" && cb?.sp !== "drop") || (cb?.sp === "color" && ca?.sp !== "drop");

    if (comboBonus || colorSwap) {
      movesLeft--;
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
    comboCount++;
    const toClear = new Set(), spawns = [];
    sets.forEach(run => {
      run.forEach(p => toClear.add(`${p.r},${p.c}`));
      const mid = run[Math.floor(run.length / 2)];
      if (run.length >= 5) spawns.push({ r: mid.r, c: mid.c, t: grid[mid.r][mid.c].t, sp: "color" });
      else if (run.length === 4) spawns.push({ r: mid.r, c: mid.c, t: grid[mid.r][mid.c].t, sp: "line" });
    });

    const cells = [...toClear].map(k => k.split(",").map(Number));
    if (comboCount >= 2 && cells.length) {
      spawnPopup(cells[0][0], cells[0][1], `Комбо x${comboCount}!`, "#ffd95e");
    }

    await animate(170, p => {
      const s = 1 - easeOutCubic(p);
      cells.forEach(([r, c]) => {
        if (grid[r][c] && !chains[r][c]) { grid[r][c].scale = Math.max(0.05, s); grid[r][c].alpha = s; }
      });
    });

    cells.forEach(([r, c]) => clearCell(r, c));
    spawns.forEach(s => {
      grid[s.r][s.c] = makeGem(s.t, s.sp);
      spawnRing(s.r, s.c, "#ffe37a", cellSize * 1.4);
    });

    chargeAllies(cells.length * 6);
    updateHUD();
  }

  function clearCell(r, c) {
    const cell = grid[r][c];
    if (!cell || cell.sp === "drop") return;
    if (chains[r][c]) {
      chains[r][c] = false;
      cell.scale = 1; cell.alpha = 1;
      spawnParticles(r, c, "#e2e8f0", 12);
      if (cfg.goalType === "chains") progress++;
      return;
    }
    if (dark[r][c]) {
      dark[r][c] = false;
      spawnParticles(r, c, "#c084fc", 10);
      if (cfg.goalType === "darkness") progress++;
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
        let wr = cfg.rows - 1;
        for (let r = cfg.rows - 1; r >= 0; r--) {
          if (grid[r][c]) {
            if (wr !== r) {
              const g = grid[r][c];
              const dy = (wr - r) * cellSize;
              grid[wr][c] = g; grid[r][c] = null;
              g.oy = -dy;
              falling.push({ g, startOy: -dy });
            }
            wr--;
          }
        }
        for (let r = wr; r >= 0; r--) {
          const g = makeGem(Math.floor(Math.random() * cfg.gemTypes));
          const dy = (wr + 1) * cellSize + (wr - r) * 10;
          g.oy = -dy;
          grid[r][c] = g;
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
          if (grid[cfg.rows - 1][c]?.sp === "drop") {
            spawnParticles(cfg.rows - 1, c, "#ffd754", 16);
            grid[cfg.rows - 1][c] = null;
            progress++;
          }
        }
      }

      updateHUD();
      const next = findMatches();
      if (!next.length) break;
      await processMatches(next);
    }
    busy = false;
  }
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
        movesLeft += 3;
        spawnPopup(midR, midC, "+3 ХОДА!", "#4cd964");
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
      currentStage = Math.floor((save.unlocked - 1) / 10);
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

  $("btn-back").onclick = goMap;
  $("btn-res-map").onclick = goMap;
  $("btn-chronicles").onclick = openChronicles;
  $("btn-chron-close").onclick = () => modalChron.classList.add("hidden");
  window.onAndroidBack = () => { if (screenGame.classList.contains("active")) goMap(); };

  renderMap();
})();
