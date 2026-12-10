(() => {
  const SAVE_KEY = "lotr_middle_earth_v2";
  const TEST_PASS = "LOTR2026ST";
  let save = JSON.parse(localStorage.getItem(SAVE_KEY) || '{"unlocked":1,"stars":{},"testAll":false,"seenGuides":{}}');
  if (!save.seenGuides) save.seenGuides = {};
  const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));

  const $ = id => document.getElementById(id);
  const screenMap = $("screen-map"), screenGame = $("screen-game");
  const canvas = $("game-canvas"), ctx = canvas.getContext("2d");
  const modalStory = $("modal-story"), modalResult = $("modal-result");
  const modalChron = $("modal-chronicles"), modalChapters = $("modal-chapters");
  const modalGuide = $("modal-guide");

  const gemImg = new Image();
  gemImg.src = "img/gems.jpg";
  const GEM_COLORS = ["#f5c542", "#4cd964", "#5ac8fa", "#d8c8ff", "#ffffff", "#ff5e3a"];
  const GEM_NAMES = ["КОЛЬЦА", "ЛИСТЬЯ", "КЛИНКИ", "ФИАЛЫ", "ДРЕВА", "ОКО"];

  const ALLY_UNLOCK = {
    sam: 20, gandalf: 26, merry: 30,
    aragorn: 51, legolas: 151, gimli: 351
  };
  const allyCharge = { sam: 0, gandalf: 0, merry: 0, aragorn: 0, legolas: 0, gimli: 0 };

  let cfg = null, grid = [], dark = [], chains = [], ice = [], web = [], crates = [], fire = [];
  let movesLeft = 0, timeLeft = 0, timerId = null, score = 0;
  let busy = false, selected = null, touchStart = null;
  let cellSize = 46, comboCount = 0;

  let curChapter = getChapterForLevel(save.unlocked);
  let curStage = Math.floor((save.unlocked - curChapter.start) / 10);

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

  function spawnParticles(r, c, color, count = 8) {
    const cx = c * cellSize + cellSize / 2, cy = r * cellSize + cellSize / 2;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1.4 + Math.random() * 3.2;
      particles.push({
        x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.7,
        rad: 2.3 + Math.random() * 2.8, color, life: 1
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

  // === ГАЙДЫ (ПОКАЗ НОВЫХ МЕХАНИК ПО ОЧЕРЕДИ) ===
  function showGuideQueue(keys, onDone) {
    const fresh = keys.filter(k => GUIDES[k] && !save.seenGuides[k]);
    if (!fresh.length) return onDone && onDone();
    let idx = 0;
    function next() {
      if (idx >= fresh.length) {
        modalGuide.classList.add("hidden");
        persist();
        return onDone && onDone();
      }
      const key = fresh[idx++];
      save.seenGuides[key] = true;
      const g = GUIDES[key];
      $("guide-icon").textContent = g.icon;
      $("guide-title").textContent = g.title;
      $("guide-text").textContent = g.text;
      modalGuide.classList.remove("hidden");
      $("btn-guide-ok").onclick = next;
    }
    next();
  }

  // === КАРТА И ГЛАВЫ ===
  function maxStagesInChapter(ch) {
    return Math.ceil((ch.end - ch.start + 1) / 10);
  }

  function renderMap() {
    const wrap = $("map-nodes");
    wrap.innerHTML = "";
    const totalStages = maxStagesInChapter(curChapter);
    curStage = Math.max(0, Math.min(curStage, totalStages - 1));
    const startLvl = curChapter.start + curStage * 10;
    const endLvl = Math.min(curChapter.end, startLvl + 9);

    const imgEl = document.querySelector(".map-img");
    if (curChapter.id === 1) {
      imgEl.src = SHIRE_STAGE_MAPS[curStage] || curChapter.map;
      $("btn-chapters").textContent = `Глава I: ${SHIRE_STAGE_NAMES[curStage]} ▾`;
    } else {
      imgEl.src = curChapter.map;
      $("btn-chapters").textContent = `Глава ${curChapter.roman}: ${curChapter.name} ▾`;
    }

    $("stage-label").textContent = `Этап ${curStage + 1}/${totalStages} (${startLvl}–${endLvl})`;
    $("btn-stage-prev").disabled = curStage === 0;
    $("btn-stage-next").disabled = curStage >= totalStages - 1;

    const maxUnlocked = save.testAll ? 1150 : save.unlocked;
    ROAD_POINTS.forEach((pt, i) => {
      const lvl = startLvl + i;
      if (lvl > curChapter.end) return;
      const btn = document.createElement("button");
      const locked = lvl > maxUnlocked;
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

  $("btn-stage-prev").onclick = () => { if (curStage > 0) { curStage--; renderMap(); } };
  $("btn-stage-next").onclick = () => { if (curStage < maxStagesInChapter(curChapter) - 1) { curStage++; renderMap(); } };

  // Модалка глав + пароль из 10 символов
  function openChaptersModal() {
    const list = $("chapters-list");
    list.innerHTML = "";
    const maxUnlocked = save.testAll ? 1150 : save.unlocked;
    CHAPTERS.forEach(ch => {
      const unlocked = maxUnlocked >= ch.start;
      let done = 0;
      for (let l = ch.start; l <= ch.end; l++) if (save.stars[l]) done++;
      const total = ch.end - ch.start + 1;
      const div = document.createElement("div");
      div.className = "chron-item chap-card" + (unlocked ? "" : " locked");
      div.innerHTML = `<div><h4>Глава ${ch.roman}: ${ch.name}</h4><p>Уровни ${ch.start}–${ch.end} • Пройдено ${done}/${total}</p></div><span>${unlocked ? "▶" : "🔒"}</span>`;
      if (unlocked) {
        div.onclick = () => {
          curChapter = ch;
          curStage = 0;
          modalChapters.classList.add("hidden");
          renderMap();
        };
      }
      list.appendChild(div);
    });

    $("pass-box").classList.add("hidden");
    $("pass-err").classList.add("hidden");
    $("btn-test-unlock").textContent = save.testAll ? "🔓 Выкл. тест" : "🔒 Тест-доступ";
    modalChapters.classList.remove("hidden");
  }

  $("btn-chapters").onclick = openChaptersModal;
  $("btn-chapters-close").onclick = () => modalChapters.classList.add("hidden");

  $("btn-test-unlock").onclick = () => {
    if (save.testAll) {
      save.testAll = false;
      persist();
      openChaptersModal();
      renderMap();
      return;
    }
    $("pass-input").value = "";
    $("pass-err").classList.add("hidden");
    $("pass-box").classList.remove("hidden");
    $("pass-input").focus();
  };

  $("btn-pass-cancel").onclick = () => $("pass-box").classList.add("hidden");
  $("btn-pass-ok").onclick = () => {
    const val = $("pass-input").value.trim();
    if (val === TEST_PASS) {
      save.testAll = true;
      persist();
      openChaptersModal();
      renderMap();
    } else {
      $("pass-err").classList.remove("hidden");
    }
  };

  // Хроники по вкладкам глав
  function openChronicles(activeChId = curChapter.id) {
    const tabs = $("chron-tabs");
    const list = $("chronicles-list");
    tabs.innerHTML = "";
    CHAPTERS.forEach(ch => {
      const b = document.createElement("button");
      b.className = "chron-tab" + (ch.id === activeChId ? " active" : "");
      b.textContent = `Гл. ${ch.roman}`;
      b.onclick = () => openChronicles(ch.id);
      tabs.appendChild(b);
    });

    list.innerHTML = "";
    const ch = CHAPTERS.find(c => c.id === activeChId);
    Object.keys(STORY_SCROLLS).map(Number).filter(l => l >= ch.start && l <= ch.end).forEach(lvl => {
      const item = document.createElement("div");
      item.className = "chron-item";
      if (save.testAll || lvl < save.unlocked || save.stars[lvl]) {
        const s = STORY_SCROLLS[lvl];
        item.innerHTML = `<h4>Уровень ${lvl}: ${s.title}</h4><p>${s.short}</p>`;
      } else {
        item.innerHTML = `<h4>Уровень ${lvl}: ???</h4><p>Пройди уровень ${lvl}, чтобы открыть свиток.</p>`;
      }
      list.appendChild(item);
    });
    modalChron.classList.remove("hidden");
  }
  $("btn-chronicles").onclick = () => openChronicles(curChapter.id);
  $("btn-chron-close").onclick = () => modalChron.classList.add("hidden");

  function showStory(lvl, onClose) {
    const s = STORY_SCROLLS[lvl];
    if (!s) return onClose && onClose();
    $("story-chapter").textContent = `УРОВЕНЬ ${lvl} — ГЛАВА ${cfg.chapter.roman}`;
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
    movesLeft = cfg.moves;
    timeLeft = cfg.timeLimit;
    score = 0; busy = false; selected = null; comboCount = 0;
    particles.length = rings.length = popups.length = 0;
    Object.keys(allyCharge).forEach(k => allyCharge[k] = 0);

    screenGame.style.backgroundImage = `url('${cfg.chapter.bg}'), url('img/bg_shire.jpg')`;
    screenMap.classList.remove("active");
    screenGame.classList.add("active");

    const maxW = Math.min(window.innerWidth - 20, 378);
    cellSize = Math.floor(maxW / cfg.cols);
    canvas.width = cellSize * cfg.cols;
    canvas.height = cellSize * cfg.rows;

    const tut = $("tutorial-banner");
    if (cfg.dualLimit) {
      tut.textContent = "Двойное испытание: ограничены и ХОДЫ, и ВРЕМЯ!";
      tut.classList.remove("hidden");
    } else if (cfg.goals.length >= 2) {
      tut.textContent = `Выполни все ${cfg.goals.length} задания, чтобы пройти уровень!`;
      tut.classList.remove("hidden");
    } else {
      tut.classList.add("hidden");
    }

    initBoard();
    updateHUD();
    updateAlliesUI();

    // Собираем новые гайды для этого уровня
    const guideKeys = [];
    cfg.goals.forEach(g => guideKeys.push(g.type));
    if (cfg.goals.length >= 2) guideKeys.push("multi");
    if (cfg.timeLimit > 0) guideKeys.push("timer");
    if (cfg.hasStones) guideKeys.push("stones");
    Object.keys(ALLY_UNLOCK).forEach(k => {
      if (lvl >= ALLY_UNLOCK[k]) guideKeys.push("ally_" + k);
    });

    const beginTimer = () => {
      if (cfg.timeLimit > 0) {
        timerId = setInterval(() => {
          if (!screenGame.classList.contains("active")) return stopTimer();
          timeLeft--;
          updateHUD();
          if (timeLeft <= 0) { stopTimer(); checkEnd(true); }
        }, 1000);
      }
    };

    showGuideQueue(guideKeys, beginTimer);
  }

  function makeGem(t, sp = null) {
    return { t, sp, ox: 0, oy: 0, scale: 1, alpha: 1 };
  }

  function initBoard() {
    const mk = (v) => Array.from({ length: cfg.rows }, () => Array(cfg.cols).fill(v));
    grid = mk(null); dark = mk(0); chains = mk(false);
    ice = mk(false); web = mk(false); crates = mk(false); fire = mk(false);

    // Сначала размещаем ящики (в них нет фишек)
    const crateGoal = cfg.goals.find(g => g.type === "crates");
    if (crateGoal) placeRandomCells(crates, crateGoal.target, false);

    fillRandomGems();

    const darkGoal = cfg.goals.find(g => g.type === "darkness");
    if (darkGoal) placeRandomCells(dark, darkGoal.target, true, darkGoal.doubleLayer ? 2 : 1);

    const chainGoal = cfg.goals.find(g => g.type === "chains");
    if (chainGoal) placeRandomCells(chains, chainGoal.target, true);

    const iceGoal = cfg.goals.find(g => g.type === "ice");
    if (iceGoal) placeRandomCells(ice, iceGoal.target, true);

    const webGoal = cfg.goals.find(g => g.type === "web");
    if (webGoal) placeRandomCells(web, webGoal.target, true);

    const fireGoal = cfg.goals.find(g => g.type === "fire");
    if (fireGoal) placeRandomCells(fire, fireGoal.target, true);

    const dropGoal = cfg.goals.find(g => g.type === "drop");
    if (dropGoal) {
      let placed = 0;
      for (let i = 0; i < cfg.cols && placed < dropGoal.target; i++) {
        const c = (i * 2 + 1) % cfg.cols;
        for (let r = 0; r < 3; r++) {
          if (cfg.mask[r][c] && !crates[r][c] && grid[r][c]?.sp !== "drop") {
            grid[r][c] = makeGem(-1, "drop");
            chains[r][c] = web[r][c] = ice[r][c] = false;
            placed++;
            break;
          }
        }
      }
    }

    if (!hasPossibleMoves()) fillRandomGems();

    const starts = grid.map(row => row.map(g => {
      const oy = -cellSize * (2 + Math.random() * 2.5);
      if (g) g.oy = oy;
      return oy;
    }));
    animate(320, p => {
      const k = 1 - easeOutCubic(p);
      for (let r = 0; r < cfg.rows; r++)
        for (let c = 0; c < cfg.cols; c++)
          if (grid[r][c]) grid[r][c].oy = starts[r][c] * k;
    });
  }

  function placeRandomCells(arr, count, needGem, val = true) {
    let placed = 0, guard = 0;
    while (placed < count && guard < 300) {
      guard++;
      const r = 1 + Math.floor(Math.random() * (cfg.rows - 2));
      const c = Math.floor(Math.random() * cfg.cols);
      if (!cfg.mask[r][c] || arr[r][c] || crates[r][c]) continue;
      if (needGem && (!grid[r][c] || grid[r][c].sp === "drop")) continue;
      arr[r][c] = val;
      placed++;
    }
  }

  function fillRandomGems() {
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        if (!cfg.mask[r][c] || crates[r][c] || grid[r][c]?.sp === "drop") continue;
        let t, tries = 0;
        do {
          t = Math.floor(Math.random() * cfg.gemTypes);
          tries++;
        } while (tries < 20 && (
          (c >= 2 && grid[r][c-1]?.t === t && grid[r][c-2]?.t === t) ||
          (r >= 2 && grid[r-1][c]?.t === t && grid[r-2][c]?.t === t)
        ));
        grid[r][c] = makeGem(t);
      }
    }
  }

  // === ОТРИСОВКА 60 FPS ===
  function renderLoop(now) {
    if (screenGame.classList.contains("active") && cfg) draw(now || 0);
    requestAnimationFrame(renderLoop);
  }
  requestAnimationFrame(renderLoop);

  function draw(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pulse = 1 + Math.sin(now / 180) * 0.06;

    // 1. Фон, камни, тьма, огонь, ящики
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        const x = c * cellSize, y = r * cellSize;
        if (!cfg.mask[r][c]) {
          ctx.fillStyle = "rgba(35,30,28,0.92)";
          ctx.fillRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
          ctx.strokeStyle = "#5c534a";
          ctx.strokeRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
          continue;
        }
        if (dark[r][c] === 2) ctx.fillStyle = "rgba(92,18,128,0.92)";
        else if (dark[r][c] === 1) ctx.fillStyle = "rgba(45,12,60,0.84)";
        else ctx.fillStyle = (r + c) % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.16)";
        ctx.fillRect(x + 1, y + 1, cellSize - 2, cellSize - 2);

        if (dark[r][c] > 0) {
          ctx.strokeStyle = dark[r][c] === 2 ? "#f0abfc" : "#b56bff";
          ctx.lineWidth = dark[r][c] === 2 ? 2.5 : 1.5;
          ctx.strokeRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
          ctx.lineWidth = 1;
        }
        if (fire[r][c]) {
          ctx.fillStyle = "rgba(255,85,20,0.34)";
          ctx.fillRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
          ctx.strokeStyle = "#ff6b2b"; ctx.lineWidth = 2;
          ctx.strokeRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
          ctx.lineWidth = 1;
        }
        if (crates[r][c]) {
          ctx.fillStyle = "#6e4722";
          ctx.fillRect(x + 4, y + 4, cellSize - 8, cellSize - 8);
          ctx.strokeStyle = "#c9924d"; ctx.lineWidth = 2;
          ctx.strokeRect(x + 4, y + 4, cellSize - 8, cellSize - 8);
          ctx.beginPath();
          ctx.moveTo(x + 6, y + 6); ctx.lineTo(x + cellSize - 6, y + cellSize - 6);
          ctx.moveTo(x + cellSize - 6, y + 6); ctx.lineTo(x + 6, y + cellSize - 6);
          ctx.stroke(); ctx.lineWidth = 1;
        }
      }
    }

    // 2. Фишки и верхние препятствия
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        const cell = grid[r][c];
        if (!cell) continue;
        const x = c * cellSize, y = r * cellSize;
        const isSel = selected && selected.r === r && selected.c === c;
        const cx = x + cellSize / 2 + cell.ox;
        const cy = y + cellSize / 2 + cell.oy;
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

        if (ice[r][c]) {
          ctx.fillStyle = "rgba(125,220,255,0.36)";
          ctx.fillRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
          ctx.strokeStyle = "#a5f3fc"; ctx.lineWidth = 2;
          ctx.strokeRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
          ctx.lineWidth = 1;
        }
        if (web[r][c]) {
          ctx.strokeStyle = "rgba(235,240,255,0.85)"; ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x + 4, y + 4); ctx.lineTo(x + cellSize - 4, y + cellSize - 4);
          ctx.moveTo(x + cellSize - 4, y + 4); ctx.lineTo(x + 4, y + cellSize - 4);
          ctx.moveTo(x + cellSize / 2, y + 3); ctx.lineTo(x + cellSize / 2, y + cellSize - 3);
          ctx.moveTo(x + 3, y + cellSize / 2); ctx.lineTo(x + cellSize - 3, y + cellSize / 2);
          ctx.stroke(); ctx.lineWidth = 1;
        }
        if (chains[r][c]) {
          ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(x + 6, y + 6); ctx.lineTo(x + cellSize - 6, y + cellSize - 6);
          ctx.moveTo(x + cellSize - 6, y + 6); ctx.lineTo(x + 6, y + cellSize - 6);
          ctx.stroke(); ctx.lineWidth = 1;
        }
        if (isSel) {
          ctx.strokeStyle = "#ffe37a"; ctx.lineWidth = 3;
          ctx.strokeRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
          ctx.lineWidth = 1;
        }
      }
    }

    // 3. Эффекты
    for (let i = rings.length - 1; i >= 0; i--) {
      const rg = rings[i];
      rg.life -= 0.05; rg.r += (rg.maxR - rg.r) * 0.22;
      if (rg.life <= 0) { rings.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = rg.life;
      ctx.strokeStyle = rg.color; ctx.lineWidth = 4 * rg.life;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.14; pt.life -= 0.036;
      if (pt.life <= 0) { particles.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = pt.life; ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.rad * pt.life, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const pp = popups[i];
      pp.y -= 0.9; pp.life -= 0.024;
      if (pp.life <= 0) { popups.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = pp.life;
      ctx.font = "bold 15px Georgia"; ctx.textAlign = "center";
      ctx.strokeStyle = "#1a1105"; ctx.lineWidth = 3;
      ctx.strokeText(pp.text, pp.x, pp.y);
      ctx.fillStyle = pp.color; ctx.fillText(pp.text, pp.x, pp.y);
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
      ctx.strokeStyle = cell.sp === "color" ? "#fff" : "#ffe37a"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, s / 2 - 1, 0, Math.PI * 2); ctx.stroke();
      ctx.font = "bold 14px sans-serif"; ctx.fillStyle = "#fff";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(cell.sp === "line" ? "⚡" : cell.sp === "bomb" ? "💥" : "✦", 0, 0);
    }
  }

  // === УПРАВЛЕНИЕ ===
  const isLockedCell = (r, c) => !cfg.mask[r][c] || crates[r][c] || chains[r][c] || web[r][c] || ice[r][c];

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
    if (!pos || isLockedCell(pos.r, pos.c) || !grid[pos.r][pos.c]) return;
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
    if (isLockedCell(a.r, a.c) || isLockedCell(b.r, b.c) || !grid[a.r][a.c] || !grid[b.r][b.c]) return;
    busy = true; comboCount = 0;
    await animateSwap(a, b);
    [grid[a.r][a.c], grid[b.r][b.c]] = [grid[b.r][b.c], grid[a.r][a.c]];

    const ca = grid[a.r][a.c], cb = grid[b.r][b.c];
    const comboBonus = ca && cb && ca.sp && cb.sp && ca.sp !== "drop" && cb.sp !== "drop";
    const colorSwap = (ca?.sp === "color" && cb?.sp !== "drop") || (cb?.sp === "color" && ca?.sp !== "drop");

    if (comboBonus || colorSwap) {
      if (cfg.moves < 999) movesLeft--;
      addGoal("combos", 1); addScore(250);
      spawnRing(a.r, a.c, "#ffe37a", cellSize * 3.2);
      if (comboBonus) blastArea(a.r, a.c, 2);
      else {
        const targetT = ca.sp === "color" ? cb.t : ca.t;
        grid[a.r][a.c] = grid[b.r][b.c] = null;
        clearColor(targetT);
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

    if (cfg.moves < 999) movesLeft--;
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

  function addGoal(type, amount = 1, gemType = -1) {
    cfg.goals.forEach(g => {
      if (g.type === type && (type !== "gems" || g.gem === gemType)) {
        g.progress = Math.min(g.target, g.progress + amount);
      }
    });
  }

  function addScore(pts) {
    score += pts;
    cfg.goals.forEach(g => {
      if (g.type === "score") g.progress = Math.min(g.target, score);
    });
  }

  function damageAdjacent(r, c) {
    const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
    for (const [dr, dc] of dirs) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= cfg.rows || nc < 0 || nc >= cfg.cols) continue;
      if (ice[nr][nc]) {
        ice[nr][nc] = false; spawnParticles(nr, nc, "#a5f3fc", 10); addGoal("ice", 1); addScore(40);
      }
      if (crates[nr][nc]) {
        crates[nr][nc] = false; spawnParticles(nr, nc, "#c9924d", 12); addGoal("crates", 1); addScore(50);
      }
      if (fire[nr][nc]) {
        fire[nr][nc] = false; spawnParticles(nr, nc, "#ff6b2b", 10); addGoal("fire", 1); addScore(40);
      }
      if (web[nr][nc]) {
        web[nr][nc] = false; spawnParticles(nr, nc, "#e2e8f0", 10); addGoal("web", 1); addScore(40);
      }
    }
  }

  async function processMatches(sets) {
    comboCount++;
    const toClear = new Set(), spawns = [];
    const counts = {};
    sets.forEach(run => run.forEach(p => {
      const k = `${p.r},${p.c}`;
      toClear.add(k); counts[k] = (counts[k] || 0) + 1;
    }));

    const bombKey = Object.keys(counts).find(k => counts[k] >= 2);
    if (bombKey) {
      const [br, bc] = bombKey.split(",").map(Number);
      if (grid[br][bc]) spawns.push({ r: br, c: bc, t: grid[br][bc].t, sp: "bomb" });
    }
    sets.forEach(run => {
      const mid = run[Math.floor(run.length / 2)];
      if (spawns.some(s => s.r === mid.r && s.c === mid.c)) return;
      if (run.length >= 5) spawns.push({ r: mid.r, c: mid.c, t: grid[mid.r][mid.c].t, sp: "color" });
      else if (run.length === 4) spawns.push({ r: mid.r, c: mid.c, t: grid[mid.r][mid.c].t, sp: "line" });
    });

    const cells = [...toClear].map(k => k.split(",").map(Number));
    if (comboCount >= 2 && cells.length) {
      spawnPopup(cells[0][0], cells[0][1], `Комбо x${comboCount}!`, "#ffd95e");
    }

    await animate(160, p => {
      const s = 1 - easeOutCubic(p);
      cells.forEach(([r, c]) => {
        if (grid[r][c] && !chains[r][c] && !web[r][c]) {
          grid[r][c].scale = Math.max(0.05, s); grid[r][c].alpha = s;
        }
      });
    });

    cells.forEach(([r, c]) => {
      damageAdjacent(r, c);
      clearCell(r, c);
    });
    spawns.forEach(s => {
      grid[s.r][s.c] = makeGem(s.t, s.sp);
      spawnRing(s.r, s.c, "#ffe37a", cellSize * 1.4);
      addGoal("combos", 1); addScore(120);
    });

    addScore(cells.length * 30 * comboCount);
    chargeAllies(cells.length * 6);
    updateHUD();
  }

  function clearCell(r, c, fromBlast = false) {
    if (!cfg.mask[r][c]) return;
    if (crates[r][c]) {
      crates[r][c] = false; spawnParticles(r, c, "#c9924d", 12); addGoal("crates", 1); addScore(50);
      return;
    }
    if (fire[r][c]) {
      fire[r][c] = false; spawnParticles(r, c, "#ff6b2b", 10); addGoal("fire", 1); addScore(40);
    }
    const cell = grid[r][c];
    if (!cell || cell.sp === "drop") return;

    if (chains[r][c]) {
      chains[r][c] = false; cell.scale = 1; cell.alpha = 1;
      spawnParticles(r, c, "#cbd5e1", 12); addGoal("chains", 1); addScore(50);
      return;
    }
    if (web[r][c]) {
      web[r][c] = false; cell.scale = 1; cell.alpha = 1;
      spawnParticles(r, c, "#e2e8f0", 10); addGoal("web", 1); addScore(50);
      return;
    }
    if (ice[r][c] && fromBlast) {
      ice[r][c] = false; spawnParticles(r, c, "#a5f3fc", 10); addGoal("ice", 1); addScore(40);
    }
    if (dark[r][c] > 0) {
      dark[r][c]--;
      spawnParticles(r, c, "#c084fc", 10);
      if (dark[r][c] === 0) addGoal("darkness", 1);
      addScore(40);
    }
    addGoal("gems", 1, cell.t);
    spawnParticles(r, c, GEM_COLORS[cell.t] || "#ffe37a", 7);

    const sp = cell.sp;
    grid[r][c] = null;
    if (sp === "line") {
      spawnRing(r, c, "#5ac8fa", cellSize * 3.2);
      for (let i = 0; i < cfg.cols; i++) clearCell(r, i, true);
    } else if (sp === "bomb") {
      spawnRing(r, c, "#ff9f43", cellSize * 2.4);
      blastArea(r, c, 1);
    }
  }

  function blastArea(cr, cc, rad) {
    for (let r = Math.max(0, cr - rad); r <= Math.min(cfg.rows - 1, cr + rad); r++)
      for (let c = Math.max(0, cc - rad); c <= Math.min(cfg.cols - 1, cc + rad); c++)
        clearCell(r, c, true);
  }

  function clearColor(t) {
    for (let r = 0; r < cfg.rows; r++)
      for (let c = 0; c < cfg.cols; c++)
        if (grid[r][c] && grid[r][c].t === t) clearCell(r, c, true);
  }

  function hasPossibleMoves() {
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        const a = grid[r][c];
        if (!a || isLockedCell(r, c) || a.sp === "drop") continue;
        for (const [dr, dc] of [[0,1],[1,0]]) {
          const nr = r + dr, nc = c + dc;
          if (nr >= cfg.rows || nc >= cfg.cols || isLockedCell(nr, nc)) continue;
          const b = grid[nr][nc];
          if (!b || b.sp === "drop") continue;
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
    spawnPopup(3, 3, "Нет ходов! Сброс...", "#ffd95e");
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

  async function settleBoard() {
    while (true) {
      const falling = [];
      for (let c = 0; c < cfg.cols; c++) {
        // Падение только в открытые клетки (не камни и не ящики)
        let wr = cfg.rows - 1;
        while (wr >= 0 && (!cfg.mask[wr][c] || crates[wr][c])) wr--;
        for (let r = wr; r >= 0; r--) {
          if (!cfg.mask[r][c] || crates[r][c]) continue;
          if (grid[r][c]) {
            if (wr !== r) {
              const g = grid[r][c];
              const dy = (wr - r) * cellSize;
              grid[wr][c] = g; grid[r][c] = null;
              g.oy = -dy; falling.push({ g, startOy: -dy });
            }
            wr--;
            while (wr >= 0 && (!cfg.mask[wr][c] || crates[wr][c])) wr--;
          }
        }
        while (wr >= 0) {
          if (cfg.mask[wr][c] && !crates[wr][c]) {
            const g = makeGem(Math.floor(Math.random() * cfg.gemTypes));
            const dy = (wr + 1) * cellSize + 15;
            g.oy = -dy; grid[wr][c] = g; falling.push({ g, startOy: -dy });
          }
          wr--;
        }
      }

      if (falling.length) {
        await animate(220, p => {
          const k = 1 - easeOutBack(p);
          falling.forEach(item => { item.g.oy = item.startOy * Math.max(0, k); });
        });
        falling.forEach(item => { item.g.oy = 0; });
      }

      // Проверка спуска корон до нижней открытой клетки столбца
      if (cfg.goals.some(g => g.type === "drop")) {
        for (let c = 0; c < cfg.cols; c++) {
          let bot = cfg.rows - 1;
          while (bot >= 0 && (!cfg.mask[bot][c] || crates[bot][c])) bot--;
          if (bot >= 0 && grid[bot][c]?.sp === "drop") {
            spawnParticles(bot, c, "#ffd754", 16);
            grid[bot][c] = null; addGoal("drop", 1); addScore(150);
          }
        }
      }

      updateHUD();
      const next = findMatches();
      if (!next.length) break;
      await processMatches(next);
    }

    if (!allGoalsDone() && (cfg.timeLimit ? timeLeft > 0 : true) && (cfg.moves < 999 ? movesLeft > 0 : true) && !hasPossibleMoves()) {
      await shuffleBoard();
    }
    busy = false;
  }

  // === 6 ГЕРОЕВ ===
  function isAllyUnlocked(k) {
    return save.testAll || cfg.level >= ALLY_UNLOCK[k];
  }

  function chargeAllies(amount) {
    Object.keys(allyCharge).forEach(k => {
      if (isAllyUnlocked(k)) allyCharge[k] = Math.min(100, allyCharge[k] + amount);
    });
    updateAlliesUI();
  }

  function updateAlliesUI() {
    document.querySelectorAll(".ally-card").forEach(btn => {
      const k = btn.dataset.ally;
      const unlocked = isAllyUnlocked(k);
      btn.classList.toggle("locked", !unlocked);
      btn.classList.toggle("ready", unlocked && allyCharge[k] >= 100);
      $(`fill-${k}`).style.width = (unlocked ? allyCharge[k] : 0) + "%";
    });
  }

  document.querySelectorAll(".ally-card").forEach(btn => {
    btn.onclick = async () => {
      const k = btn.dataset.ally;
      if (busy || !isAllyUnlocked(k) || allyCharge[k] < 100) return;
      busy = true; allyCharge[k] = 0; updateAlliesUI();
      const midR = 3, midC = 3;

      if (k === "sam") {
        if (cfg.moves < 999) movesLeft += 3;
        if (cfg.timeLimit > 0) timeLeft += 10;
        spawnPopup(midR, midC, cfg.timeLimit ? "+10 СЕК!" : "+3 ХОДА!", "#4cd964");
      } else if (k === "gandalf") {
        spawnRing(midR, midC, "#ffe37a", cellSize * 3.5);
        spawnPopup(midR, midC, "Удар посохом!", "#ffe37a");
        blastArea(midR, midC, 1);
      } else if (k === "merry") {
        spawnRing(midR, midC, "#ff5e3a", cellSize * 3.8);
        spawnPopup(midR, midC, "Фейерверк!", "#ff9f43");
        clearColor(Math.floor(Math.random() * cfg.gemTypes));
      } else if (k === "aragorn") {
        spawnRing(midR, midC, "#5ac8fa", cellSize * 4);
        spawnPopup(midR, midC, "Клинок Андурил!", "#a5f3fc");
        for (let i = 0; i < cfg.cols; i++) { clearCell(midR, i, true); clearCell(i, midC, true); }
      } else if (k === "legolas") {
        spawnPopup(midR, midC, "Залп стрел!", "#8dff9f");
        const targets = [];
        for (let r = 0; r < cfg.rows; r++)
          for (let c = 0; c < cfg.cols; c++)
            if (cfg.mask[r][c] && (crates[r][c] || ice[r][c] || chains[r][c] || web[r][c] || fire[r][c] || dark[r][c] > 0))
              targets.push([r, c]);
        for (let i = 0; i < 5; i++) {
          const t = targets.length ? targets.splice(Math.floor(Math.random() * targets.length), 1)[0]
                                   : [Math.floor(Math.random() * cfg.rows), Math.floor(Math.random() * cfg.cols)];
          spawnRing(t[0], t[1], "#4cd964", cellSize * 1.4);
          clearCell(t[0], t[1], true);
        }
      } else if (k === "gimli") {
        spawnPopup(midR, midC, "Удар секирой!", "#ff9f43");
        const r1 = 1 + Math.floor(Math.random() * 5);
        const r2 = (r1 + 2) % cfg.rows;
        spawnRing(r1, 3, "#ff9f43", cellSize * 3.2);
        spawnRing(r2, 3, "#ff9f43", cellSize * 3.2);
        for (let c = 0; c < cfg.cols; c++) { clearCell(r1, c, true); clearCell(r2, c, true); }
      }

      await settleBoard();
      checkEnd();
    };
  });

  // === HUD И ФИНАЛ ===
  function allGoalsDone() {
    return cfg.goals.every(g => g.progress >= g.target);
  }

  function updateHUD() {
    $("hud-level").textContent = cfg.level;
    const movesBox = $("hud-moves-box"), timeBox = $("hud-time-box");
    movesBox.classList.toggle("hidden", cfg.moves >= 999);
    timeBox.classList.toggle("hidden", cfg.timeLimit <= 0);
    $("hud-moves").textContent = movesLeft;
    $("hud-time").textContent = `${Math.max(0, timeLeft)}с`;

    const names = {
      darkness: "🌑 ТЬМА", chains: "⛓️ ЦЕПИ", ice: "❄️ ЛЁД",
      drop: "👑 КОРОНЫ", combos: "⚡ БОНУСЫ", web: "🕸️ ПАУТИНА",
      crates: "📦 ЯЩИКИ", fire: "🔥 ОГОНЬ", score: "⭐ ОЧКИ"
    };
    const wrap = $("hud-goals");
    wrap.innerHTML = "";
    cfg.goals.forEach(g => {
      const done = g.progress >= g.target;
      const label = g.type === "gems" ? `💎 ${GEM_NAMES[g.gem]}` : names[g.type];
      const div = document.createElement("div");
      div.className = "goal-pill" + (done ? " done" : "");
      div.textContent = `${label} ${g.progress}/${g.target}` + (done ? " ✓" : "");
      wrap.appendChild(div);
    });
  }

  function checkEnd(timeOut = false) {
    updateHUD();
    if (allGoalsDone()) {
      stopTimer();
      const left = cfg.timeLimit > 0 && cfg.moves >= 999 ? timeLeft : movesLeft;
      const st = left >= 8 ? 3 : left >= 4 ? 2 : 1;
      save.stars[cfg.level] = Math.max(save.stars[cfg.level] || 0, st);
      if (cfg.level >= save.unlocked && cfg.level < 1150) save.unlocked = cfg.level + 1;
      persist();

      const openRes = () => {
        $("result-title").textContent = "Победа!";
        $("result-stars").textContent = "★".repeat(st) + "☆".repeat(3 - st);
        $("result-desc").textContent = cfg.level === 1150 ? "Средиземье спасено! Все 1150 уровней пройдены!" : `Уровень ${cfg.level} завершён.`;
        $("btn-res-next").textContent = cfg.level < 1150 ? "Следующий" : "На карту";
        $("btn-res-next").onclick = () => {
          modalResult.classList.add("hidden");
          if (cfg.level < 1150) startLevel(cfg.level + 1); else goMap();
        };
        modalResult.classList.remove("hidden");
      };
      if (cfg.hasStory) showStory(cfg.level, openRes);
      else openRes();
    } else if (timeOut || (cfg.moves < 999 && movesLeft <= 0)) {
      stopTimer(); busy = true;
      $("result-title").textContent = timeOut ? "Время вышло!" : "Ходы закончились";
      $("result-stars").textContent = "☆☆☆";
      $("result-desc").textContent = "Не сдавайся — попробуй ещё раз!";
      $("btn-res-next").textContent = "Повторить";
      $("btn-res-next").onclick = () => { modalResult.classList.add("hidden"); startLevel(cfg.level); };
      modalResult.classList.remove("hidden");
    }
  }

  function goMap() {
    stopTimer();
    modalResult.classList.add("hidden");
    modalGuide.classList.add("hidden");
    screenGame.classList.remove("active");
    screenMap.classList.add("active");
    renderMap();
  }

  $("btn-back").onclick = goMap;
  $("btn-res-map").onclick = goMap;
  window.onAndroidBack = () => { if (screenGame.classList.contains("active")) goMap(); };

  renderMap();
})();
