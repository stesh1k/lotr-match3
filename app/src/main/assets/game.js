(() => {
  const SAVE_KEY = "lotr_shire_save_v2";
  const TEST_PASS = "LOTR2026ST";
  let save = JSON.parse(localStorage.getItem(SAVE_KEY) || '{"unlocked":1,"stars":{},"seenGuides":{},"testMode":false}');
  if (!save.seenGuides) save.seenGuides = {};
  const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));

  const $ = id => document.getElementById(id);
  const screenMap = $("screen-map"), screenGame = $("screen-game");
  const canvas = $("game-canvas"), ctx = canvas.getContext("2d");
  const modalStory = $("modal-story"), modalResult = $("modal-result");
  const modalChron = $("modal-chronicles"), modalChapters = $("modal-chapters"), modalGuide = $("modal-guide");

  const gemImg = new Image();
  gemImg.src = "img/gems.jpg";
  const iconsImg = new Image();
  iconsImg.src = "img/icons.png";

  const GEM_COLORS = ["#f5c542", "#4cd964", "#5ac8fa", "#d8c8ff", "#ffffff", "#ff5e3a"];
  const GEM_NAMES = ["Кольца", "Листья", "Клинки", "Фиалы", "Древа", "Око"];

  let cfg = null, grid = [], dark = [], chains = [], ice = [], crates = [], webs = [], fire = [], rocks = [];
  let movesLeft = 0, timeLeft = 0, timerId = null, timerPaused = false;
  let score = 0, busy = false, selected = null, touchStart = null;
  let cellSize = 46, comboCount = 0;

  let currentChapterId = getChapterByLevel(save.unlocked).id;
  let currentStage = Math.floor((save.unlocked - CHAPTERS[currentChapterId].start) / 10);

  const ALLY_UNLOCK = { sam: 20, gandalf: 26, merry: 30, aragorn: 51, legolas: 151, gimli: 351 };
  const allyCharge = { sam: 0, gandalf: 0, merry: 0, aragorn: 0, legolas: 0, gimli: 0 };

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

  function spawnParticles(r, c, color, count = 9) {
    const cx = c * cellSize + cellSize / 2, cy = r * cellSize + cellSize / 2;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1.4 + Math.random() * 3.2;
      particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8, rad: 2.5 + Math.random() * 2.8, color, life: 1 });
    }
  }
  function spawnRing(r, c, color, maxR) {
    rings.push({ x: c * cellSize + cellSize / 2, y: r * cellSize + cellSize / 2, r: 8, maxR: maxR || cellSize * 2.2, color, life: 1 });
  }
  function spawnPopup(r, c, text, color = "#ffe680") {
    popups.push({ x: c * cellSize + cellSize / 2, y: r * cellSize + cellSize / 2, text, color, life: 1 });
  }
  function stopTimer() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }

  function randomGemType() {
    // Небольшой бонус к выпадению нужной фишки на уровнях сбора реликвий
    const gemGoal = cfg?.goals?.find(g => g.type === "gems" && g.progress < g.target);
    if (gemGoal && Math.random() < 0.14) return gemGoal.targetGem;
    return Math.floor(Math.random() * cfg.gemTypes);
  }

  function makeSpriteIconHTML(goal, big = false) {
    const cls = big ? "sprite-ico big" : "sprite-ico";
    if (goal.type === "gems") {
      const col = goal.targetGem % 3, row = Math.floor(goal.targetGem / 3);
      return `<span class="${cls}" style="background-image:url('img/gems.jpg');background-size:300% 200%;background-position:${col * 50}% ${row * 100}%;border-radius:50%;"></span>`;
    }
    const idx = GOAL_META[goal.type]?.iconIdx ?? 2;
    const col = idx % 3, row = Math.floor(idx / 3);
    return `<span class="${cls}" style="background-image:url('img/icons.png');background-size:300% 300%;background-position:${col * 50}% ${row * 50}%;"></span>`;
  }

  function drawIconSprite(idx, x, y, size) {
    if (!iconsImg.complete || iconsImg.naturalWidth === 0) return false;
    const col = idx % 3, row = Math.floor(idx / 3);
    const sw = iconsImg.naturalWidth / 3, sh = iconsImg.naturalHeight / 3;
    ctx.drawImage(iconsImg, col * sw, row * sh, sw, sh, x, y, size, size);
    return true;
  }

  const stageNav = document.createElement("div");
  stageNav.className = "stage-nav";
  stageNav.innerHTML = `
    <button id="btn-stage-prev" class="stage-btn">◀</button>
    <span id="stage-label" class="stage-label">Этап 1</span>
    <button id="btn-stage-next" class="stage-btn">▶</button>
  `;
  screenMap.appendChild(stageNav);

  $("btn-stage-prev").onclick = () => { if (currentStage > 0) { currentStage--; renderMap(); } };
  $("btn-stage-next").onclick = () => {
    const ch = CHAPTERS[currentChapterId];
    const maxStage = Math.floor((ch.end - ch.start) / 10);
    if (currentStage < maxStage) { currentStage++; renderMap(); }
  };

  function maxUnlocked() { return save.testMode ? 1150 : save.unlocked; }

  function renderMap() {
    const ch = CHAPTERS[currentChapterId];
    const maxStage = Math.floor((ch.end - ch.start) / 10);
    if (currentStage > maxStage) currentStage = maxStage;
    const startLvl = ch.start + currentStage * 10;

    document.querySelector(".map-img").src = ch.maps[currentStage % ch.maps.length];
    const stName = ch.stageNames[currentStage % ch.stageNames.length];
    $("btn-chapters").textContent = `${ch.name.split(":")[0]}: ${stName} ▾`;
    $("stage-label").textContent = `Уровни ${startLvl}–${Math.min(ch.end, startLvl + 9)}`;
    $("btn-stage-prev").disabled = currentStage === 0;
    $("btn-stage-next").disabled = currentStage >= maxStage;

    const wrap = $("map-nodes");
    wrap.innerHTML = "";
    const maxU = maxUnlocked();

    ROAD_POINTS.forEach((pt, i) => {
      const lvl = startLvl + i;
      if (lvl > ch.end) return;
      const btn = document.createElement("button");
      const locked = lvl > maxU;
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

  function ensurePassBox() {
    let box = $("pass-box");
    if (!box) {
      box = document.createElement("div");
      box.id = "pass-box";
      box.className = "pass-box hidden";
      box.style.cssText = "background:rgba(0,0,0,0.5);border:1.5px solid #d4af37;border-radius:12px;padding:10px;margin:10px 0;";
      box.innerHTML = `
        <input id="pass-input" type="text" maxlength="10" placeholder="Пароль (10 символов)" autocomplete="off"
          style="width:100%;padding:9px 10px;border-radius:8px;border:1.5px solid #d4af37;background:#140d07;color:#ffe8a3;font-size:15px;text-align:center;letter-spacing:2px;user-select:text;-webkit-user-select:text;" />
        <div id="pass-err" class="pass-err hidden" style="color:#ff6b6b;font-size:12px;margin-top:6px;">Неверный пароль</div>
        <div class="modal-actions">
          <button id="btn-pass-cancel" class="btn-sec">Отмена</button>
          <button id="btn-pass-ok" class="btn-pri">Открыть</button>
        </div>
      `;
      const card = modalChapters.querySelector(".modal-card");
      const list = $("chapters-list");
      card.insertBefore(box, list);
    } else {
      const inp = $("pass-input");
      if (inp) inp.type = "text";
    }
    return box;
  }

  function submitTestPass() {
    const inp = $("pass-input");
    const val = (inp ? inp.value : "").trim().toUpperCase();
    if (val === TEST_PASS) {
      save.testMode = true;
      persist();
      openChaptersModal();
      renderMap();
    } else {
      const err = $("pass-err");
      if (err) err.classList.remove("hidden");
    }
  }

  function openChaptersModal() {
    const box = ensurePassBox();
    const list = $("chapters-list");
    list.innerHTML = "";
    const maxU = maxUnlocked();
    CHAPTERS.forEach(ch => {
      const locked = ch.start > maxU;
      const item = document.createElement("div");
      item.className = "chap-item" + (locked ? " locked" : "");
      item.innerHTML = `<h4>${ch.name} (${ch.start}–${ch.end})</h4><p>${ch.desc}</p>`;
      if (!locked) {
        item.onclick = () => {
          currentChapterId = ch.id;
          currentStage = 0;
          modalChapters.classList.add("hidden");
          renderMap();
        };
      }
      list.appendChild(item);
    });
    box.classList.add("hidden");
    if ($("pass-err")) $("pass-err").classList.add("hidden");
    const testBtn = $("btn-test-mode") || $("btn-test-unlock");
    if (testBtn) {
      testBtn.textContent = save.testMode ? "🔓 Выкл. тест" : "🔒 Тест-доступ";
      testBtn.onclick = () => {
        if (save.testMode) {
          save.testMode = false;
          persist();
          openChaptersModal();
          renderMap();
          return;
        }
        const b = ensurePassBox();
        const inp = $("pass-input");
        if (inp) {
          inp.value = "";
          inp.onkeydown = e => { if (e.key === "Enter") submitTestPass(); };
        }
        if ($("pass-err")) $("pass-err").classList.add("hidden");
        b.classList.remove("hidden");
        b.scrollIntoView({ behavior: "smooth", block: "center" });
        if (inp) inp.focus();
      };
    }
    if ($("btn-pass-cancel")) $("btn-pass-cancel").onclick = () => box.classList.add("hidden");
    if ($("btn-pass-ok")) $("btn-pass-ok").onclick = submitTestPass;
    modalChapters.classList.remove("hidden");
  }

  function showInfoModal(title, text, iconHTML, btnText, onClose) {
    timerPaused = true;
    $("guide-icon").innerHTML = iconHTML || "";
    $("guide-title").textContent = title;
    $("guide-text").textContent = text;
    $("btn-guide-ok").textContent = btnText || "Понятно!";
    $("btn-guide-ok").onclick = () => {
      modalGuide.classList.add("hidden");
      timerPaused = false;
      onClose && onClose();
    };
    modalGuide.classList.remove("hidden");
  }

  function showGoalInfo(goal) {
    const meta = GOAL_META[goal.type];
    const title = goal.type === "gems" ? `Задание: ${GEM_NAMES[goal.targetGem]}` : `Задание: ${meta.name}`;
    showInfoModal(title, meta.desc, makeSpriteIconHTML(goal, true), "Понятно");
  }

  function runNewGuidesQueue(keys, done) {
    const unseen = keys.filter(k => !save.seenGuides[k]);
    if (!unseen.length) return done();
    const k = unseen.shift();
    save.seenGuides[k] = true;
    persist();

    if (GOAL_META[k]) {
      const m = GOAL_META[k];
      const fakeGoal = { type: k, targetGem: 0 };
      showInfoModal(`Новое задание: ${m.name}`, m.desc, makeSpriteIconHTML(fakeGoal, true), "Понятно, в бой!", () => runNewGuidesQueue(unseen, done));
    } else if (EXTRA_GUIDES[k]) {
      const g = EXTRA_GUIDES[k];
      const col = g.iconIdx % 3, row = Math.floor(g.iconIdx / 3);
      const ico = `<span class="sprite-ico big" style="background-image:url('img/icons.png');background-size:300% 300%;background-position:${col * 50}% ${row * 50}%;"></span>`;
      showInfoModal(g.title, g.text, ico, "Понятно, в бой!", () => runNewGuidesQueue(unseen, done));
    } else {
      runNewGuidesQueue(unseen, done);
    }
  }

  function startLevel(lvl) {
    stopTimer();
    cfg = getLevelConfig(lvl);
    cfg.goals.forEach(g => g.progress = 0);
    movesLeft = cfg.moves;
    timeLeft = cfg.timeLimit;
    timerPaused = false;
    score = 0; busy = false; selected = null; comboCount = 0;
    particles.length = rings.length = popups.length = 0;
    Object.keys(allyCharge).forEach(k => allyCharge[k] = 0);

    screenMap.classList.remove("active");
    screenGame.classList.add("active");
    $("game-bg").style.backgroundImage = `url('${cfg.chapter.bg}')`;

    const maxW = Math.min(window.innerWidth - 20, 380);
    cellSize = Math.floor(maxW / cfg.cols);
    canvas.width = cellSize * cfg.cols;
    canvas.height = cellSize * cfg.rows;

    $("hud-moves-box").classList.toggle("hidden", cfg.moves === 0);
    $("hud-timer-box").classList.toggle("hidden", cfg.timeLimit === 0);

    const tut = $("tutorial-banner");
    if (lvl === 1) { tut.textContent = "Свайпай фишки, чтобы собрать 3 в ряд. Нажми на цель сверху, чтобы узнать подробности!"; tut.classList.remove("hidden"); }
    else tut.classList.add("hidden");

    initBoard();
    updateHUD();
    updateAlliesUI();

    const guideKeys = [];
    cfg.goals.forEach(g => guideKeys.push(g.type));
    if (cfg.timeLimit > 0) guideKeys.push("timer");
    if (cfg.hasRocks) guideKeys.push("rocks");
    Object.keys(ALLY_UNLOCK).forEach(a => { if (lvl === ALLY_UNLOCK[a]) guideKeys.push(a); });

    runNewGuidesQueue(guideKeys, () => {
      if (cfg.timeLimit > 0) {
        timerId = setInterval(() => {
          if (!screenGame.classList.contains("active")) return stopTimer();
          if (timerPaused) return;
          timeLeft--;
          updateHUD();
          if (timeLeft <= 0) { stopTimer(); checkEnd(true); }
        }, 1000);
      }
    });
  }

  function makeGem(t, sp = null) { return { t, sp, ox: 0, oy: 0, scale: 1, alpha: 1 }; }

  function initBoard() {
    const R = cfg.rows, C = cfg.cols;
    grid = Array.from({ length: R }, () => Array(C).fill(null));
    rocks = cfg.rockMask ? cfg.rockMask.map(row => [...row]) : Array.from({ length: R }, () => Array(C).fill(false));
    dark = Array.from({ length: R }, () => Array(C).fill(0));
    chains = Array.from({ length: R }, () => Array(C).fill(false));
    ice = Array.from({ length: R }, () => Array(C).fill(false));
    crates = Array.from({ length: R }, () => Array(C).fill(false));
    webs = Array.from({ length: R }, () => Array(C).fill(false));
    fire = Array.from({ length: R }, () => Array(C).fill(false));

    fillRandomGems();

    cfg.goals.forEach(g => {
      if (g.type === "darkness") g.target = placeMask(dark, g.target, cfg.chapter.id >= 2 ? 2 : 1);
      if (g.type === "chains") g.target = placeMask(chains, g.target, true);
      if (g.type === "ice") g.target = placeMask(ice, g.target, true, true);
      if (g.type === "crates") g.target = placeMask(crates, g.target, true, true);
      if (g.type === "webs") g.target = placeMask(webs, g.target, true);
      if (g.type === "fire") g.target = placeMask(fire, g.target, true);
      if (g.type === "drop") {
        let placed = 0;
        for (let c = 0; c < C && placed < g.target; c++) {
          const cc = (c * 2 + 1) % C;
          if (!rocks[0][cc] && !crates[0][cc] && !ice[0][cc]) {
            grid[0][cc] = makeGem(-1, "drop");
            placed++;
          }
        }
        g.target = placed;
      }
    });

    if (!hasPossibleMoves()) fillRandomGems();

    const starts = grid.map(row => row.map(g => {
      const oy = -cellSize * 3.5 * Math.random() - cellSize;
      if (g) g.oy = oy;
      return oy;
    }));
    animate(320, p => {
      const k = 1 - easeOutCubic(p);
      for (let r = 0; r < R; r++)
        for (let c = 0; c < C; c++)
          if (grid[r][c]) grid[r][c].oy = starts[r][c] * k;
    });
  }

  function fillRandomGems() {
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        if (rocks[r][c] || crates[r][c] || ice[r][c] || grid[r][c]?.sp === "drop") continue;
        let t;
        do {
          t = randomGemType();
        } while (
          (c >= 2 && grid[r][c-1]?.t === t && grid[r][c-2]?.t === t) ||
          (r >= 2 && grid[r-1][c]?.t === t && grid[r-2][c]?.t === t)
        );
        grid[r][c] = makeGem(t);
      }
    }
  }

  function placeMask(mask, count, val, clearGem = false) {
    let placed = 0, tries = 0;
    while (placed < count && tries < 300) {
      tries++;
      const r = 1 + Math.floor(Math.random() * (cfg.rows - 2));
      const c = Math.floor(Math.random() * cfg.cols);
      if (rocks[r][c] || crates[r][c] || ice[r][c] || mask[r][c]) continue;
      mask[r][c] = val;
      if (clearGem) grid[r][c] = null;
      placed++;
    }
    return placed;
  }

  function renderLoop(now) {
    if (screenGame.classList.contains("active") && cfg) draw(now || 0);
    requestAnimationFrame(renderLoop);
  }
  requestAnimationFrame(renderLoop);

  function draw(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pulse = 1 + Math.sin(now / 180) * 0.06;

    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        const x = c * cellSize, y = r * cellSize;
        if (rocks[r][c]) {
          ctx.fillStyle = "#2c2826";
          ctx.fillRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
          ctx.strokeStyle = "#554e49";
          ctx.strokeRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
          continue;
        }
        if (dark[r][c] > 0) {
          ctx.fillStyle = dark[r][c] === 2 ? "rgba(110,20,150,0.9)" : "rgba(48,14,68,0.82)";
        } else if (fire[r][c]) {
          ctx.fillStyle = "rgba(160,40,10,0.65)";
        } else {
          ctx.fillStyle = (r + c) % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.16)";
        }
        ctx.fillRect(x + 1, y + 1, cellSize - 2, cellSize - 2);

        if (fire[r][c]) drawIconSprite(8, x + 4, y + 4, cellSize - 8);
        if (ice[r][c]) drawIconSprite(5, x + 2, y + 2, cellSize - 4);
        if (crates[r][c]) drawIconSprite(6, x + 2, y + 2, cellSize - 4);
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
          const s = cellSize - 6;
          if (!drawIconSprite(0, -s / 2, -s / 2, s)) {
            ctx.font = `${Math.floor(cellSize * 0.6)}px serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText("👑", 0, 0);
          }
        } else {
          drawGem(cell);
        }
        ctx.restore();

        const x = c * cellSize, y = r * cellSize;
        if (chains[r][c]) drawIconSprite(4, x + 2, y + 2, cellSize - 4);
        if (webs[r][c]) drawIconSprite(7, x + 2, y + 2, cellSize - 4);
        if (isSel) {
          ctx.strokeStyle = "#ffe37a"; ctx.lineWidth = 3;
          ctx.strokeRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
          ctx.lineWidth = 1;
        }
      }
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const rg = rings[i]; rg.life -= 0.05; rg.r += (rg.maxR - rg.r) * 0.22;
      if (rg.life <= 0) { rings.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = rg.life; ctx.strokeStyle = rg.color; ctx.lineWidth = 4 * rg.life;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i]; pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.14; pt.life -= 0.035;
      if (pt.life <= 0) { particles.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = pt.life; ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.rad * pt.life, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const pp = popups[i]; pp.y -= 0.9; pp.life -= 0.024;
      if (pp.life <= 0) { popups.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = pp.life; ctx.font = "bold 15px Georgia"; ctx.textAlign = "center";
      ctx.strokeStyle = "#1a1105"; ctx.lineWidth = 3; ctx.strokeText(pp.text, pp.x, pp.y);
      ctx.fillStyle = pp.color; ctx.fillText(pp.text, pp.x, pp.y); ctx.restore();
    }
  }

  function drawGem(cell) {
    const s = cellSize - 8;
    if (gemImg.complete && gemImg.naturalWidth > 0) {
      const col = cell.t % 3, row = Math.floor(cell.t / 3);
      const sw = gemImg.naturalWidth / 3, sh = gemImg.naturalHeight / 2;
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, s / 2, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(gemImg, col * sw + sw * 0.12, row * sh + sh * 0.08, sw * 0.76, sh * 0.76, -s / 2, -s / 2, s, s);
      ctx.restore();
    } else {
      ctx.fillStyle = GEM_COLORS[cell.t];
      ctx.beginPath(); ctx.arc(0, 0, s / 2 - 2, 0, Math.PI * 2); ctx.fill();
    }
    if (cell.sp === "line" || cell.sp === "bomb" || cell.sp === "color") {
      ctx.strokeStyle = cell.sp === "color" ? "#fff" : "#ffe37a"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, s / 2 - 1, 0, Math.PI * 2); ctx.stroke();
      const idx = cell.sp === "line" ? 1 : cell.sp === "bomb" ? 8 : 2;
      drawIconSprite(idx, -11, -11, 22);
    }
  }

  function addGoalProgress(type, amount = 1, gemType = null) {
    cfg.goals.forEach(g => {
      if (g.type === type && (type !== "gems" || g.targetGem === gemType)) {
        g.progress = Math.min(g.target, g.progress + amount);
      }
    });
  }

  function addScore(pts) {
    score += pts;
    addGoalProgress("score", pts);
    addGoalProgress("warmup", pts);
  }

  function isMovable(r, c) {
    return grid[r][c] && !rocks[r][c] && !crates[r][c] && !ice[r][c] && !chains[r][c] && !webs[r][c];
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
    if (!pos || !isMovable(pos.r, pos.c)) return;
    touchStart = { x: e.clientX, y: e.clientY, pos };
    if (selected && Math.abs(selected.r - pos.r) + Math.abs(selected.c - pos.c) === 1) {
      const prev = selected; selected = null;
      trySwap(prev, pos);
    } else selected = pos;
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
    await animate(145, p => {
      const e = easeOutCubic(p);
      if (ca) { ca.ox = dx * e; ca.oy = dy * e; }
      if (cb) { cb.ox = -dx * e; cb.oy = -dy * e; }
    });
    if (ca) ca.ox = ca.oy = 0;
    if (cb) cb.ox = cb.oy = 0;
  }

  async function trySwap(a, b) {
    if (!isMovable(a.r, a.c) || !isMovable(b.r, b.c)) return;
    busy = true; comboCount = 0;
    await animateSwap(a, b);
    [grid[a.r][a.c], grid[b.r][b.c]] = [grid[b.r][b.c], grid[a.r][a.c]];

    const ca = grid[a.r][a.c], cb = grid[b.r][b.c];
    const comboBonus = ca && cb && ca.sp && cb.sp && ca.sp !== "drop" && cb.sp !== "drop";
    const colorSwap = (ca?.sp === "color" && cb?.sp !== "drop") || (cb?.sp === "color" && ca?.sp !== "drop");

    if (comboBonus || colorSwap) {
      if (cfg.moves > 0) movesLeft--;
      addGoalProgress("combos", 1);
      addScore(250);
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

    if (cfg.moves > 0) movesLeft--;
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

  function hasPossibleMoves() {
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        if (!isMovable(r, c) || grid[r][c].sp === "drop") continue;
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const nr = r + dr, nc = c + dc;
          if (nr >= cfg.rows || nc >= cfg.cols || !isMovable(nr, nc) || grid[nr][nc].sp === "drop") continue;
          const a = grid[r][c], b = grid[nr][nc];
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
    await animate(240, p => {
      const s = 1 - p * 0.85;
      for (let r = 0; r < cfg.rows; r++)
        for (let c = 0; c < cfg.cols; c++)
          if (grid[r][c] && grid[r][c].sp !== "drop") grid[r][c].scale = s;
    });
    let tries = 0;
    do { fillRandomGems(); tries++; } while (!hasPossibleMoves() && tries < 25);
    await animate(240, p => {
      const s = 0.15 + easeOutBack(p) * 0.85;
      for (let r = 0; r < cfg.rows; r++)
        for (let c = 0; c < cfg.cols; c++)
          if (grid[r][c] && grid[r][c].sp !== "drop") grid[r][c].scale = s;
    });
    for (let r = 0; r < cfg.rows; r++)
      for (let c = 0; c < cfg.cols; c++)
        if (grid[r][c]) grid[r][c].scale = 1;
  }

  function damageAdjacent(r, c) {
    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= cfg.rows || nc < 0 || nc >= cfg.cols) continue;
      if (ice[nr][nc]) { ice[nr][nc] = false; spawnParticles(nr, nc, "#7dd3fc", 10); addGoalProgress("ice"); addScore(80); }
      if (crates[nr][nc]) { crates[nr][nc] = false; spawnParticles(nr, nc, "#d97706", 10); addGoalProgress("crates"); addScore(80); }
    }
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
    addScore(cells.length * 40 * comboCount);
    if (comboCount >= 2 && cells.length) spawnPopup(cells[0][0], cells[0][1], `Комбо x${comboCount}!`, "#ffd95e");

    await animate(160, p => {
      const s = 1 - easeOutCubic(p);
      cells.forEach(([r, c]) => {
        if (grid[r][c] && !chains[r][c] && !webs[r][c]) { grid[r][c].scale = Math.max(0.05, s); grid[r][c].alpha = s; }
      });
    });

    cells.forEach(([r, c]) => { clearCell(r, c); damageAdjacent(r, c); });
    spawns.forEach(s => {
      grid[s.r][s.c] = makeGem(s.t, s.sp);
      spawnRing(s.r, s.c, "#ffe37a", cellSize * 1.4);
      addGoalProgress("combos");
    });

    chargeAllies(cells.length * 5);
    updateHUD();
  }

  function clearCell(r, c) {
    if (rocks[r][c]) return;
    if (ice[r][c]) { ice[r][c] = false; spawnParticles(r, c, "#7dd3fc", 10); addGoalProgress("ice"); return; }
    if (crates[r][c]) { crates[r][c] = false; spawnParticles(r, c, "#d97706", 10); addGoalProgress("crates"); return; }

    const cell = grid[r][c];
    if (!cell || cell.sp === "drop") return;
    if (chains[r][c]) { chains[r][c] = false; cell.scale = 1; cell.alpha = 1; spawnParticles(r, c, "#e2e8f0", 10); addGoalProgress("chains"); return; }
    if (webs[r][c]) { webs[r][c] = false; cell.scale = 1; cell.alpha = 1; spawnParticles(r, c, "#ffffff", 10); addGoalProgress("webs"); return; }
    if (dark[r][c] > 0) { dark[r][c]--; spawnParticles(r, c, "#c084fc", 10); if (dark[r][c] === 0) addGoalProgress("darkness"); }
    if (fire[r][c]) { fire[r][c] = false; spawnParticles(r, c, "#ff5e3a", 10); addGoalProgress("fire"); }

    addGoalProgress("gems", 1, cell.t);
    spawnParticles(r, c, GEM_COLORS[cell.t] || "#ffe37a", 7);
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
        for (let r = cfg.rows - 1; r >= 0; r--) {
          if (rocks[r][c] || crates[r][c] || ice[r][c] || grid[r][c]) continue;
          let src = r - 1;
          while (src >= 0 && !grid[src][c] && !rocks[src][c] && !crates[src][c] && !ice[src][c]) src--;
          if (src >= 0 && grid[src][c]) {
            const g = grid[src][c];
            grid[r][c] = g; grid[src][c] = null;
            const dy = (r - src) * cellSize;
            g.oy = -dy;
            falling.push({ g, startOy: -dy });
          } else {
            const g = makeGem(randomGemType());
            const dy = (r + 1) * cellSize;
            g.oy = -dy; grid[r][c] = g;
            falling.push({ g, startOy: -dy });
          }
        }
      }
      if (falling.length) {
        await animate(210, p => {
          const k = 1 - easeOutBack(p);
          falling.forEach(item => { item.g.oy = item.startOy * Math.max(0, k); });
        });
        falling.forEach(item => { item.g.oy = 0; });
      }

      for (let c = 0; c < cfg.cols; c++) {
        let bottom = cfg.rows - 1;
        while (bottom >= 0 && rocks[bottom][c]) bottom--;
        if (bottom >= 0 && grid[bottom][c]?.sp === "drop") {
          spawnParticles(bottom, c, "#ffd754", 16);
          grid[bottom][c] = null;
          addGoalProgress("drop");
        }
      }

      updateHUD();
      const next = findMatches();
      if (!next.length) break;
      await processMatches(next);
    }
    if (!allGoalsDone() && !hasPossibleMoves()) await shuffleBoard();
    busy = false;
  }

  function chargeAllies(amount) {
    Object.keys(allyCharge).forEach(k => {
      if (save.testMode || cfg.level >= ALLY_UNLOCK[k]) allyCharge[k] = Math.min(100, allyCharge[k] + amount);
    });
    updateAlliesUI();
  }

  function updateAlliesUI() {
    document.querySelectorAll(".ally-card").forEach(btn => {
      const k = btn.dataset.ally;
      const unlocked = save.testMode || cfg.level >= ALLY_UNLOCK[k];
      btn.classList.toggle("locked", !unlocked);
      btn.classList.toggle("ready", unlocked && allyCharge[k] >= 100);
      $(`fill-${k}`).style.width = (unlocked ? allyCharge[k] : 0) + "%";
    });
  }

  document.querySelectorAll(".ally-card").forEach(btn => {
    btn.onclick = async () => {
      const k = btn.dataset.ally;
      const unlocked = save.testMode || cfg.level >= ALLY_UNLOCK[k];
      if (busy || !unlocked || allyCharge[k] < 100) return;
      busy = true; allyCharge[k] = 0; updateAlliesUI();
      const midR = Math.floor(cfg.rows / 2), midC = Math.floor(cfg.cols / 2);

      if (k === "sam") {
        if (cfg.timeLimit > 0) timeLeft += 10;
        if (cfg.moves > 0) movesLeft += 3;
        spawnPopup(midR, midC, cfg.timeLimit > 0 ? "+10с!" : "+3 хода!", "#4cd964");
      } else if (k === "gandalf") {
        spawnRing(midR, midC, "#ffe37a", cellSize * 3.2);
        blastArea(midR, midC, 1);
      } else if (k === "merry") {
        spawnRing(midR, midC, "#ff5e3a", cellSize * 3.5);
        clearColor(Math.floor(Math.random() * cfg.gemTypes));
      } else if (k === "aragorn") {
        spawnRing(midR, midC, "#64d2ff", cellSize * 3.5);
        for (let i = 0; i < cfg.cols; i++) clearCell(midR, i);
        for (let i = 0; i < cfg.rows; i++) clearCell(i, midC);
      } else if (k === "legolas") {
        for (let n = 0; n < 5; n++) {
          const rr = Math.floor(Math.random() * cfg.rows), cc = Math.floor(Math.random() * cfg.cols);
          spawnRing(rr, cc, "#4cd964", cellSize * 1.4);
          clearCell(rr, cc);
        }
      } else if (k === "gimli") {
        const r1 = Math.floor(Math.random() * cfg.rows);
        const r2 = (r1 + 2) % cfg.rows;
        for (let i = 0; i < cfg.cols; i++) { clearCell(r1, i); clearCell(r2, i); }
      }
      await settleBoard();
      checkEnd();
    };
  });

  function allGoalsDone() { return cfg.goals.every(g => g.progress >= g.target); }

  function updateHUD() {
    $("hud-level").textContent = cfg.level;
    if (cfg.moves > 0) $("hud-moves").textContent = movesLeft;
    if (cfg.timeLimit > 0) $("hud-timer").textContent = `${Math.max(0, timeLeft)}с`;

    const wrap = $("hud-goals");
    wrap.innerHTML = "";
    cfg.goals.forEach(g => {
      const done = g.progress >= g.target;
      const btn = document.createElement("button");
      btn.className = "goal-pill" + (done ? " done" : "");
      const label = g.type === "gems" ? GEM_NAMES[g.targetGem] : GOAL_META[g.type].name;
      btn.innerHTML = `${makeSpriteIconHTML(g)}<span>${label}: ${g.progress}/${g.target}${done ? " ✓" : ""}</span><span class="goal-hint">ⓘ</span>`;
      btn.onclick = () => showGoalInfo(g);
      wrap.appendChild(btn);
    });
  }

  function checkEnd(timeOut = false) {
    updateHUD();
    if (allGoalsDone()) {
      stopTimer();
      const st = (cfg.moves > 0 ? movesLeft >= 5 : timeLeft >= 15) ? 3 : 2;
      save.stars[cfg.level] = Math.max(save.stars[cfg.level] || 0, st);
      if (cfg.level >= save.unlocked && cfg.level < 1150) save.unlocked = cfg.level + 1;
      persist();

      const openRes = () => {
        $("result-title").textContent = "Победа!";
        $("result-stars").textContent = "★".repeat(st) + "☆".repeat(3 - st);
        $("result-desc").textContent = `Уровень ${cfg.level} завершён!`;
        $("btn-res-next").textContent = cfg.level < 1150 ? "Следующий" : "На карту";
        $("btn-res-next").onclick = () => {
          modalResult.classList.add("hidden");
          if (cfg.level < 1150) startLevel(cfg.level + 1); else goMap();
        };
        modalResult.classList.remove("hidden");
      };
      if (cfg.hasStory) showStory(cfg.level, openRes); else openRes();
    } else if (timeOut || (cfg.moves > 0 && movesLeft <= 0)) {
      stopTimer(); busy = true;
      $("result-title").textContent = timeOut ? "Время вышло!" : "Ходы закончились";
      $("result-stars").textContent = "☆☆☆";
      $("result-desc").textContent = "Попробуй ещё раз — Средиземье верит в тебя!";
      $("btn-res-next").textContent = "Повторить";
      $("btn-res-next").onclick = () => { modalResult.classList.add("hidden"); startLevel(cfg.level); };
      modalResult.classList.remove("hidden");
    }
  }

  function showStory(lvl, onClose) {
    const s = STORY_SCROLLS[lvl];
    if (!s) return onClose && onClose();
    $("story-chapter").textContent = `УРОВЕНЬ ${lvl} — ХРОНИКИ`;
    $("story-title").textContent = s.title;
    $("story-short").textContent = s.short;
    $("story-full").textContent = s.full;
    $("story-full").classList.add("hidden");
    $("btn-story-more").classList.remove("hidden");
    $("btn-story-more").onclick = () => { $("story-full").classList.remove("hidden"); $("btn-story-more").classList.add("hidden"); };
    $("btn-story-close").onclick = () => { modalStory.classList.add("hidden"); onClose && onClose(); };
    modalStory.classList.remove("hidden");
  }

  function openChronicles() {
    const list = $("chronicles-list"); list.innerHTML = "";
    const maxU = maxUnlocked();
    Object.keys(STORY_SCROLLS).forEach(k => {
      const lvl = Number(k), item = document.createElement("div");
      item.className = "chron-item";
      if (lvl <= maxU) item.innerHTML = `<h4>Уровень ${lvl}: ${STORY_SCROLLS[lvl].title}</h4><p>${STORY_SCROLLS[lvl].short}</p>`;
      else item.innerHTML = `<h4>Уровень ${lvl}: ???</h4><p>Дойди до уровня ${lvl}, чтобы открыть свиток.</p>`;
      list.appendChild(item);
    });
    modalChron.classList.remove("hidden");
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
  $("btn-chapters").onclick = openChaptersModal;
  $("btn-chapters-close").onclick = () => modalChapters.classList.add("hidden");
  $("btn-chronicles").onclick = openChronicles;
  $("btn-chron-close").onclick = () => modalChron.classList.add("hidden");
  window.onAndroidBack = () => { if (screenGame.classList.contains("active")) goMap(); };

  renderMap();
})();
