const CHAPTERS = [
  {
    id: 0, name: "Глава I: Шир", start: 1, end: 50,
    maps: ["img/map_shire.jpg", "img/map_shire_2.jpg", "img/map_shire_3.jpg", "img/map_shire_4.jpg", "img/map_shire_5.jpg"],
    stageNames: ["Хоббитон", "Поля Мэггота", "Переправа", "Вековечный лес", "Бри и Заветерь"],
    bg: "img/map_shire.jpg",
    desc: "50 уровней. Разминка и первые испытания пути из Шира."
  },
  {
    id: 1, name: "Глава II: Ривенделл и Мория", start: 51, end: 150,
    maps: ["img/map_rivendell.jpg"],
    stageNames: ["Тропы Ривенделла", "Перевал Карадрас", "Врата Мории", "Залы Казад-Дума"],
    bg: "img/bg_moria.jpg",
    desc: "100 уровней. Каменные завалы, лёд Карадраса и ящики орков."
  },
  {
    id: 2, name: "Глава III: Лориэн и Рохан", start: 151, end: 350,
    maps: ["img/map_rohan.jpg"],
    stageNames: ["Золотой лес", "Равнины Рохана", "Хельмова Падь", "Изенгард"],
    bg: "img/bg_rohan.jpg",
    desc: "200 уровней. Двойная тьма, паутина и двойные испытания (ходы + время)."
  },
  {
    id: 3, name: "Глава IV: Гондор", start: 351, end: 650,
    maps: ["img/map_gondor.jpg"],
    stageNames: ["Осгилиат", "Минас Тирит", "Пеленнорские поля", "Чёрные Врата"],
    bg: "img/bg_gondor.jpg",
    desc: "300 уровней. Жёсткий лимит ходов и комбинированные задания."
  },
  {
    id: 4, name: "Глава V: Мордор", start: 651, end: 1150,
    maps: ["img/map_mordor.jpg"],
    stageNames: ["Кирит Унгол", "Равнина Горгорот", "Барад-Дур", "Роковая Гора"],
    bg: "img/bg_mordor.jpg",
    desc: "500 уровней. Огонь Ородруина и максимальная сложность до финала."
  }
];

const ROAD_POINTS = [
  { x: 24, y: 84 }, { x: 46, y: 78 }, { x: 68, y: 72 }, { x: 56, y: 63 }, { x: 34, y: 56 },
  { x: 28, y: 46 }, { x: 52, y: 40 }, { x: 72, y: 33 }, { x: 54, y: 24 }, { x: 38, y: 15 }
];

const STORY_SCROLLS = {
  1: { title: "Нежданное путешествие", short: "Фродо покидает уютный Бэг-Энд с Кольцом Всевластья.", full: "Гэндальф раскрыл тайну старого кольца Бильбо. Пока Чёрные Всадники ищут Шир, нужно незаметно уйти к Бри." },
  10: { title: "Поля фермера Мэггота", short: "Хоббиты скрываются от погони среди золотых полей.", full: "Тень назгулов уже легла на тихие дороги. Мерри и Пиппин присоединяются к отряду у переправы." },
  25: { title: "Тайны Вековечного леса", short: "Древние деревья шепчут и пытаются сбить путников с пути.", full: "Лишь песни Тома Бомбадила помогают выбраться из чащи и миновать туманные Могильники." },
  50: { title: "Огни Заветери", short: "На вершине Амон Сул отряд встречает ночь лицом к лицу с Тенью.", full: "Странник Арагорн ведёт раненого Фродо к спасительному Ривенделлу. Глава I завершена!" },
  51: { title: "Совет Элронда", short: "В Ривенделле рождается Братство Кольца.", full: "Девять хранителей клянутся дойти до Ородруина. Впереди — заснеженный перевал Карадрас и копи Мории." },
  151: { title: "Свет Лориэна", short: "Владычица Галадриэль дарит Братству дары и надежду.", full: "После тьмы Мории отряд выходит на просторы Рохана, где уже собирается буря у Хельмовой Пади." },
  351: { title: "Белый Город", short: "Сигнальные огни зажжены — Гондор зовёт на помощь.", full: "Армии Мордора подходят к стенам Минас Тирита. Судьба Средиземья решается в великой битве." },
  651: { title: "Земля Теней", short: "Чёрные Врата позади. Впереди — лишь пепел и огонь Роковой Горы.", full: "Последний и самый долгий путь. Каждый шаг приближает Кольцо к жерлу Ородруина." },
  1150: { title: "Конец Третьей Эпохи", short: "Кольцо уничтожено! Тень рассеялась над Средиземьем.", full: "Великое путешествие завершено. Орлы уносят героев со склонов Роковой Горы." }
};

// Спрайт-лист иконок img/icons.png (3 колонки x 3 строки)
const GOAL_META = {
  warmup:   { name: "Разминка",  iconIdx: 2, desc: "Первые уровни — без сложных заданий! Просто собирай любые 3 в ряд и набирай очки, чтобы освоиться с управлением и комбо." },
  gems:     { name: "Реликвии",  iconIdx: -1, desc: "Собирай в ряд по 3 или больше указанных реликвий, чтобы выполнить цель." },
  combos:   { name: "Бонусы",    iconIdx: 1, desc: "Собирай 4 в ряд (молния), уголок Г/Т (бомба) или 5 в ряд (Сильмариль), а также скрещивай бонусы между собой." },
  score:    { name: "Очки",      iconIdx: 2, desc: "Набирай очки за совпадения. Длинные ряды, каскады и взрывы бонусов дают в разы больше очков!" },
  darkness: { name: "Тьма",      iconIdx: 3, desc: "Собирай комбинации прямо поверх фиолетовых клеток Тьмы. Двойная яркая тьма требует двух ударов." },
  chains:   { name: "Цепи",      iconIdx: 4, desc: "Фишки в цепях нельзя двигать. Собирай комбинации с их участием или бей по ним бонусами, чтобы разорвать цепи." },
  drop:     { name: "Короны",    iconIdx: 0, desc: "Убирай фишки под золотыми коронами, чтобы опустить их до самого нижнего ряда поля." },
  ice:      { name: "Лёд",       iconIdx: 5, desc: "Лёд Карадраса тает, когда ты собираешь комбинацию на соседней клетке или задеваешь его взрывом." },
  crates:   { name: "Ящики",     iconIdx: 6, desc: "Ящики орков преграждают путь фишкам. Разбивай их совпадениями рядом или способностями героев." },
  webs:     { name: "Паутина",   iconIdx: 7, desc: "Липкая паутина Шелоб держит фишку. Собирай комбинацию с этой фишкой или сжигай её бонусами." },
  fire:     { name: "Огонь",     iconIdx: 8, desc: "Пылающие клетки Ородруина нужно потушить, собирая комбинации прямо на них или взрывая рядом бонусы." }
};

const EXTRA_GUIDES = {
  timer:  { title: "Уровень на время!", iconIdx: 2, text: "Здесь вместо ходов (или вместе с ними) тикает таймер. Действуй быстро — Сэм добавляет +10 секунд!" },
  rocks:  { title: "Каменные завалы",  iconIdx: 6, text: "В пещерах и горах часть клеток завалена камнями. Фишки обходят их стороной." },
  sam:    { title: "Герой: Сэм",        iconIdx: 2, text: "Сэм всегда придёт на выручку: заряди его полоску и получи +3 хода (или +10 секунд на уровне с таймером)." },
  gandalf:{ title: "Герой: Гэндальф",   iconIdx: 1, text: "Удар посохом Гэндальфа очищает область 3×3 в центре поля." },
  merry:  { title: "Герои: Хоббиты",    iconIdx: 1, text: "Фейерверк Мерри и Пиппина разом уничтожает все фишки одного случайного цвета." },
  aragorn:{ title: "Герой: Арагорн",    iconIdx: 1, text: "Клинок Андурил рассекает крестом всю центральную строку и весь центральный столбец!" },
  legolas:{ title: "Герой: Леголас",    iconIdx: 1, text: "Залп из 5 эльфийских стрел бьёт точно в клетки с препятствиями и целями задания." },
  gimli:  { title: "Герой: Гимли",      iconIdx: 6, text: "Могучий удар секирой сносит сразу 2 случайные строки поля целиком!" }
};

function getChapterByLevel(lvl) {
  return CHAPTERS.find(c => lvl >= c.start && lvl <= c.end) || CHAPTERS[0];
}

function getLevelConfig(lvl) {
  const ch = getChapterByLevel(lvl);
  const cols = 7, rows = 7;
  const gemTypes = lvl <= 5 ? 5 : 6;

  // Уровни 1-7: разминка без сложных заданий
  if (lvl <= 7) {
    return {
      level: lvl, chapter: ch, cols, rows, gemTypes,
      moves: 18 - Math.floor(lvl / 3),
      timeLimit: 0,
      hasRocks: false,
      rockMask: null,
      goals: [{ type: "warmup", target: 450 + lvl * 180 }],
      hasStory: Boolean(STORY_SCROLLS[lvl])
    };
  }

  // Сколько заданий: строго по нарастающей (1 -> 2 -> 3)
  let goalCount = 1;
  if (ch.id === 0 && lvl >= 18 && lvl % 3 === 0) goalCount = 2;
  else if (ch.id === 1 && lvl % 2 === 0) goalCount = 2;
  else if (ch.id === 2) goalCount = (lvl % 5 === 0) ? 3 : (lvl % 2 === 0 ? 2 : 1);
  else if (ch.id === 3) goalCount = (lvl % 3 === 0) ? 3 : 2;
  else if (ch.id === 4) goalCount = (lvl % 2 === 0) ? 3 : 2;

  // Таймер: с 10 уровня периодически, с 3 главы иногда двойное испытание (ходы + время)
  const isDual = ch.id >= 2 && lvl % 9 === 0;
  const isTimedOnly = !isDual && ((ch.id <= 2 && lvl >= 10 && lvl % 5 === 0) || (ch.id >= 3 && lvl % 4 === 0));

  // Баланс ходов и времени с учётом количества заданий
  const goalTimeBonus = goalCount === 3 ? 20 : (goalCount === 2 ? 10 : 0);
  const timeLimit = (isTimedOnly || isDual) ? Math.max(42, 60 - ch.id * 4 - (lvl % 6) + goalTimeBonus) : 0;

  const goalMoveBonus = goalCount === 3 ? 4 : (goalCount === 2 ? 2 : 0);
  const moves = isTimedOnly ? 0 : Math.max(14, 20 - ch.id * 1.5 - Math.floor((lvl % 25) / 10) + goalMoveBonus);
  const movesRounded = Math.round(moves);

  // Доступный пул заданий по прогрессу
  const pool = ["gems", "score", "combos"];
  if (lvl >= 12) pool.push("darkness");
  if (lvl >= 16) pool.push("chains");
  if (lvl >= 22) pool.push("drop");
  if (lvl >= 51) pool.push("ice", "crates");
  if (lvl >= 151) pool.push("webs");
  if (lvl >= 351) pool.push("fire");

  // Коэффициент уменьшения каждой цели, если их 2 или 3 сразу (чтобы не перегружать поле 7x7)
  const scale = goalCount === 3 ? 0.56 : (goalCount === 2 ? 0.74 : 1.0);

  const goals = [];
  const used = new Set();
  for (let i = 0; i < goalCount; i++) {
    const pick = pool[(lvl * 3 + i * 2) % pool.length];
    if (used.has(pick)) continue;
    used.add(pick);

    let target = 10;
    let targetGem = (lvl + i) % gemTypes;
    if (pick === "gems") target = Math.max(8, Math.round((11 + ch.id * 2.5 + (lvl % 4)) * scale));
    else if (pick === "score") target = Math.round(((1000 + ch.id * 420 + (lvl % 10) * 60) * scale) / 50) * 50;
    else if (pick === "combos") target = Math.max(2, Math.min(5, Math.round((2 + ch.id * 0.7 + (lvl % 2)) * scale)));
    else if (pick === "darkness") target = Math.max(4, Math.min(14, Math.round((6 + ch.id * 2 + (lvl % 4)) * scale)));
    else if (pick === "chains") target = Math.max(4, Math.min(12, Math.round((5 + ch.id * 1.8 + (lvl % 3)) * scale)));
    else if (pick === "drop") target = Math.max(2, Math.min(4, Math.round((2 + Math.floor(ch.id / 2)) * scale)));
    else if (pick === "ice") target = Math.max(4, Math.min(12, Math.round((5 + ch.id * 1.8 + (lvl % 3)) * scale)));
    else if (pick === "crates") target = Math.max(3, Math.min(10, Math.round((4 + ch.id * 1.5 + (lvl % 3)) * scale)));
    else if (pick === "webs") target = Math.max(4, Math.min(11, Math.round((5 + ch.id * 1.6 + (lvl % 3)) * scale)));
    else if (pick === "fire") target = Math.max(4, Math.min(11, Math.round((5 + ch.id * 1.6 + (lvl % 3)) * scale)));

    goals.push({ type: pick, target, targetGem });
  }

  // Каменные завалы со 2 главы
  const hasRocks = ch.id >= 1 && lvl % 3 === 1;
  const rockMask = hasRocks ? buildRockMask(rows, cols, lvl % 4) : null;

  return {
    level: lvl, chapter: ch, cols, rows, gemTypes,
    moves: movesRounded, timeLimit, hasRocks, rockMask, goals,
    hasStory: Boolean(STORY_SCROLLS[lvl])
  };
}

function buildRockMask(rows, cols, variant) {
  const m = Array.from({ length: rows }, () => Array(cols).fill(false));
  if (variant === 0) {
    m[0][0] = m[0][cols-1] = m[rows-1][0] = m[rows-1][cols-1] = true;
  } else if (variant === 1) {
    m[3][3] = true;
  } else if (variant === 2) {
    m[2][1] = m[2][cols-2] = m[4][1] = m[4][cols-2] = true;
  } else {
    m[0][0] = m[0][cols-1] = m[3][0] = m[3][cols-1] = true;
  }
  return m;
}
