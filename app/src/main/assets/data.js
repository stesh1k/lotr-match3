const CHAPTERS = [
  { id: 1, roman: "I",   name: "Шир",                 start: 1,   end: 50,   map: "img/map_shire.jpg",     bg: "img/bg_shire.jpg" },
  { id: 2, roman: "II",  name: "Ривенделл и Мория",   start: 51,  end: 150,  map: "img/map_rivendell.jpg", bg: "img/bg_moria.jpg" },
  { id: 3, roman: "III", name: "Лориэн и Рохан",      start: 151, end: 350,  map: "img/map_rohan.jpg",     bg: "img/bg_rohan.jpg" },
  { id: 4, roman: "IV",  name: "Гондор",              start: 351, end: 650,  map: "img/map_gondor.jpg",    bg: "img/bg_gondor.jpg" },
  { id: 5, roman: "V",   name: "Мордор",              start: 651, end: 1150, map: "img/map_mordor.jpg",    bg: "img/bg_mordor.jpg" }
];

const SHIRE_STAGE_MAPS = [
  "img/map_shire.jpg", "img/map_shire_2.jpg", "img/map_shire_3.jpg",
  "img/map_shire_4.jpg", "img/map_shire_5.jpg"
];
const SHIRE_STAGE_NAMES = [
  "Хоббитон", "Поля Мэггота", "Переправа", "Вековечный лес", "Бри и Заветерь"
];

const ROAD_POINTS = [
  { x: 28, y: 92 }, { x: 56, y: 86 }, { x: 76, y: 78 }, { x: 73, y: 69 }, { x: 54, y: 65 },
  { x: 25, y: 60 }, { x: 24, y: 49 }, { x: 53, y: 43 }, { x: 67, y: 32 }, { x: 46, y: 20 }
];

// Гайды — показываются один раз, когда игрок впервые встречает новую механику или героя
const GUIDES = {
  gems: {
    icon: "💍", title: "Сбор реликвий",
    text: "Меняй соседние фишки местами, чтобы собрать 3 или более в ряд. Сверху указаны обязательные задания — без их выполнения уровень не пройти!"
  },
  combos: {
    icon: "⚡", title: "Магические бонусы",
    text: "4 в ряд создают «Жало» (⚡ очищает линию), уголок Г/Т — Бомбу (💥 взрыв 3×3), а 5 в ряд — «Сильмариль» (✦ убирает весь цвет). Свайпни два бонуса друг на друга для супер-взрыва!"
  },
  timer: {
    icon: "⏳", title: "Уровень на время",
    text: "Успей выполнить все задания до того, как истечёт таймер! На поздних уровнях могут быть ограничены одновременно и ходы, и время."
  },
  darkness: {
    icon: "🌑", title: "Тьма под фишками",
    text: "Собирай комбинации прямо поверх фиолетовых клеток, чтобы рассеять Тьму. В Главе III появится Двойная тьма — её нужно пробить дважды."
  },
  chains: {
    icon: "⛓️", title: "Цепи Назгулов",
    text: "Закованную фишку нельзя двигать. Собери ряд с её участием или взорви бонус рядом, чтобы разорвать цепи."
  },
  drop: {
    icon: "👑", title: "Спуск Корон",
    text: "Убирай фишки под золотыми коронами, чтобы опустить их до самой нижней открытой клетки столбца."
  },
  ice: {
    icon: "❄️", title: "Лёд Карадраса",
    text: "Ледяная корка сковывает фишки. Собирай комбинации в соседних клетках или бей бонусами, чтобы растопить лёд."
  },
  crates: {
    icon: "📦", title: "Ящики орков",
    text: "Деревянные ящики мешают фишкам падать вниз. Разбивай их совпадениями в соседних клетках или взрывами бонусов."
  },
  web: {
    icon: "🕸️", title: "Паутина Шелоб",
    text: "Липкая паутина не даёт сдвинуть фишку. Освободи её, собрав с ней ряд, либо взорви рядом."
  },
  fire: {
    icon: "🔥", title: "Огонь Ородруина",
    text: "Пылающие клетки нужно потушить: собирай ряды прямо на них или в соседних клетках."
  },
  score: {
    icon: "⭐", title: "Очки доблести",
    text: "Набери нужное количество очков! Каскады, комбо и взрывы бонусов приносят в разы больше очков."
  },
  stones: {
    icon: "🪨", title: "Каменные завалы",
    text: "Непробиваемые камни меняют форму поля. Обходи их и используй бонусы, чтобы добраться до дальних углов."
  },
  multi: {
    icon: "🎯", title: "Комбинированные задания",
    text: "Теперь на уровне сразу несколько обязательных целей! Выполни каждую из них (все плашки сверху должны стать зелёными)."
  },
  ally_sam: {
    icon: "🌿", title: "Новый герой: Сэм",
    text: "Заряжай героев комбинациями. Когда портрет Сэма засветится, нажми на него — он добавит +3 хода (или +10 секунд на таймере)!"
  },
  ally_gandalf: {
    icon: "🧙", title: "Новый герой: Гэндальф",
    text: "Гэндальф присоединился к отряду! Его удар посохом взрывает область 3×3 в центре поля и пробивает препятствия."
  },
  ally_merry: {
    icon: "🎆", title: "Новые герои: Мерри и Пиппин",
    text: "Хоббиты запускают фейерверк, который уничтожает все фишки случайного цвета на поле."
  },
  ally_aragorn: {
    icon: "⚔️", title: "Новый герой: Арагорн",
    text: "Король-следопыт с клинком Андурил! Его удар очищает крестом всю центральную строку и весь центральный столбец."
  },
  ally_legolas: {
    icon: "🏹", title: "Новый герой: Леголас",
    text: "Эльфийский лучник! Его залп из 5 стрел бьёт точно по клеткам с препятствиями и целями уровня."
  },
  ally_gimli: {
    icon: "🪓", title: "Новый герой: Гимли",
    text: "Могучий гном! Его удар секирой сносит сразу 2 случайные строки поля вместе со всеми препятствиями."
  }
};

const STORY_SCROLLS = {
  5:    { title: "День рождения Бильбо", short: "Бильбо исчезает прямо на празднике, оставив Кольцо Фродо.", full: "Сто одиннадцатый день рождения Бильбо гремел на весь Шир. Надев золотое кольцо, он растворился в воздухе и ушёл к эльфам." },
  15:   { title: "Тень из прошлого", short: "Огонь очага проявляет на Кольце письмена Мордора.", full: "Гэндальф бросил Кольцо в пламя. На холодном золоте вспыхнули слова на Чёрном Наречии — это Единое Кольцо Саурона." },
  25:   { title: "Выход из Хоббитона", short: "Фродо и Сэм покидают родные холмы, а на дороге появляется Чёрный Всадник.", full: "Под покровом сумерек хоббиты вышли в путь, впервые услышав леденящий топот копыт Назгула." },
  35:   { title: "Баклендская переправа", short: "Прыжок на паром в последнюю секунду спасает от погони.", full: "Чёрная вода Брендивина отрезала путь преследователю, но дорога до Ривенделла только начиналась." },
  50:   { title: "Заветерь (Амон Сул)", short: "Ночная атака Назгулов. Бродяжник отбивает их огнём — впереди Ривенделл!", full: "Глава I «Шир» пройдена! Впереди Ривенделл и древние копи Мории." },
  75:   { title: "Совет Элронда", short: "В Ривенделле собирается Братство Кольца. Арагорн, Леголас и Гимли клянутся помочь.", full: "Девять хранителей выходят на юг, чтобы уничтожить Кольцо в пламени Роковой Горы." },
  110:  { title: "Перевал Карадрас", short: "Злая буря и лёд преграждают путь — Братство спускается под горы.", full: "Снежный обвал заставил путников повернуть к Западным Вратам Мории." },
  150:  { title: "Мост Кхазад-Дума", short: "Гэндальф преграждает путь Балрогу: «Ты не пройдёшь!»", full: "Глава II завершена! Братство выбирается из тьмы Мории к золотым лесам Лориэна." },
  220:  { title: "Золотой лес Лориэна", short: "Владычица Галадриэль дарует путникам свет и силы перед войной.", full: "В тишине Карас Галадона хранители обретают передышку и эльфийские дары." },
  350:  { title: "Битва при Хельмовой Пади", short: "На рассвете Рохиррим сокрушают орды Изенгарда!", full: "Глава III завершена! Сигнальные огни зовут на помощь Гондору." },
  500:  { title: "Сигнальные огни Гондора", short: "Огни на вершинах Белых гор вспыхивают один за другим.", full: "Рохан отвечает на зов. Осада Белого Города Минас Тирита начинается." },
  650:  { title: "Пеленнорские поля", short: "Тёмное войско разбито у стен Минас Тирита — путь к Мордору открыт.", full: "Глава IV завершена! Впереди мрачные земли Мордора." },
  850:  { title: "Логово Шелоб", short: "Фродо и Сэм пробираются сквозь липкую паутину перевала Кирит Унгол.", full: "Свет фиала Галадриэли разгоняет тьму в логове гигантской паучихи." },
  1000: { title: "Чёрные Врата", short: "Арагорн ведёт армию к Мораннону, чтобы отвлечь Око Саурона.", full: "Последний бой у Чёрных Врат даёт Хранителю шанс дойти до Роковой Горы." },
  1150: { title: "Роковая Гора", short: "Единое Кольцо повержено в пламя Ородруина! Средиземье свободно!", full: "Великий поход завершён. Башня Барад-Дур рухнула, и над Средиземьем взошёл мирный рассвет." }
};

function getChapterForLevel(lvl) {
  return CHAPTERS.find(ch => lvl >= ch.start && lvl <= ch.end) || CHAPTERS[0];
}

function getBoardMask(lvl, chId) {
  const mask = Array.from({ length: 7 }, () => Array(7).fill(true));
  if (chId === 1) return mask;
  const pattern = lvl % 6;
  if (pattern === 1) {
    mask[0][0] = mask[0][6] = mask[6][0] = mask[6][6] = false;
  } else if (pattern === 2) {
    mask[3][3] = false;
    if (chId >= 3) mask[2][3] = mask[4][3] = false;
  } else if (pattern === 3) {
    mask[2][1] = mask[2][5] = mask[4][1] = mask[4][5] = false;
  } else if (pattern === 4 && chId >= 3) {
    mask[0][3] = mask[6][3] = mask[3][0] = mask[3][6] = false;
  }
  return mask;
}

function getLevelConfig(lvl) {
  const ch = getChapterForLevel(lvl);
  const cols = 7, rows = 7;
  const gemTypes = lvl <= 5 ? 5 : 6;
  const mask = getBoardMask(lvl, ch.id);
  const hasStones = mask.some(row => row.some(v => !v));

  // Таймер и двойное ограничение (и время, и ходы)
  const isTimed = (ch.id === 1 && lvl >= 8 && lvl % 4 === 0) ||
                  (ch.id >= 2 && ch.id <= 3 && lvl % 4 === 0) ||
                  (ch.id >= 4 && lvl % 3 === 0);
  const dualLimit = isTimed && ((ch.id >= 3 && lvl % 12 === 0) || (ch.id >= 4 && lvl % 9 === 0));

  const timeLimit = isTimed ? Math.max(32, 65 - ch.id * 4 - (lvl % 10)) : 0;
  const baseMoves = Math.max(11, 20 - ch.id * 1.4 - Math.floor((lvl % 30) / 8));
  const moves = (!isTimed || dualLimit) ? Math.round(baseMoves + (dualLimit ? 4 : 0)) : 999;

  // Сколько обязательных заданий одновременно (от 1 до 3)
  let goalCount = 1;
  if (lvl >= 18 && lvl % 3 === 0) goalCount = 2;
  if (ch.id >= 2 && lvl % 2 === 0) goalCount = 2;
  if (ch.id >= 3 && lvl % 5 === 0) goalCount = 3;
  if (ch.id >= 4 && lvl % 3 === 0) goalCount = 3;
  if (ch.id === 5 && lvl % 2 === 1) goalCount = 3;

  // Доступный пул из 10 типов заданий по мере прогресса
  const pool = ["gems"];
  if (lvl >= 6)  pool.push("combos");
  if (lvl >= 12) pool.push("score");
  if (lvl >= 21) pool.push("darkness");
  if (lvl >= 31) pool.push("chains");
  if (lvl >= 36) pool.push("drop");
  if (lvl >= 51) pool.push("ice");
  if (lvl >= 65) pool.push("crates");
  if (lvl >= 151) pool.push("web");
  if (lvl >= 351) pool.push("fire");

  // Принудительные уровни знакомства с каждой механикой
  const forcedFirst = {
    6: "combos", 12: "score", 21: "darkness", 31: "chains", 36: "drop",
    51: "ice", 65: "crates", 151: "web", 351: "fire"
  };

  const chosenTypes = [];
  if (forcedFirst[lvl]) {
    chosenTypes.push(forcedFirst[lvl]);
  } else {
    const primary = pool[(lvl * 7 + ch.id * 3) % pool.length];
    chosenTypes.push(primary);
  }

  let step = 1;
  while (chosenTypes.length < goalCount && step < 20) {
    const cand = pool[(lvl * 3 + step * 5 + ch.id) % pool.length];
    // Не смешиваем 2 одинаковых типа
    if (!chosenTypes.includes(cand)) chosenTypes.push(cand);
    step++;
  }

  const scale = goalCount === 1 ? 1 : goalCount === 2 ? 0.72 : 0.56;
  const goals = chosenTypes.map((type, idx) => {
    const g = { type, target: 10, progress: 0 };
    if (type === "gems") {
      g.gem = (lvl + idx * 2) % gemTypes;
      g.target = Math.max(10, Math.round((16 + ch.id * 4 + (lvl % 15)) * scale));
    } else if (type === "darkness") {
      g.target = Math.max(5, Math.round((9 + ch.id * 2 + (lvl % 8)) * scale));
      g.doubleLayer = ch.id >= 3;
    } else if (type === "chains") {
      g.target = Math.max(4, Math.round((7 + ch.id * 2 + (lvl % 6)) * scale));
    } else if (type === "ice") {
      g.target = Math.max(5, Math.round((8 + ch.id * 2 + (lvl % 7)) * scale));
    } else if (type === "drop") {
      g.target = Math.max(2, Math.min(5, Math.round((2 + Math.floor(ch.id * 0.7)) * scale)));
    } else if (type === "combos") {
      g.target = Math.max(2, Math.min(7, Math.round((2 + ch.id + (lvl % 3)) * scale)));
    } else if (type === "web") {
      g.target = Math.max(4, Math.round((7 + ch.id * 2 + (lvl % 6)) * scale));
    } else if (type === "crates") {
      g.target = Math.max(4, Math.round((6 + ch.id * 2 + (lvl % 5)) * scale));
    } else if (type === "fire") {
      g.target = Math.max(4, Math.round((7 + ch.id * 2 + (lvl % 5)) * scale));
    } else if (type === "score") {
      g.target = Math.round((1200 + ch.id * 650 + (lvl % 20) * 80) * scale / 100) * 100;
    }
    return g;
  });

  return {
    level: lvl, chapter: ch, cols, rows, gemTypes, mask, hasStones,
    moves, timeLimit, dualLimit, goals,
    hasStory: Boolean(STORY_SCROLLS[lvl])
  };
}
