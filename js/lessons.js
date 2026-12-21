// Курс послойного метода для новичков. Каждый алгоритм проверен на модели:
// демо показывает ситуацию (обратный алгоритм от собранного кубика)
// и затем сам алгоритм, который её решает.

export const LESSONS = [
  {
    id: 'notation',
    view: 'whiteTop',
    moves: ['R', "R'", 'U', "U'", 'F', "F'", 'L', "L'", 'D', "D'", 'B', "B'", 'R2', 'U2'],
    title: { ru: 'Как читать ходы', tg: 'Чӣ тавр ҳаракатҳоро хондан', en: 'How to read moves' },
    text: {
      ru: [
        'Каждая буква — это грань: R — правая, L — левая, U — верхняя, D — нижняя, F — передняя, B — задняя.',
        'Буква без значка — поворот на четверть по часовой стрелке, если смотреть прямо на эту грань.',
        'Апостроф (R\') — против часовой. Двойка (R2) — пол-оборота.',
        'Во время сборки не переворачивай весь кубик: держи одну грань к себе и одну сверху.',
      ],
      tg: [
        'Ҳар ҳарф — як тараф: R — рост, L — чап, U — боло, D — поён, F — пеш, B — қафо.',
        'Ҳарф бе аломат — чоряк давр бо самти соат, агар рост ба ҳамон тараф нигоҳ кунӣ.',
        'Апостроф (R\') — муқобили соат. Рақами 2 (R2) — ним давр.',
        'Ҳангоми ҷамъкунӣ тамоми кубикро чаппа накун: як тарафро ба сӯи худ ва якеро дар боло нигоҳ дор.',
      ],
      en: [
        'Each letter is a face: R right, L left, U up, D down, F front, B back.',
        'A plain letter is a quarter turn clockwise, as seen looking straight at that face.',
        'An apostrophe (R\') means counter-clockwise. A 2 (R2) means a half turn.',
        'While solving, don’t flip the whole cube: keep one face toward you and one on top.',
      ],
    },
  },
  {
    id: 'cross',
    view: 'whiteTop',
    demos: [{ alg: 'F2', name: { ru: 'Ребро снизу → наверх', tg: 'Қабурға аз поён → ба боло', en: 'Edge from bottom → top' } },
            { alg: "F U' R U", name: { ru: 'Перевернуть ребро', tg: 'Қабурғаро чаппа кардан', en: 'Flip an edge' } }],
    title: { ru: 'Белый крест', tg: 'Салиби сафед', en: 'White cross' },
    text: {
      ru: [
        'Держи белый центр сверху. Нужно собрать крест из четырёх белых рёбер.',
        'Важно: второй цвет каждого ребра должен совпасть с центром сбоку (бело-зелёное — над зелёным центром).',
        'Если нужное ребро внизу под своим центром — сделай F2 (или R2, L2, B2 для других сторон).',
        'Если ребро стоит на месте, но белым смотрит вбок — алгоритм F U\' R U.',
        'Этот этап интуитивный: попробуй 2–3 раза, и руки запомнят.',
      ],
      tg: [
        'Маркази сафедро дар боло нигоҳ дор. Аз чор қабурғаи сафед салиб сохтан лозим.',
        'Муҳим: ранги дуюми ҳар қабурға бояд бо маркази паҳлӯ мувофиқ ояд (сафед-сабз — болои маркази сабз).',
        'Агар қабурға дар поён зери маркази худ бошад — F2 кун (ё R2, L2, B2 барои тарафҳои дигар).',
        'Агар қабурға дар ҷояш бошад, вале сафедаш ба паҳлӯ нигоҳ кунад — алгоритми F U\' R U.',
        'Ин марҳила интуитивӣ аст: 2–3 бор кӯшиш кун, дастҳо ёд мегиранд.',
      ],
      en: [
        'Keep the white center on top. Build a cross from the four white edges.',
        'Key point: each edge’s second color must match the side center (white-green above the green center).',
        'If the edge is on the bottom under its center, do F2 (or R2, L2, B2 on other sides).',
        'If the edge is in place but white faces sideways, use F U\' R U.',
        'This step is intuitive — try it 2–3 times and your hands will learn it.',
      ],
    },
  },
  {
    id: 'corners1',
    view: 'yellowTop',
    demos: [{ alg: "R U R' U' R U R' U' R U R' U'", name: { ru: 'R U R\' U\' × 3', tg: 'R U R\' U\' × 3', en: 'R U R\' U\' × 3' } }],
    title: { ru: 'Белые углы', tg: 'Кунҷҳои сафед', en: 'White corners' },
    text: {
      ru: [
        'Переверни кубик: белый крест теперь снизу, жёлтый центр сверху.',
        'Найди наверху угол с белым цветом. Поворачивая только верх (U), поставь его над местом, куда он должен встать — справа спереди.',
        'Повторяй R U R\' U\' — 1, 3 или 5 раз, пока угол не встанет белым вниз.',
        'Сделай так с четырьмя углами. Первый слой готов!',
      ],
      tg: [
        'Кубикро чаппа кун: салиби сафед акнун дар поён, маркази зард дар боло.',
        'Дар боло кунҷи сафедро ёб. Танҳо болоро (U) гардонда, онро болои ҷояш — рост-пеш гузор.',
        'R U R\' U\'-ро 1, 3 ё 5 бор такрор кун, то кунҷ бо сафед ба поён шинад.',
        'Бо чор кунҷ ҳамин тавр кун. Қабати якум тайёр!',
      ],
      en: [
        'Flip the cube: the white cross is now on the bottom, yellow center on top.',
        'Find a top corner with white on it. Turning only the top (U), put it above its slot — front right.',
        'Repeat R U R\' U\' 1, 3 or 5 times until the corner drops in with white facing down.',
        'Do this for all four corners. First layer done!',
      ],
    },
  },
  {
    id: 'middle',
    view: 'yellowTop',
    demos: [
      { alg: "U R U' R' U' F' U F", name: { ru: 'Ребро вправо', tg: 'Қабурға ба рост', en: 'Edge to the right' } },
      { alg: "U' L' U L U F U' F'", name: { ru: 'Ребро влево', tg: 'Қабурға ба чап', en: 'Edge to the left' } },
    ],
    title: { ru: 'Второй слой', tg: 'Қабати дуюм', en: 'Second layer' },
    text: {
      ru: [
        'Найди наверху ребро без жёлтого цвета.',
        'Поворачивая верх, совмести его передний цвет с центром спереди — получится перевёрнутая «Т».',
        'Если второй цвет ребра совпадает с правым центром — алгоритм «вправо». Если с левым — «влево».',
        'Если нужное ребро застряло в среднем слое не так — сделай любой из алгоритмов, чтобы вытащить его наверх.',
      ],
      tg: [
        'Дар боло қабурғаи бе ранги зардро ёб.',
        'Болоро гардонда, ранги пеши онро бо маркази пеш мувофиқ кун — «Т»-и чаппа ҳосил мешавад.',
        'Агар ранги дуюм бо маркази рост мувофиқ бошад — алгоритми «ба рост». Агар бо чап — «ба чап».',
        'Агар қабурға дар қабати миёна нодуруст монда бошад — бо ҳар яке аз алгоритмҳо онро ба боло бароред.',
      ],
      en: [
        'Find a top edge with no yellow on it.',
        'Turn the top to match its front color with the front center — it forms an upside-down “T”.',
        'If its other color matches the right center, use “right”. If the left center — use “left”.',
        'If an edge is stuck wrong in the middle layer, do either algorithm to pop it out to the top.',
      ],
    },
  },
  {
    id: 'yellowCross',
    view: 'yellowTop',
    demos: [{ alg: "F R U R' U' F'", name: { ru: 'F R U R\' U\' F\'', tg: 'F R U R\' U\' F\'', en: 'F R U R\' U\' F\'' } }],
    title: { ru: 'Жёлтый крест', tg: 'Салиби зард', en: 'Yellow cross' },
    text: {
      ru: [
        'Смотри на жёлтые рёбра сверху (углы пока не важны). Может быть точка, «уголок» или линия.',
        '«Уголок» держи слева сзади, линию — горизонтально. Сделай F R U R\' U\' F\'.',
        'Повторяй, пока не получится жёлтый крест: точка → уголок → линия → крест.',
      ],
      tg: [
        'Ба қабурғаҳои зард дар боло нигоҳ кун (кунҷҳо ҳоло муҳим нестанд). Нуқта, «кунҷак» ё хат шуда метавонад.',
        '«Кунҷак»-ро чап-қафо, хатро уфуқӣ нигоҳ дор. F R U R\' U\' F\'-ро иҷро кун.',
        'То салиби зард ҳосил шудан такрор кун: нуқта → кунҷак → хат → салиб.',
      ],
      en: [
        'Look at the yellow edges on top (ignore corners for now). You’ll see a dot, an “L” or a line.',
        'Hold the “L” at back-left, the line horizontal. Do F R U R\' U\' F\'.',
        'Repeat until you get the yellow cross: dot → L → line → cross.',
      ],
    },
  },
  {
    id: 'yellowEdges',
    view: 'yellowTop',
    demos: [{ alg: "R U R' U R U2 R' U", name: { ru: 'R U R\' U R U2 R\' U', tg: 'R U R\' U R U2 R\' U', en: 'R U R\' U R U2 R\' U' } }],
    title: { ru: 'Рёбра на места', tg: 'Қабурғаҳо ба ҷояшон', en: 'Place the edges' },
    text: {
      ru: [
        'Поворачивай верх, пока хотя бы два ребра не совпадут с центрами сбоку.',
        'Если совпавшие рёбра соседние — держи их сзади и справа. Алгоритм поменяет местами переднее и левое.',
        'Если совпавшие напротив друг друга — сделай алгоритм один раз, потом начни шаг заново.',
      ],
      tg: [
        'Болоро гардон, то ақаллан ду қабурға бо марказҳои паҳлӯ мувофиқ оянд.',
        'Агар қабурғаҳои мувофиқ ҳамсоя бошанд — онҳоро қафо ва рост нигоҳ дор. Алгоритм пеш ва чапро ҷой иваз мекунад.',
        'Агар рӯ ба рӯи ҳам бошанд — алгоритмро як бор кун ва марҳиларо аз нав сар кун.',
      ],
      en: [
        'Turn the top until at least two edges match their side centers.',
        'If the matching edges are adjacent, hold them at the back and right. The algorithm swaps front and left.',
        'If they’re opposite, do the algorithm once, then start this step again.',
      ],
    },
  },
  {
    id: 'yellowCornersPos',
    view: 'yellowTop',
    demos: [{ alg: "U R U' L' U R' U' L", name: { ru: 'U R U\' L\' U R\' U\' L', tg: 'U R U\' L\' U R\' U\' L', en: 'U R U\' L\' U R\' U\' L' } }],
    title: { ru: 'Жёлтые углы на места', tg: 'Кунҷҳои зард ба ҷояшон', en: 'Position yellow corners' },
    text: {
      ru: [
        'Угол стоит «на месте», если его три цвета совпадают с тремя соседними центрами (поворот пока не важен).',
        'Найди такой угол и держи его справа спереди сверху. Сделай алгоритм — остальные три угла поменяются по кругу.',
        'Повтори 1–2 раза. Если на месте нет ни одного угла — сделай алгоритм из любого положения.',
      ],
      tg: [
        'Кунҷ «дар ҷояш» аст, агар се ранги он бо се маркази ҳамсоя мувофиқ бошад (гардиш ҳоло муҳим нест).',
        'Чунин кунҷро ёфта, рост-пеш-боло нигоҳ дор. Алгоритмро кун — се кунҷи дигар давр мезананд.',
        '1–2 бор такрор кун. Агар ягон кунҷ дар ҷояш набошад — алгоритмро аз ҳар ҳолат кун.',
      ],
      en: [
        'A corner is “in place” if its three colors match the three neighboring centers (twist doesn’t matter yet).',
        'Find one and hold it at front-right-top. The algorithm cycles the other three corners.',
        'Repeat 1–2 times. If no corner is in place, do the algorithm from any position.',
      ],
    },
  },
  {
    id: 'yellowCornersOri',
    view: 'yellowTop',
    demos: [{ alg: "R' D' R D R' D' R D U R' D' R D R' D' R D R' D' R D R' D' R D U'", name: { ru: 'R\' D\' R D — повторять', tg: 'R\' D\' R D — такрор', en: 'R\' D\' R D — repeat' } }],
    title: { ru: 'Финал: повернуть углы', tg: 'Анҷом: кунҷҳоро гардондан', en: 'Finale: twist the corners' },
    text: {
      ru: [
        'Держи неправильный угол справа спереди сверху. Повторяй R\' D\' R D, пока он не станет жёлтым вверх (2 или 4 раза).',
        'Нижние слои временно «сломаются» — это нормально, не пугайся!',
        'Теперь поверни только верх (U), чтобы следующий неправильный угол встал справа спереди. Снова R\' D\' R D.',
        'Когда все углы готовы, поверни верх — кубик собран! 🎉',
      ],
      tg: [
        'Кунҷи нодурустро рост-пеш-боло нигоҳ дор. R\' D\' R D-ро такрор кун, то зардаш ба боло ояд (2 ё 4 бор).',
        'Қабатҳои поён муваққатан «вайрон» мешаванд — ин муқаррарист, натарс!',
        'Акнун танҳо болоро (U) гардон, то кунҷи нодурусти навбатӣ рост-пеш ояд. Боз R\' D\' R D.',
        'Вақте ҳамаи кунҷҳо тайёр шуданд, болоро гардон — кубик ҷамъ шуд! 🎉',
      ],
      en: [
        'Hold an unsolved corner at front-right-top. Repeat R\' D\' R D until yellow faces up (2 or 4 times).',
        'The bottom layers will look “broken” for a moment — that’s normal!',
        'Now turn only the top (U) to bring the next unsolved corner to front-right. R\' D\' R D again.',
        'When all corners are done, turn the top — solved! 🎉',
      ],
    },
  },
];
