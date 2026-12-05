/* 밥.zip 데모 앱
 * - 이미지 경로: asset-manifest.json 의 path / levels.json 의 exterior·interior 를 그대로 쓰고
 *   앞에 ASSET_BASE 만 한 번 붙인다. 단계별 파일명을 조합하지 않는다(1단계 실내 = rooms/room_empty.png).
 * - 지도: 마을 다섯 개를 바다 위 큰 섬(4800×2880)으로 한 장의 지도(world)에 펼친다.
 *   섬 = 생성한 바닥(assets_gen/island_*.png) + 가운데 언덕 마을(원본 지도에서 부지만 풀로 덮은 사본) + 나무.
 *   카메라(이동·확대)는 transform 으로만.
 * - 집: 부지 없이 섬의 땅(islands.js 의 land 비트맵) 아무 곳에나 앉는다. 섬마다 이웃 집 약 30채(데모).
 *   캐릭터 대신 내 집이 움직인다. 끌어서 옮긴다.
 * - 확대: 조금만 확대해도 외관(지붕)이 걷히고 실내와 가구가 보인다. 많이 줄였을 때만 외관.
 * - 공항: 섬 안에 하나. 출발하면 비행기가 내 집을 싣고 다른 섬 공항으로 날아간다.
 * - 집 화면: 외관과 실내를 같은 정사각형에 object-fit:contain 으로 겹쳐 두고 한 장씩만 보인다.
 */
const ASSET_BASE = "assets/";
const STORE_KEY = "babzip:v1";
const MAP_VERSION = 2;            // 지도 좌표계가 바뀌면 올린다 (저장된 집 위치를 버린다)
const CANVAS = 1024;

/* ---------- 지도 배치 (world 픽셀) ---------- */
const ISL = window.BAB_ISLANDS;   // scripts/build_islands.py 결과
const [ISL_W, ISL_H] = ISL.size;
const WORLD_W = 17000, WORLD_H = 7360;
// 큰 섬의 왼쪽 위 좌표. 위 3개 · 아래 2개로 엇갈려 놓는다
const ISLANDS = { dorm: [600, 500], "10min": [6100, 500], diet: [11600, 500], workout: [3350, 3880], home: [8850, 3880] };
const AIRPORT_AT = ISL.airport;   // 섬 기준 공항 중심 (섬 안 오른쪽)
const S_MAX = 3.2;
const REF_W = 400;                // 10단계 외관의 그림 폭(지도 픽셀). 다른 단계는 relative_world_width 비율
const NEIGHBOR_COUNT = 29;        // 섬마다 이웃 집 수 (내 집까지 약 30채)
const LEVEL_BAG = [1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 7, 7, 8, 9, 10];
const NAME_POOL = ["가온", "나윤", "다인", "라희", "마루", "바다", "사랑", "아라", "자윤", "차미", "하랑", "서우", "유나", "지호",
  "민서", "준우", "예준", "소율", "이안", "로아", "윤슬", "새봄", "한결", "이든", "도담", "하율", "온유", "누리", "별하", "다솜",
  "초롱", "은솔", "해온", "태린", "슬기", "라온", "보미", "산들", "미르", "찬솔"];
const BOARD_W = 480;              // 거대 게시판 그림 폭 (board.png 의 그림 영역 x 220~790, 바닥 y 940)

// 가구 표시 크기: 1단계(4×4) 방 기준, 정사각형 무대 폭 대비 '그림 영역' 폭
const FURNITURE_SIZE = {
  bed: .34, floor_cushion: .13, floor_lamp: .09, kitchen_counter: .28, microwave_stand: .2,
  mini_fridge: .15, plant: .12, rice_table: .17, round_rug: .34, string_lights: .3,
  wall_poster: .17, wall_shelf: .2,
};
const RUG = new Set(["round_rug"]);                                   // 항상 가구 아래
const WALL = new Set(["wall_shelf", "wall_poster", "string_lights"]); // 벽에 거는 것

// 데모용 이웃: 섬마다 앞 세 명은 게시판 글쓴이. 나머지는 NAME_POOL 에서 이름을 붙여 자동 배치
const NEIGHBORS = {
  dorm: [["지민", 2], ["하루", 4], ["서진", 7]],
  "10min": [["도윤", 3], ["수아", 1], ["태오", 5]],
  diet: [["채원", 6], ["민재", 2], ["예린", 8]],
  workout: [["건우", 4], ["다온", 9], ["시우", 3]],
  home: [["보람", 5], ["은호", 7], ["나래", 10]],
};
// 이웃 집 안에 미리 놓아 둔 가구 [id, 가로 오프셋, 세로 오프셋]
const DEMO_SETS = [
  [["round_rug", 0, 0], ["bed", -.12, -.04], ["plant", .15, -.05], ["rice_table", .03, .05], ["wall_poster", .1, 0]],
  [["kitchen_counter", -.1, -.06], ["mini_fridge", .13, -.06], ["floor_cushion", .02, .06], ["string_lights", .2, -.1]],
  [["round_rug", 0, 0], ["floor_lamp", -.16, -.03], ["floor_cushion", -.04, .05], ["microwave_stand", .14, -.05], ["wall_shelf", .15, .05]],
  [["bed", .1, -.05], ["rice_table", -.08, .06], ["plant", -.17, -.04], ["wall_shelf", 0, 0]],
];

// 데모용 게시판 글
const SAMPLE_POSTS = {
  dorm: [
    { author: "지민", menu: "전자레인지 계란찜", ing: ["계란 2개", "대파", "참기름"], emoji: "🥚" },
    { author: "서진", menu: "참치 김가루 컵밥", ing: ["즉석밥", "참치캔", "김가루"], emoji: "🍙" },
  ],
  "10min": [
    { author: "도윤", menu: "10분 두부 김치 덮밥", ing: ["두부", "김치", "즉석밥"], emoji: "🍚" },
    { author: "수아", menu: "냉동 만두 국", ing: ["냉동 만두", "계란", "대파"], emoji: "🥟" },
  ],
  diet: [
    { author: "채원", menu: "닭가슴살 고구마 한 접시", ing: ["닭가슴살", "고구마", "방울토마토"], emoji: "🍠" },
    { author: "예린", menu: "그릭요거트 볼", ing: ["그릭요거트", "바나나", "그래놀라"], emoji: "🥣" },
  ],
  workout: [
    { author: "건우", menu: "소고기 덮밥", ing: ["불고기용 소고기", "양파", "즉석밥"], emoji: "🥩" },
    { author: "다온", menu: "연어 포케", ing: ["연어", "아보카도", "현미밥"], emoji: "🐟" },
  ],
  home: [
    { author: "보람", menu: "된장찌개 한 상", ing: ["된장", "애호박", "두부"], emoji: "🍲" },
    { author: "나래", menu: "엄마표 김치볶음밥", ing: ["김치", "스팸", "계란"], emoji: "🍳" },
  ],
};

// 데모용 요리일기 재료: 마을 성격에 맞는 요리 [메뉴, 이모지, 재료, 한 줄 일기]
const DISHES = {
  dorm: [
    ["전자레인지 계란찜", "🥚", ["계란 2개", "대파", "참기름"], "랩 씌우고 2분 30초. 구멍 뚫는 거 잊지 말기"],
    ["참치 김가루 컵밥", "🍙", ["즉석밥", "참치캔", "김가루"], "마요 한 바퀴 두르면 끝"],
    ["컵라면 + 삼각김밥", "🍜", ["컵라면", "삼각김밥", "단무지"], "시험 기간 국룰 조합"],
    ["전자레인지 떡볶이", "🌶️", ["떡", "고추장", "어묵"], "물은 조금만 넣어야 안 넘쳐요"],
    ["스팸 마요 덮밥", "🍚", ["스팸", "즉석밥", "마요네즈"], "스팸은 전자레인지 1분이면 충분"],
    ["바나나 오트밀", "🥣", ["오트밀", "우유", "바나나"], "1교시 있는 날 5분 아침"],
    ["편의점 도시락 업그레이드", "🍱", ["편의점 도시락", "계란", "김치"], "계란 하나 얹으니 다른 음식이 됐다"],
    ["두유 시리얼", "🥛", ["시리얼", "두유"], "설거지 0개 달성"],
  ],
  "10min": [
    ["10분 두부 김치 덮밥", "🍚", ["두부", "김치", "즉석밥"], "김치 먼저 볶으면 감칠맛이 확 올라가요"],
    ["냉동 만두 국", "🥟", ["냉동 만두", "계란", "대파"], "계란 풀고 바로 불 끄기"],
    ["버터 간장 계란밥", "🍳", ["계란", "간장", "버터"], "버터 한 조각이 다 했다"],
    ["토마토 계란 볶음", "🍅", ["토마토", "계란", "설탕"], "토마토는 큼직하게 썰어야 맛있어요"],
    ["원팬 알리오 올리오", "🍝", ["파스타면", "마늘", "올리브유"], "면 삶은 물 한 국자가 비법"],
    ["어묵탕", "🍢", ["어묵", "무", "대파"], "추운 날엔 국물이 최고"],
    ["참치 비빔면", "🍜", ["비빔면", "참치캔", "오이"], "오이 채 썰기가 제일 오래 걸림"],
    ["베이컨 볶음밥", "🍳", ["베이컨", "계란", "즉석밥"], "베이컨 기름으로 밥을 볶아요"],
  ],
  diet: [
    ["닭가슴살 고구마 한 접시", "🍠", ["닭가슴살", "고구마", "방울토마토"], "에어프라이어 15분이면 끝"],
    ["그릭요거트 볼", "🥣", ["그릭요거트", "바나나", "그래놀라"], "꿀 대신 바나나로 단맛 내기"],
    ["두부 샐러드", "🥗", ["두부", "양상추", "오리엔탈 드레싱"], "두부 물기를 꼭 빼야 해요"],
    ["곤약밥 연어 덮밥", "🐟", ["곤약밥", "훈제연어", "양파"], "양파는 찬물에 담가 매운맛 빼기"],
    ["계란 오트밀 죽", "🥣", ["오트밀", "계란", "쪽파"], "생각보다 든든해서 놀람"],
    ["양배추 계란 부침", "🥬", ["양배추", "계란", "소금"], "양배추 반 통 해치우기 성공"],
    ["버섯 들깨탕", "🍄", ["버섯", "들깨가루", "두부"], "들깨가루는 마지막에 넣기"],
    ["단호박 찜", "🎃", ["단호박", "견과류"], "전자레인지 7분, 달달해요"],
  ],
  workout: [
    ["소고기 덮밥", "🥩", ["불고기용 소고기", "양파", "즉석밥"], "운동 끝나고 30분 안에 먹기"],
    ["연어 포케", "🐟", ["연어", "아보카도", "현미밥"], "아보카도 후숙이 딱 좋았다"],
    ["닭가슴살 볶음밥", "🍗", ["닭가슴살", "현미밥", "계란"], "닭가슴살은 잘게 찢어야 덜 퍽퍽"],
    ["계란 6개 스크램블", "🍳", ["계란", "우유", "버터"], "약불로 천천히 저어 주기"],
    ["프로틴 바나나 셰이크", "🥤", ["단백질 파우더", "바나나", "우유"], "하체 날엔 두 잔"],
    ["돼지 안심 구이", "🥩", ["돼지 안심", "브로콜리", "고구마"], "안심은 소금 후추만으로도 충분"],
    ["참치 현미 주먹밥", "🍙", ["참치캔", "현미밥", "김"], "헬스장 가방에 두 개 챙김"],
    ["소고기 미역국", "🍲", ["소고기", "미역", "국간장"], "한 솥 끓여서 사흘 먹어요"],
  ],
  home: [
    ["된장찌개 한 상", "🍲", ["된장", "애호박", "두부"], "멸치 육수 내니까 엄마 맛이 났다"],
    ["엄마표 김치볶음밥", "🍳", ["김치", "스팸", "계란"], "설탕 한 꼬집이 엄마 비법"],
    ["제육볶음", "🌶️", ["돼지 앞다리", "고추장", "양파"], "고기 재워 두고 하루 묵히기"],
    ["감자조림", "🥔", ["감자", "간장", "올리고당"], "일주일 반찬 완성"],
    ["계란말이", "🥚", ["계란", "당근", "쪽파"], "세 번째 만에 안 터지고 말았다"],
    ["순두부찌개", "🍲", ["순두부", "바지락", "고춧가루"], "고추기름부터 내는 게 포인트"],
    ["잡채", "🍝", ["당면", "시금치", "돼지고기"], "재료 따로 볶기… 손은 많이 가도 뿌듯"],
    ["콩나물국밥", "🍚", ["콩나물", "즉석밥", "새우젓"], "해장엔 이게 최고"],
  ],
};
const DIARY_MEMOS = ["오늘도 한 끼 해결!", "다음엔 양을 조금 줄이기", "생각보다 간단했다", "사진보다 맛이 나음", "남은 재료로 대충 만든 것치고 성공",
  "냉장고 털기 완료", "룸메가 한 입 뺏어 먹음", "배달 참고 만든 나 칭찬해"];
const MEALS = ["아침", "점심", "점심", "저녁", "저녁", "저녁", "야식"];
const TOWN_TAGS = {
  dorm: ["#전자레인지요리", "#기숙사생존", "#설거지최소"], "10min": ["#10분컷", "#원팬요리", "#초간단"],
  diet: ["#가볍게", "#채소듬뿍", "#저당"], workout: ["#고단백", "#닭가슴살", "#운동후한끼"], home: ["#집밥", "#엄마손맛", "#한상차림"],
};
const INTROS = {
  dorm: ["전자레인지 하나로 버티는 기숙사 2년 차예요. 설거지 적은 레시피 공유해요!", "룸메랑 같이 먹을 수 있는 야식 연구 중", "공용 주방 눈치 안 보고 방에서 해결하는 법 알려 드려요"],
  "10min": ["퇴근하고 10분 안에 차리는 게 목표예요", "팬 하나로 끝내는 요리만 올려요. 설거지는 싫어서요", "배달비 아끼려고 시작한 요리, 이제 꽤 늘었어요"],
  diet: ["가볍게 먹어도 배부른 조합을 찾는 중이에요", "채소를 맛있게 먹는 법을 연구해요. 같이 건강해져요!", "간식 대신 한 끼 제대로 먹기 도전 중"],
  workout: ["운동하고 먹는 한 끼가 제일 맛있어요. 단백질 레시피 환영!", "닭가슴살 질리지 않게 먹는 법 백 가지 모으는 중", "벌크업 중이라 양이 많아요 ㅎㅎ"],
  home: ["엄마 손맛을 흉내 내는 중이에요. 반찬 레시피 나눠요", "주말엔 국 한 솥 끓여서 일주일 버텨요", "자취해도 밥상은 제대로 차리고 싶어요"],
};
const DAY = 86400000;

let M, LEVELS, byId;           // manifest, levels, id → asset
const L = window.BAB_LAYOUT;   // scripts/build_layout.py 결과
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const state = loadState();
let house = null;              // 집 화면: { level, owner: "me" | { town, i, name } }
let selectedUid = null;
let flying = false;

/* ---------- 데이터 ---------- */
async function loadData() {
  try {
    const [m, l] = await Promise.all([
      fetch(ASSET_BASE + "asset-manifest.json").then((r) => r.ok ? r.json() : Promise.reject(r.status)),
      fetch(ASSET_BASE + "levels.json").then((r) => r.ok ? r.json() : Promise.reject(r.status)),
    ]);
    M = m; LEVELS = l;
  } catch (e) { // file:// 로 연 경우
    M = window.BAB_FALLBACK.manifest; LEVELS = window.BAB_FALLBACK.levels;
  }
  byId = Object.fromEntries(M.assets.map((a) => [a.id, a]));
}
const asset = (id) => ASSET_BASE + byId[id].path;     // 매니페스트 path 그대로
const levelPath = (p) => ASSET_BASE + p;               // levels.json 경로 그대로
const levelInfo = (n) => LEVELS.find((l) => l.level === n);
const townLabel = (t) => byId[M.towns[t].map].label;

function loadState() {
  // town = 내 집이 지금 있는 섬, pos[town] = 그 섬에서 집 바닥 접점(섬 픽셀 좌표)
  const d = { town: "dorm", level: 1, rooms: {}, posts: [], reacted: {}, onboarded: false, pos: {}, mapVersion: MAP_VERSION };
  try {
    const s = Object.assign(d, JSON.parse(localStorage.getItem(STORE_KEY) || "{}"));
    if (s.mapVersion !== MAP_VERSION) { s.pos = {}; s.mapVersion = MAP_VERSION; }
    return s;
  } catch { return d; }
}
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch {} }

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 2200);
}

/* ---------- 섬 기하: 땅 판정 · 집 크기 · 겹침 ---------- */
const LAND = {};   // town → { cell, cols, rows, rowBytes, bytes }
const NB = {};     // town → 이웃 집 목록
let DRAWN10;       // 10단계 외관의 실제 그림 폭(캔버스 px)
function prepGeometry() {
  DRAWN10 = L.exteriors[10].bbox[2] - L.exteriors[10].bbox[0];
  for (const [t, isl] of Object.entries(ISL.towns)) {
    const m = isl.land, bin = atob(m.bits), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    LAND[t] = { ...m, rowBytes: Math.ceil(m.cols / 8), bytes };
  }
}
function isLand(t, x, y) {
  const m = LAND[t], c = Math.floor(x / m.cell), r = Math.floor(y / m.cell);
  if (c < 0 || r < 0 || c >= m.cols || r >= m.rows) return false;
  return (m.bytes[r * m.rowBytes + (c >> 3)] & (0x80 >> (c & 7))) !== 0;
}
const houseW = (level) => levelInfo(level).relative_world_width * REF_W * (CANVAS / DRAWN10);
// 집 상자(정사각형 캔버스) 위치. x, y = 섬 좌표의 바닥 접점
function boxAt(level, t, x, y) {
  const w = houseW(level), ext = L.exteriors[level].bbox, [ix, iy] = ISLANDS[t];
  return { left: ix + x - w / 2, top: iy + y - (ext[3] / CANVAS) * w, w, wx: ix + x, wy: iy + y };
}
// 바닥 발자국: 아이소메트릭 마름모를 타원으로 근사 (세로 = 가로의 절반)
function footprint(level, t, x, y) {
  const ext = L.exteriors[level].bbox, w = houseW(level);
  const rx = ((ext[2] - ext[0]) / CANVAS) * w / 2 * 0.8, ry = rx / 2;
  return { cx: x, cy: y - ry, rx, ry };
}
const overlaps = (a, b, gap = 1) => Math.hypot(a.cx - b.cx, (a.cy - b.cy) * 2) < (a.rx + b.rx) * 0.85 * gap;

// 공항과 거대 게시판은 큰 집이 걸치지 않게 발자국으로도 피한다
const obstacles = (t) => [
  { cx: AIRPORT_AT[0], cy: AIRPORT_AT[1], rx: 240, ry: 120 },
  { cx: ISL.towns[t].board[0], cy: ISL.towns[t].board[1] - 40, rx: 250, ry: 125 },
];
function onLand(t, f) {
  const probes = [[f.cx, f.cy], [f.cx - f.rx * .8, f.cy], [f.cx + f.rx * .8, f.cy], [f.cx, f.cy - f.ry * .8], [f.cx, f.cy + f.ry * .8]];
  return probes.every(([px, py]) => isLand(t, px, py)) && !obstacles(t).some((o) => overlaps(f, o));
}
// 데모 이웃: 섬마다 같은 씨앗으로 늘 같은 자리에 지어 둔다. 처음 온 집이 앉을 자리(spawn)는 비워 둔다
function seeded(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function buildNeighbors() {
  Object.keys(M.towns).forEach((t, ti) => {
    const rnd = seeded(77 + ti * 101), list = [], fixed = NEIGHBORS[t];
    const keep = footprint(10, t, ...ISL.spawn);
    for (let tries = 0; list.length < NEIGHBOR_COUNT && tries < 8000; tries++) {
      const i = list.length;
      const level = i < fixed.length ? fixed[i][1] : LEVEL_BAG[Math.floor(rnd() * LEVEL_BAG.length)];
      const x = 150 + rnd() * (ISL_W - 300), y = 150 + rnd() * (ISL_H - 300), f = footprint(level, t, x, y);
      if (!onLand(t, f) || overlaps(f, keep, 1.2)) continue;
      if (list.some((n) => overlaps(f, footprint(n.level, t, n.x, n.y), 1.25))) continue; // 집 사이에 골목을 남긴다
      const name = i < fixed.length ? fixed[i][0] : NAME_POOL[(ti * 29 + i * 7) % NAME_POOL.length];
      list.push({ name, level, i, town: t, x: Math.round(x), y: Math.round(y) });
    }
    NB[t] = list;
  });
}
const neighborsOf = (t) => NB[t];
const defaultPos = () => ISL.spawn;
const myPos = () => state.pos[state.town] || defaultPos();

function validSpot(t, level, x, y) {
  const f = footprint(level, t, x, y);
  return onLand(t, f) && !neighborsOf(t).some((n) => overlaps(f, footprint(n.level, t, n.x, n.y)));
}
function findSpot(t, level) {
  const def = defaultPos(), cands = [];
  if (state.pos[t]) cands.push(state.pos[t]);
  cands.push(def);
  for (let r = 40; r <= 1600; r += 40)
    for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; cands.push([def[0] + Math.cos(a) * r, def[1] + Math.sin(a) * r * .5]); }
  return cands.find(([x, y]) => validSpot(t, level, x, y)) || def;
}

/* ---------- 카메라 ---------- */
const cam = { s: .5, x: 0, y: 0 };
let vp, world, interiorsOn = false;
const vpRect = () => vp.getBoundingClientRect();
const sMin = () => { const r = vpRect(); return Math.min(r.width / WORLD_W, r.height / WORLD_H); };
const islandFit = () => { const r = vpRect(); return Math.min(r.width / (ISL_W + 100), r.height / (ISL_H + 100)); };
// 지붕이 열리는 배율: 섬 전체가 보이는 배율보다 조금만 크면 실내가 보인다
function cutRange() { const c0 = clamp(islandFit() * 1.2, 0.11, 0.34); return [c0, c0 * 1.35]; }

function applyCam() {
  const r = vpRect();
  cam.s = clamp(cam.s, sMin(), S_MAX);
  // 화면 한가운데가 지도 밖으로 나가지 않을 만큼만 움직인다 (어느 지점이든 가운데에 둘 수 있다)
  for (const [k, v, size] of [["x", r.width, WORLD_W], ["y", r.height, WORLD_H]]) {
    cam[k] = clamp(cam[k], v / 2 - size * cam.s, v / 2);
  }
  world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.s})`;
  const [c0, c1] = cutRange(), cut = clamp((cam.s - c0) / (c1 - c0), 0, 1);
  world.style.setProperty("--s", cam.s);
  world.style.setProperty("--inv", 1 / cam.s);
  world.style.setProperty("--cut", cut.toFixed(3));
  // 이웃 이름표는 실내가 보인 뒤 더 확대했을 때만 (작을 때 이름표가 섬을 덮지 않게)
  world.style.setProperty("--tag", clamp((cam.s - c1 * 1.8) / c1, 0, 1).toFixed(3));
  world.classList.toggle("px", cam.s > 1.05);
  if (cut > 0 && !interiorsOn) { // 실내 그림과 가구는 처음 확대할 때 만든다
    interiorsOn = true;
    renderHouses();
  }
}
function screenToWorld(cx, cy) { const r = vpRect(); return [(cx - r.left - cam.x) / cam.s, (cy - r.top - cam.y) / cam.s]; }
function zoomAt(cx, cy, s) {
  const [wx, wy] = screenToWorld(cx, cy), r = vpRect();
  cam.s = clamp(s, sMin(), S_MAX);
  cam.x = cx - r.left - wx * cam.s; cam.y = cy - r.top - wy * cam.s;
  applyCam();
}
function centerOn(wx, wy, s = cam.s) {
  const r = vpRect();
  cam.s = clamp(s, sMin(), S_MAX);
  cam.x = r.width / 2 - wx * cam.s; cam.y = r.height / 2 - wy * cam.s;
  applyCam();
}
const camCenter = () => { const r = vpRect(); return [(r.width / 2 - cam.x) / cam.s, (r.height / 2 - cam.y) / cam.s]; };
const ease = (t) => (t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
let camAnim = 0;
function flyCam(wx, wy, s, ms = 650) {
  const id = ++camAnim, [x0, y0] = camCenter(), s0 = cam.s, s1 = clamp(s, sMin(), S_MAX);
  if (REDUCED) ms = 1;
  return animate(ms, (t) => {
    if (id !== camAnim) return false;
    const e = ease(t);
    centerOn(x0 + (wx - x0) * e, y0 + (wy - y0) * e, s0 * Math.pow(s1 / s0, e));
  });
}
function animate(ms, step) {
  return new Promise((done) => {
    const t0 = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      if (step(t) === false || t >= 1) return done();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/* ---------- 지도 그리기 ---------- */
function worldImg(cls, src, left, top, w, h, z) {
  const im = document.createElement("img");
  im.className = cls; im.alt = ""; im.src = src; im.draggable = false; im.decoding = "async";
  Object.assign(im.style, { left: left + "px", top: top + "px", width: w + "px" });
  if (h) im.style.height = h + "px";
  if (z != null) im.style.zIndex = String(z);
  return im;
}
function renderWorld() {
  world.style.width = WORLD_W + "px"; world.style.height = WORLD_H + "px";
  world.innerHTML = "";
  const bb = [220, 125, 790, 940], bScale = BOARD_W / (bb[2] - bb[0]), bCanvas = CANVAS * bScale;
  for (const t of Object.keys(M.towns)) {
    const [ix, iy] = ISLANDS[t], isl = ISL.towns[t];
    world.append(worldImg("terrain", isl.terrain, ix, iy, ISL_W, ISL_H));
    const center = worldImg("center", isl.center, ix + ISL.plateau[0], iy + ISL.plateau[1], 1536, 1024);
    center.alt = `${townLabel(t)} 언덕 마을`;
    world.append(center);
    for (const [x, y, k] of isl.trees) {
      const tr = ISL.tree[k];
      world.append(worldImg("tree", tr.src, ix + x - tr.w / 2, iy + y - tr.baseY, tr.w, tr.h, 1000 + iy + y));
    }

    const name = document.createElement("div");
    name.className = "wlabel island-name"; name.dataset.town = t;
    Object.assign(name.style, { left: ix + ISL_W / 2 + "px", top: iy + 150 + "px" });
    world.append(name);

    // 거대 게시판: 아래 광장 한가운데
    const [gx, gy] = isl.board, board = document.createElement("button");
    board.type = "button"; board.className = "giant-board";
    board.setAttribute("aria-label", `${townLabel(t)} 게시판 열기`);
    Object.assign(board.style, { left: ix + gx - bCanvas / 2 + "px", top: iy + gy - (bb[3] / CANVAS) * bCanvas + "px", width: bCanvas + "px", zIndex: String(1000 + iy + gy) });
    board.innerHTML = `<img alt="" src="${asset("board")}" draggable="false">` +
      `<span class="hit" style="left:${bb[0] / 10.24}%;top:${bb[1] / 10.24}%;width:${(bb[2] - bb[0]) / 10.24}%;height:${(bb[3] - bb[1]) / 10.24}%"></span>` +
      `<span class="wlabel" style="top:${bb[1] / 10.24}%">📌 ${townLabel(t)} 게시판</span>`;
    board.onclick = () => openBoard(t);
    world.append(board);

    const ap = document.createElement("button");
    ap.type = "button"; ap.className = "airport"; ap.dataset.town = t;
    ap.setAttribute("aria-label", `${townLabel(t)} 공항: 다른 마을로 이사`);
    const [ax, ay] = apCenter(t);
    Object.assign(ap.style, { left: ax - AP.ox + "px", top: ay - AP.oy + "px", zIndex: String(1000 + Math.round(ay - 60)) });
    ap.innerHTML = airportSVG() + `<span class="wlabel">✈ 공항</span>`;
    ap.onclick = () => openAirport(t);
    world.append(ap);
  }
  const houses = document.createElement("div"); houses.id = "houses"; world.append(houses);
  const ring = document.createElement("div"); ring.className = "drop-ring"; ring.hidden = true; ring.id = "drop-ring"; world.append(ring);
  const fl = document.createElement("div"); fl.id = "flight"; world.append(fl);
}

function renderIslandNames() {
  world.querySelectorAll(".island-name").forEach((el) => {
    const t = el.dataset.town, mine = t === state.town;
    el.classList.toggle("mine", mine);
    el.innerHTML = `<img alt="" src="${asset(M.towns[t].icon)}">${townLabel(t)}${mine ? '<span class="me">내 집</span>' : ""}`;
  });
}

function houseEl(h) {
  const { level, town, x, y, owner } = h, mine = owner === "me";
  const b = boxAt(level, town, x, y), lv = levelInfo(level), ext = L.exteriors[level].bbox;
  const el = document.createElement("div");
  el.className = "house-btn" + (mine ? " mine" : "");
  Object.assign(el.style, { left: b.left + "px", top: b.top + "px", width: b.w + "px", zIndex: String(1000 + Math.round(b.wy)) });
  el.innerHTML = `<div class="hb"><img class="ext" alt="" src="${levelPath(lv.exterior)}" draggable="false" decoding="async">` +
    (interiorsOn ? `<img class="int" alt="" src="${levelPath(lv.interior)}" draggable="false" decoding="async"><div class="hb-furn"></div>` : "") + `</div>`;
  const furn = el.querySelector(".hb-furn");
  if (furn) for (const it of itemsFor(owner, level)) furn.append(itemEl(it, level, false));

  const who = mine ? "내 집" : `${owner.name}네 집`;
  const hit = document.createElement("button");
  hit.type = "button"; hit.className = "hit";
  hit.setAttribute("aria-label", `${who} · ${lv.level}단계 ${lv.name} ${mine ? "들어가기. 끌거나 방향키로 옮기기" : "구경하기"}`);
  Object.assign(hit.style, {
    left: (ext[0] / CANVAS) * 100 + "%", top: (ext[1] / CANVAS) * 100 + "%",
    width: ((ext[2] - ext[0]) / CANVAS) * 100 + "%", height: ((ext[3] - ext[1]) / CANVAS) * 100 + "%",
  });
  hit.onclick = () => openHouse(level, owner);
  if (mine) hit.onkeydown = (e) => nudgeHouse(e);
  el.append(hit);

  const label = document.createElement("span");
  label.className = "wlabel " + (mine ? "flag" : "tag");
  label.style.left = "50%"; label.style.top = (ext[1] / CANVAS) * 100 + "%";
  label.textContent = mine ? "내 집" : `${owner.name}네 · ${lv.level}단계`;
  el.append(label);
  return el;
}
function renderHouses() {
  const wrap = $("#houses"); wrap.innerHTML = "";
  for (const t of Object.keys(M.towns))
    for (const n of neighborsOf(t)) wrap.append(houseEl({ ...n, owner: { town: t, i: n.i, name: n.name } }));
  const [x, y] = myPos();
  wrap.append(houseEl({ level: state.level, town: state.town, x, y, owner: "me" }));
}
const myHouseEl = () => $("#houses .house-btn.mine");

function renderStatus() {
  $("#level-select").value = state.level;
  renderTowns(); renderIslandNames(); renderBottomBar();
}

/* ---------- 상단: 섬 구경 가기 ---------- */
function renderTowns() {
  const nav = $("#towns"); nav.innerHTML = "";
  for (const [key, t] of Object.entries(M.towns)) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "town-btn";
    b.setAttribute("aria-current", String(key === state.town));
    b.title = key === state.town ? "내 집이 있는 마을" : `${townLabel(key)} 구경 가기`;
    b.innerHTML = `<img alt="" src="${asset(t.icon)}"><span>${townLabel(key)}</span>` + (key === state.town ? '<i class="home-dot" aria-label="내 집">⌂</i>' : "");
    b.onclick = () => { closeHouse(); const [ix, iy] = ISLANDS[key]; flyCam(ix + ISL_W / 2, iy + ISL_H / 2, islandFit()); };
    nav.append(b);
  }
}

function renderLevelSelect() {
  const s = $("#level-select"); s.innerHTML = "";
  for (const l of LEVELS) s.add(new Option(`${l.level}단계 · ${l.name}`, l.level));
  s.value = state.level;
  s.onchange = () => {
    state.level = Number(s.value); save(); renderHouses(); renderStatus();
    if (house?.owner === "me") openHouse(state.level, "me");
    const [x, y] = myPos();
    if (!validSpot(state.town, state.level, x, y)) toast("집이 커져서 자리가 좁아요. 마을에서 끌어서 넓은 곳으로 옮겨 주세요");
  };
}

/* ---------- 지도 조작: 이동 · 확대 · 내 집 끌기 ---------- */
const pointers = new Map();
let gesture = null, suppressClick = false;

function wireCamera() {
  vp.addEventListener("pointerdown", (e) => {
    if (flying || (e.pointerType === "mouse" && e.button !== 0)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      if (gesture?.type === "house") cancelHouseDrag();
      const [a, b] = [...pointers.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      gesture = { type: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y), s0: cam.s, w: screenToWorld(mx, my), moved: true };
      return;
    }
    if (pointers.size > 2) return;
    const mine = e.target.closest(".house-btn.mine .hit");
    gesture = { type: mine ? "house" : "pan", id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: cam.x, y0: cam.y, moved: false };
  });
  vp.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.type === "pinch") {
      if (pointers.size < 2) return;
      const [a, b] = [...pointers.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, r = vpRect();
      cam.s = clamp(gesture.s0 * Math.hypot(a.x - b.x, a.y - b.y) / gesture.d0, sMin(), S_MAX);
      cam.x = mx - r.left - gesture.w[0] * cam.s; cam.y = my - r.top - gesture.w[1] * cam.s;
      applyCam(); return;
    }
    if (e.pointerId !== gesture.id) return;
    const dx = e.clientX - gesture.sx, dy = e.clientY - gesture.sy;
    if (!gesture.moved && Math.hypot(dx, dy) > 6) {
      gesture.moved = true;
      try { vp.setPointerCapture(e.pointerId); } catch {}
      if (gesture.type === "house") beginHouseDrag(e); else vp.classList.add("panning");
    }
    if (!gesture.moved) return;
    if (gesture.type === "pan") { cam.x = gesture.x0 + dx; cam.y = gesture.y0 + dy; applyCam(); }
    else moveHouseDrag(e.clientX, e.clientY);
  });
  const end = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (!gesture) return;
    if (gesture.moved) { suppressClick = true; setTimeout(() => (suppressClick = false), 60); }
    if (gesture.type === "house" && gesture.moved) endHouseDrag(e.type === "pointercancel");
    if (gesture.type === "pinch" && pointers.size === 1) { // 손가락 하나가 남으면 이어서 이동
      const [id, p] = [...pointers.entries()][0];
      gesture = { type: "pan", id, sx: p.x, sy: p.y, x0: cam.x, y0: cam.y, moved: true };
      return;
    }
    if (pointers.size === 0) { gesture = null; vp.classList.remove("panning"); }
  };
  vp.addEventListener("pointerup", end);
  vp.addEventListener("pointercancel", end);
  vp.addEventListener("click", (e) => { if (suppressClick || flying) { e.stopPropagation(); e.preventDefault(); } }, true);
  vp.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (flying) return;
    const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018));
    zoomAt(e.clientX, e.clientY, cam.s * k);
  }, { passive: false });
  window.addEventListener("resize", () => applyCam());

  const zoomBtn = (k) => { const r = vpRect(); flyCam(...camCenter(), cam.s * k, 280); };
  $("#zoom-in").onclick = () => zoomBtn(1.6);
  $("#zoom-out").onclick = () => zoomBtn(1 / 1.6);
  $("#go-home").onclick = () => { const b = myBox(); flyCam(b.wx, b.wy - b.w * .3, Math.max(cutRange()[1] * 2.2, 0.7)); };
  $("#go-all").onclick = () => flyCam(WORLD_W / 2, WORLD_H / 2, sMin());
}
const myBox = () => { const [x, y] = myPos(); return boxAt(state.level, state.town, x, y); };

// 내 집 끌기: 집 바닥 접점을 손가락(마우스) 위치에 붙여 옮기고, 땅·이웃·게시판을 피해야 내려앉는다
let drag = null;
function beginHouseDrag(e) {
  const el = myHouseEl(), [x, y] = myPos(), [wx, wy] = screenToWorld(e.clientX, e.clientY), [ix, iy] = ISLANDS[state.town];
  drag = { el, from: [x, y], cur: [x, y], off: [ix + x - wx, iy + y - wy], last: [e.clientX, e.clientY], ok: true };
  el.classList.add("lifted"); $("#map-hint").classList.add("fade");
  $("#drop-ring").hidden = false;
  moveHouseDrag(e.clientX, e.clientY);
  const edge = () => { // 화면 가장자리로 끌면 지도가 따라 움직인다
    if (!drag) return;
    const r = vpRect(), [cx, cy] = drag.last, m = 48, sp = 14;
    const vx = cx < r.left + m ? sp : cx > r.right - m ? -sp : 0, vy = cy < r.top + m ? sp : cy > r.bottom - m ? -sp : 0;
    if (vx || vy) { cam.x += vx; cam.y += vy; applyCam(); moveHouseDrag(cx, cy); }
    requestAnimationFrame(edge);
  };
  requestAnimationFrame(edge);
}
function placeMyHouseEl(x, y) {
  const b = boxAt(state.level, state.town, x, y), el = drag?.el || myHouseEl();
  Object.assign(el.style, { left: b.left + "px", top: b.top + "px", zIndex: String(1000 + Math.round(b.wy)) });
}
function moveHouseDrag(cx, cy) {
  if (!drag) return;
  drag.last = [cx, cy];
  const [wx, wy] = screenToWorld(cx, cy), [ix, iy] = ISLANDS[state.town];
  const x = wx + drag.off[0] - ix, y = wy + drag.off[1] - iy;
  drag.cur = [x, y]; drag.ok = validSpot(state.town, state.level, x, y);
  placeMyHouseEl(x, y);
  drag.el.classList.toggle("bad", !drag.ok);
  const f = footprint(state.level, state.town, x, y), ring = $("#drop-ring");
  ring.classList.toggle("bad", !drag.ok);
  Object.assign(ring.style, { left: ix + f.cx - f.rx + "px", top: iy + f.cy - f.ry + "px", width: f.rx * 2 + "px", height: f.ry * 2 + "px" });
}
function endHouseDrag(cancel) {
  if (!drag) return;
  const d = drag; drag = null;
  $("#drop-ring").hidden = true;
  d.el.classList.remove("lifted", "bad");
  if (!cancel && d.ok) {
    state.pos[state.town] = d.cur.map((v) => Math.round(v)); save();
    hop(d.el);
  } else {
    placeMyHouseEl(...d.from);
    if (!cancel) toast("길·나무·게시판·공항이나 다른 집 위에는 앉을 수 없어요");
  }
}
function cancelHouseDrag() { endHouseDrag(true); }
function hop(el) { el.classList.remove("hop"); void el.offsetWidth; el.classList.add("hop"); }
function nudgeHouse(e) {
  const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!k || flying) return;
  e.preventDefault();
  const [x, y] = myPos(), nx = x + k[0] * 24, ny = y + k[1] * 16;
  if (!validSpot(state.town, state.level, nx, ny)) return toast("그쪽으로는 더 갈 수 없어요");
  state.pos[state.town] = [nx, ny]; save(); placeMyHouseEl(nx, ny);
}

/* ---------- 공항 ---------- */
// 공항 그림: 아이소메트릭 좌표 (a = 오른쪽 위, b = 오른쪽 아래) → 상자 안 픽셀
const AP = { w: 420, h: 270, ox: 210, oy: 120 };
const isoP = (a, b, z = 0) => [AP.ox + a + b, AP.oy - 0.5 * a + 0.5 * b - z];
const apCenter = (t) => [ISLANDS[t][0] + AIRPORT_AT[0], ISLANDS[t][1] + AIRPORT_AT[1]];
const apPoint = (t, a, b) => { const [cx, cy] = apCenter(t); return [cx + a + b, cy - 0.5 * a + 0.5 * b]; };
const RUNWAY_ANGLE = Math.atan2(-0.5, 1);
const PARK_A = 12;                // 비행기가 서 있는 활주로 위치
const INK = "#5A3A22";

function poly(ps, fill, extra = "") {
  return `<polygon points="${ps.map((p) => p.map((v) => +v.toFixed(1)).join(",")).join(" ")}" fill="${fill}" stroke="${INK}" stroke-width="2" stroke-linejoin="round" ${extra}/>`;
}
// 바닥 (a0..a1, b0..b1), 높이 z0 에서 h 만큼 올린 상자. 보이는 면: a=a0(왼쪽 앞), b=b1(오른쪽 앞), 윗면
function isoBox(a0, a1, b0, b1, z0, h, top, left, right) {
  const P = (a, b, z) => isoP(a, b, z);
  return poly([P(a0, b0, z0), P(a0, b1, z0), P(a0, b1, z0 + h), P(a0, b0, z0 + h)], left) +
    poly([P(a0, b1, z0), P(a1, b1, z0), P(a1, b1, z0 + h), P(a0, b1, z0 + h)], right) +
    poly([P(a0, b0, z0 + h), P(a1, b0, z0 + h), P(a1, b1, z0 + h), P(a0, b1, z0 + h)], top);
}
function planeShape() { // 위에서 본 비행기, 기수 +x
  const w = `stroke="${INK}" stroke-width="2" stroke-linejoin="round"`;
  return `<path d="M-4 -5 L8 -5 L-8 -36 L-17 -36 Z" fill="#F4EEE3" ${w}/>` +
    `<path d="M-4 5 L8 5 L-8 36 L-17 36 Z" fill="#F4EEE3" ${w}/>` +
    `<path d="M-30 -3 L-24 -3 L-33 -15 L-39 -15 Z" fill="#FF6B3D" ${w}/>` +
    `<path d="M-30 3 L-24 3 L-33 15 L-39 15 Z" fill="#FF6B3D" ${w}/>` +
    `<path d="M-41 -5 Q-44 0 -41 5 L30 6 Q45 0 30 -6 Z" fill="#FFFDF8" ${w}/>` +
    `<rect x="-36" y="-1.5" width="62" height="3" fill="#FF6B3D"/>` +
    `<path d="M31 -4 Q39 0 31 4 Z" fill="#7FC6E8"/>`;
}
function airportSVG() {
  const T = 12, A0 = -110, A1 = 110, B0 = -70, B1 = 70;
  const down = (p) => [p[0], p[1] + T];
  const pA = isoP(A0, B0), pB = isoP(A1, B0), pC = isoP(A1, B1), pD = isoP(A0, B1);
  let s = `<svg viewBox="0 0 ${AP.w} ${AP.h}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">`;
  const c = isoP(0, 0);
  s += `<ellipse cx="${c[0]}" cy="${c[1] + T}" rx="200" ry="98" fill="#2A211B" opacity=".12"/>`;
  s += `<g class="solid">`;
  s += poly([pA, pD, down(pD), down(pA)], "#B07A4C") + poly([pD, pC, down(pC), down(pD)], "#8C5B36");
  s += poly([pA, pB, pC, pD], "#7CC15A");
  s += poly([isoP(-104, -64), isoP(104, -64), isoP(104, 64), isoP(-104, 64)], "#D8D1C2", 'stroke-width="1"');
  // 활주로
  s += poly([isoP(-100, -26), isoP(100, -26), isoP(100, 10), isoP(-100, 10)], "#545A63", 'stroke-width="1"');
  const line = (p, q, w, col = "#fff") => `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${col}" stroke-width="${w}"/>`;
  s += line(isoP(-97, -23), isoP(97, -23), 1.5) + line(isoP(-97, 7), isoP(97, 7), 1.5);
  for (let a = -82; a < 82; a += 20) s += line(isoP(a, -8), isoP(a + 10, -8), 2.5);
  for (const a of [-95, 89]) for (let b = -20; b <= 4; b += 6) s += line(isoP(a, b), isoP(a + 6, b), 2);
  // 계류장 노란 유도선
  s += line(isoP(-40, 10), isoP(-40, 22), 2, "#FFC93C") + line(isoP(-40, 22), isoP(30, 22), 2, "#FFC93C");
  // 터미널
  s += isoBox(-98, -36, 26, 62, 0, 30, "#E8673C", "#F4E7CF", "#E2CFAE");
  s += poly([isoP(-92, 62, 10), isoP(-42, 62, 10), isoP(-42, 62, 22), isoP(-92, 62, 22)], "#8FD3F0", 'stroke-width="1.5"');
  s += poly([isoP(-98, 38, 0), isoP(-98, 48, 0), isoP(-98, 48, 18), isoP(-98, 38, 18)], "#8FD3F0", 'stroke-width="1.5"');
  // 관제탑
  s += isoBox(62, 78, 34, 50, 0, 62, "#F7F2E8", "#EFE6D6", "#D9CCB6");
  s += isoBox(58, 82, 30, 54, 62, 15, "#E8673C", "#8FD3F0", "#6BB8DC");
  s += isoBox(56, 84, 28, 56, 77, 4, "#E8673C", "#C9552F", "#B24A28");
  // 바람자루
  const wp = isoP(96, -58);
  s += line(wp, [wp[0], wp[1] - 30], 2.5, INK);
  s += `<path d="M${wp[0]} ${wp[1] - 30} l18 4 l-2 8 l-16 -2 Z" fill="#FF6B3D" stroke="${INK}" stroke-width="1.5"/>`;
  s += `</g>`;
  // 서 있는 비행기 (아이소메트릭으로 눕힌다)
  const pp = isoP(PARK_A, -8);
  s += `<g class="parked" transform="matrix(1,-.5,1,.5,${pp[0]},${pp[1]})">${planeShape()}</g>`;
  return s + `</svg>`;
}

function openAirport(viewTown) {
  if (flying) return;
  const here = state.town;
  $("#air-title").textContent = `${townLabel(viewTown)} 공항`;
  $("#air-sub").textContent = viewTown === here
    ? "집을 통째로 비행기에 싣고 다른 마을로 이사해요."
    : `내 집은 ${townLabel(here)}에 있어요. 출발은 그 마을 공항에서 해요.`;
  const list = $("#flights"); list.innerHTML = "";
  Object.keys(M.towns).forEach((t, i) => {
    const row = document.createElement("div");
    row.className = "fids-row"; row.setAttribute("role", "row");
    const isHere = t === here;
    row.innerHTML = `<span class="code" role="cell">BZ ${101 + i * 7}</span>` +
      `<span class="dest" role="cell"><img alt="" src="${asset(M.towns[t].icon)}">${townLabel(t)}</span>` +
      `<span class="st${isHere ? " here" : ""}" role="cell">${isHere ? "현재 위치" : "탑승 가능"}</span>`;
    const go = document.createElement("button");
    go.type = "button"; go.textContent = isHere ? "—" : "출발";
    go.disabled = isHere;
    go.setAttribute("aria-label", `${townLabel(t)}(으)로 출발`);
    go.onclick = () => { $("#air-dlg").close(); fly(t); };
    row.append(go);
    list.append(row);
  });
  $("#air-dlg").showModal();
}

// 비행: 집이 공항으로 뛰어가 비행기에 실리고 → 이륙 → 바다 건너 → 착륙 → 새 섬 땅에 내려앉는다
async function fly(dest) {
  const from = state.town;
  if (dest === from || flying) return;
  flying = true; closeHouse();
  const lvl = state.level, lv = levelInfo(lvl), ext = L.exteriors[lvl].bbox;
  const b0 = myBox(), spot = findSpot(dest, lvl), b1 = boxAt(lvl, dest, spot[0], spot[1]);
  const fl = $("#flight"); fl.innerHTML = "";
  const svg = (cls) => `<svg class="fl ${cls}" width="100" height="80" viewBox="-50 -40 100 80" xmlns="http://www.w3.org/2000/svg">${planeShape()}</svg>`;
  fl.innerHTML = svg("fl-shadow") + svg("fl-plane") + `<div class="fl-house"><img alt="" src="${levelPath(lv.exterior)}"></div>`;
  const shadow = fl.querySelector(".fl-shadow"), plane = fl.querySelector(".fl-plane"), mini = fl.querySelector(".fl-house");
  shadow.querySelectorAll("path,rect").forEach((n) => { n.setAttribute("fill", "#1B2638"); n.setAttribute("stroke", "none"); });
  plane.style.visibility = shadow.style.visibility = "hidden";
  const apFrom = world.querySelector(`.airport[data-town="${from}"]`), apTo = world.querySelector(`.airport[data-town="${dest}"]`);
  myHouseEl().classList.add("away");

  const wMini = Math.min(b0.w * .42, 70), cY = ext[3] / CANVAS;
  const setMini = (x, y, w) => { mini.style.width = w + "px"; mini.style.transform = `translate(${x - w / 2}px,${y - cY * w}px)`; };
  const setPlane = (x, y, ang, alt) => {
    const k = 1 + alt * 1.1;              // 높이 날수록 크게
    plane.style.transform = `translate(${x}px,${y - alt * 60}px) rotate(${ang}rad) scale(${k}) translate(-50px,-40px)`;
    shadow.style.transform = `translate(${x + alt * 30}px,${y + alt * 25}px) rotate(${ang}rad) scale(${1 - alt * .2}) translate(-50px,-40px)`;
    setMini(x, y - alt * 60 - 6 * k, wMini * k);
  };
  const D = REDUCED ? .25 : 1, sFit = islandFit(), sCruise = Math.max(sMin(), Math.min(cam.s, sFit * .5));
  const hopArc = (t) => 4 * t * (1 - t);

  // 1) 집이 공항 비행기 자리로 폴짝
  const P0 = apPoint(from, PARK_A, -8), dist0 = Math.hypot(P0[0] - b0.wx, P0[1] - b0.wy);
  const sHop = clamp(cam.s, sFit * 1.3, 0.8), s0h = cam.s;
  await animate(clamp(dist0 * .6, 700, 1700) * D, (t) => {
    const e = ease(t), x = b0.wx + (P0[0] - b0.wx) * e, y = b0.wy + (P0[1] - b0.wy) * e;
    setMini(x, y - hopArc(t) * clamp(dist0 * .15, 120, 300), b0.w + (wMini - b0.w) * e);
    centerOn(x, y, s0h * Math.pow(sHop / s0h, ease(clamp(t * 2, 0, 1))));
  });
  apFrom.classList.add("away"); apTo.classList.add("away");
  plane.style.visibility = shadow.style.visibility = "visible";

  // 2) 활주로를 달려 이륙
  const P1 = apPoint(from, 150, -8);
  await animate(1000 * D, (t) => {
    const e = t * t, x = P0[0] + (P1[0] - P0[0]) * e, y = P0[1] + (P1[1] - P0[1]) * e;
    setPlane(x, y, RUNWAY_ANGLE, clamp((t - .45) / .55, 0, 1) * .7);
    centerOn(x, y, cam.s);
  });

  // 3) 바다 건너기: 양 끝이 활주로 방향인 3차 베지어
  const Q0 = apPoint(dest, -170, -8), dir = [Math.cos(RUNWAY_ANGLE), Math.sin(RUNWAY_ANGLE)];
  const hd = Math.min(900, Math.hypot(Q0[0] - P1[0], Q0[1] - P1[1]) * .45);
  const C1 = [P1[0] + dir[0] * hd, P1[1] + dir[1] * hd], C2 = [Q0[0] - dir[0] * hd, Q0[1] - dir[1] * hd];
  const bz = (t, i) => (1 - t) ** 3 * P1[i] + 3 * (1 - t) ** 2 * t * C1[i] + 3 * (1 - t) * t * t * C2[i] + t ** 3 * Q0[i];
  const bzd = (t, i) => 3 * (1 - t) ** 2 * (C1[i] - P1[i]) + 6 * (1 - t) * t * (C2[i] - C1[i]) + 3 * t * t * (Q0[i] - C2[i]);
  const s0 = cam.s;
  await animate(2800 * D, (t) => {
    const x = bz(t, 0), y = bz(t, 1), alt = .7 + .3 * Math.sin(Math.PI * t);
    setPlane(x, y, Math.atan2(bzd(t, 1), bzd(t, 0)), alt);
    const zin = ease(clamp(t / .3, 0, 1)), zout = ease(clamp((t - .7) / .3, 0, 1));
    const s = t < .5 ? s0 * Math.pow(sCruise / s0, zin) : sCruise * Math.pow(sFit / sCruise, zout);
    centerOn(x, y, s);
  });

  // 4) 착륙
  const Q1 = apPoint(dest, PARK_A, -8);
  await animate(1000 * D, (t) => {
    const e = 1 - (1 - t) ** 2, x = Q0[0] + (Q1[0] - Q0[0]) * e, y = Q0[1] + (Q1[1] - Q0[1]) * e;
    setPlane(x, y, RUNWAY_ANGLE, .7 * (1 - clamp(t / .6, 0, 1)));
    centerOn(x, y, cam.s);
  });

  // 5) 새 섬 땅으로 폴짝
  const dist1 = Math.hypot(b1.wx - Q1[0], b1.wy - Q1[1]), s1h = cam.s, sEnd = cutRange()[1] * 1.15;
  await animate(clamp(dist1 * .6, 700, 1700) * D, (t) => {
    const e = ease(t), x = Q1[0] + (b1.wx - Q1[0]) * e, y = Q1[1] + (b1.wy - Q1[1]) * e;
    setMini(x, y - hopArc(t) * clamp(dist1 * .15, 120, 300), wMini + (b1.w - wMini) * e);
    centerOn(x, y - b1.w * .3 * e, s1h * Math.pow(sEnd / s1h, e));
  });

  state.town = dest; state.pos[dest] = spot.map((v) => Math.round(v)); save();
  fl.innerHTML = "";
  apFrom.classList.remove("away"); apTo.classList.remove("away");
  renderHouses(); renderStatus(); hop(myHouseEl());
  flying = false;
  toast(`${townLabel(dest)}에 도착했어요! 집을 끌어서 자리를 잡아 보세요`);
}

/* ---------- 집: 외관 ↔ 실내 ---------- */
function openHouse(level, owner) {
  if (flying) return;
  house = { level, owner };
  selectedUid = null;
  const lv = levelInfo(level), stage = $("#stage");
  const mine = owner === "me";
  $("#house-title").textContent = mine ? "내 집" : `${owner.name}네 집`;
  $("#house-desc").textContent = `${townLabel(mine ? state.town : owner.town)} · ${lv.level}단계 ${lv.name}`;
  $("#stage-ext").src = levelPath(lv.exterior); $("#stage-ext").alt = `${lv.name} 외관`;
  $("#stage-int").src = levelPath(lv.interior); $("#stage-int").alt = `${lv.name} 실내`;
  stage.classList.toggle("readonly", !mine);
  $("#tools").hidden = !mine;
  renderProfile();
  renderBottomBar();

  document.body.classList.remove("village-mode");
  $("#village").hidden = true; $("#house").hidden = false;
  window.scrollTo({ top: 0 });
  // 마을에서 들어올 때: 같은 자리에서 외관 → 실내로 겹쳐 바뀐다 (위치·크기 변화 없음)
  setMode("exterior");
  renderFurniture();
  const go = () => setTimeout(() => house && setMode("interior"), 320);
  const img = $("#stage-int");
  img.complete ? go() : img.addEventListener("load", go, { once: true });
}
function setMode(mode) {
  $("#stage").dataset.mode = mode;
  $("#toggle-view").textContent = mode === "interior" ? "외관 보기" : "실내 보기";
  if (mode === "exterior") select(null);
}
function closeHouse() {
  if (!house) return;
  house = null; select(null);
  $("#house").hidden = true; $("#village").hidden = false;
  document.body.classList.add("village-mode");
  renderHouses(); // 꾸민 가구를 지도의 확대 화면에도 반영
  renderBottomBar();
  applyCam();
}

/* ---------- 집주인 소개 게시판 · 날짜별 요리일기 ---------- */
const hashStr = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
const dayStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const ownerKey = (o) => `${o.town}-${o.i}`;
const diaryCache = {};

// 이웃의 요리일기: 이웃마다 같은 씨앗으로 늘 같은 기록. 날짜는 오늘을 기준으로 거슬러 올라간다
function neighborDiary(o) {
  const key = ownerKey(o);
  if (diaryCache[key]) return diaryCache[key];
  const rnd = seeded(hashStr(key + o.name)), dishes = DISHES[o.town], today = dayStart(Date.now());
  const list = [];
  const sample = SAMPLE_POSTS[o.town].find((p) => p.author === o.name);
  let day = sample ? 0 : Math.floor(rnd() * 3), prev = -1;
  if (sample) {
    const d = dishes.find((x) => x[0] === sample.menu);
    list.push({ at: today + 19 * 3600000, meal: "저녁", menu: sample.menu, emoji: sample.emoji, ing: sample.ing, memo: d ? d[3] : DIARY_MEMOS[0] });
    day = 1 + Math.floor(rnd() * 2);
  }
  const n = 10 + Math.floor(rnd() * 9);
  while (list.length < n) {
    let k = Math.floor(rnd() * dishes.length);
    if (k === prev) k = (k + 1) % dishes.length;
    prev = k;
    const [menu, emoji, ing, memo] = dishes[k];
    const meal = MEALS[Math.floor(rnd() * MEALS.length)];
    const hour = { 아침: 8, 점심: 12, 저녁: 19, 야식: 23 }[meal];
    list.push({ at: today - day * DAY + hour * 3600000, meal, menu, emoji, ing, memo: rnd() < .7 ? memo : DIARY_MEMOS[Math.floor(rnd() * DIARY_MEMOS.length)] });
    day += rnd() < .2 ? 0 : 1 + Math.floor(rnd() * 3); // 가끔은 하루에 두 끼
  }
  return (diaryCache[key] = list.sort((a, b) => b.at - a.at));
}
// 내 요리일기 = 내가 올린 밥일지 전부 (모든 마을)
function myDiary() {
  return state.posts.map((p) => ({ ...p, at: p.at || Number(String(p.id).slice(3)) || Date.now(), meal: p.meal || "" }))
    .sort((a, b) => b.at - a.at);
}

function renderProfile() {
  if (!house) return;
  const mine = house.owner === "me", o = house.owner;
  const entries = mine ? myDiary() : neighborDiary(o);
  const name = mine ? "나" : o.name;
  const town = mine ? state.town : o.town;

  // 소개 게시판
  $("#intro-title").textContent = mine ? "내 소개 게시판" : `${name}의 소개 게시판`;
  const introEl = $("#intro-text");
  const intro = mine ? state.intro : INTROS[town][hashStr(ownerKey(o)) % INTROS[town].length];
  introEl.textContent = intro || "아직 소개가 없어요. 이웃이 내 집에 놀러 오면 이 게시판을 먼저 봐요.";
  introEl.classList.toggle("empty", !intro);
  $("#intro-edit").hidden = true; introEl.hidden = false;
  $("#intro-edit-btn").hidden = !mine;
  $("#intro-edit-btn").textContent = intro ? "소개 고치기" : "소개 쓰기";
  $("#level-pick").hidden = !mine;
  const tags = [`#${townLabel(town)}`, ...(mine ? [] : TOWN_TAGS[town].slice(0, 2 + (hashStr(o.name) % 2)))];
  $("#intro-tags").innerHTML = tags.map((t) => `<span>${escapeHtml(t)}</span>`).join("");

  const since = dayStart(Date.now()) - 29 * DAY;
  const days30 = new Set(entries.filter((e) => e.at >= since).map((e) => dayStart(e.at))).size;
  const freq = {}; for (const e of entries) freq[e.menu] = (freq[e.menu] || 0) + 1;
  const fav = Object.entries(freq).sort((a, b) => b[1] - a[1])[0];
  $("#intro-stats").innerHTML =
    `<div><dt>기록한 끼니</dt><dd>${entries.length}<small>끼</small></dd></div>` +
    `<div><dt>최근 30일</dt><dd>${days30}<small>일 요리</small></dd></div>` +
    `<div class="fav"><dt>단골 메뉴</dt><dd>${fav ? escapeHtml(fav[0]) : "—"}</dd></div>`;

  // 요리일기
  $("#diary-title").textContent = mine ? "내 요리일기" : `${name}의 요리일기`;
  $("#diary-add").hidden = !mine;
  const list = $("#diary-list"); list.innerHTML = "";
  if (!entries.length) {
    list.innerHTML = `<div class="diary-empty"><b>아직 쓴 밥일지가 없어요</b><p>오늘 먹은 한 끼를 기록하면 여기에 날짜별로 쌓여요.</p></div>`;
    const b = document.createElement("button"); b.type = "button"; b.textContent = "첫 밥일지 쓰기";
    b.onclick = () => openUpload(false); list.firstChild.append(b);
    return;
  }
  const today = dayStart(Date.now());
  let month = "", dayBox = null, curDay = null;
  for (const e of entries) {
    const d = new Date(e.at), ds = dayStart(e.at);
    const m = `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
    if (m !== month) { month = m; const h = document.createElement("h4"); h.className = "diary-month"; h.textContent = m; list.append(h); curDay = null; }
    if (ds !== curDay) {
      curDay = ds;
      const ago = Math.round((today - ds) / DAY);
      const rel = ago === 0 ? "오늘" : ago === 1 ? "어제" : "";
      dayBox = document.createElement("section"); dayBox.className = "diary-day" + (ago === 0 ? " today" : "");
      dayBox.innerHTML = `<div class="date" aria-label="${d.getMonth() + 1}월 ${d.getDate()}일"><b>${d.getDate()}</b><span>${"일월화수목금토"[d.getDay()]}요일</span>${rel ? `<em>${rel}</em>` : ""}</div><div class="meals"></div>`;
      list.append(dayBox);
    }
    const it = document.createElement("article"); it.className = "diary-entry";
    const ph = e.photo ? `<div class="ph" style="background-image:url(${e.photo})"></div>` : `<div class="ph" aria-hidden="true">${e.emoji || "🍚"}</div>`;
    it.innerHTML = `${ph}<div class="body">` +
      `<div class="entry-top">${e.meal ? `<span class="meal">${escapeHtml(e.meal)}</span>` : ""}<h5>${escapeHtml(e.menu)}</h5></div>` +
      (e.memo ? `<p class="memo">${escapeHtml(e.memo)}</p>` : "") +
      (e.ing?.length ? `<p class="ing">${e.ing.map(escapeHtml).join(" · ")}</p>` : "") + `</div>`;
    if (!mine && e.ing?.length) {
      const c = document.createElement("button");
      c.type = "button"; c.className = "cart small"; c.textContent = "재료 담기";
      c.setAttribute("aria-label", `${e.menu} 재료 B마트에 담기`);
      c.onclick = () => toast(`${e.ing.join(", ")} 담기 (B마트 연동 예정)`);
      it.querySelector(".body").append(c);
    }
    dayBox.querySelector(".meals").append(it);
  }
}

/* ---------- 하단 바 ---------- */
// 지금 보고 있는 마을: 이웃 집 안이면 그 마을, 지도면 화면 가운데 섬, 아니면 내 마을
function viewedTown() {
  if (house) return house.owner === "me" ? state.town : house.owner.town;
  const [cx, cy] = camCenter();
  return Object.keys(ISLANDS).find((t) => { const [ix, iy] = ISLANDS[t]; return cx >= ix && cx <= ix + ISL_W && cy >= iy && cy <= iy + ISL_H; }) || state.town;
}
function renderBottomBar() {
  document.querySelectorAll(".bottom-bar [data-go]").forEach((b) => {
    const g = b.dataset.go;
    const cur = (g === "map" && !house) || (g === "home" && house?.owner === "me");
    b.toggleAttribute("aria-current", cur);
    if (cur) b.setAttribute("aria-current", "page");
  });
}
function wireBottomBar() {
  const go = {
    map: () => { if (house) closeHouse(); else { const [ix, iy] = ISLANDS[state.town]; flyCam(ix + ISL_W / 2, iy + ISL_H / 2, islandFit()); } },
    board: () => openBoard(viewedTown()),
    write: () => openUpload(false),
    home: () => { if (house?.owner === "me") { window.scrollTo({ top: 0, behavior: REDUCED ? "auto" : "smooth" }); return; } if (house) closeHouse(); openHouse(state.level, "me"); },
    air: () => openAirport(viewedTown()),
  };
  document.querySelectorAll(".bottom-bar [data-go]").forEach((b) => (b.onclick = () => { if (!flying) go[b.dataset.go](); }));
}

/* ---------- 가구 ---------- */
function gridScale(level) {
  const n = Math.max(...levelInfo(level).planned_grid.split(/[×x]/).map(Number));
  return Math.max(0.4, 4 / n); // 칸이 많은 넓은 집일수록 가구가 작게 보인다
}
function placeFor(id, ox, oy, level) {
  const k = gridScale(level);
  return RUG.has(id) ? { x: 0.5 + ox * k, y: 0.8 + oy * k }
    : WALL.has(id) ? { x: 0.3 + ox * 0.6, y: 0.42 + oy * 0.4 }
    : { x: 0.48 + ox * k * 1.6, y: 0.74 + oy * k * 1.6 };
}
function itemsFor(owner, level) {
  if (owner === "me") return (state.rooms[level] ||= []);
  const ti = Object.keys(NEIGHBORS).indexOf(owner.town);
  return DEMO_SETS[(ti * 3 + owner.i) % DEMO_SETS.length].map(([id, ox, oy], n) =>
    ({ uid: `demo-${owner.town}-${owner.i}-${n}`, id, ...placeFor(id, ox, oy, level), flip: (ti + n) % 3 === 0 }));
}
const roomItems = () => (house ? itemsFor(house.owner, house.level) : []);
const zOf = (it) => (RUG.has(it.id) ? 5 : WALL.has(it.id) ? 10 : 100 + Math.round(it.y * 800));

function itemEl(it, level, interactive) {
  const [x0, y0, x1, y1] = L.furniture[it.id], bw = x1 - x0, bh = y1 - y0;
  const el = document.createElement("div");
  el.className = "fi" + (it.flip ? " flip" : "") + (interactive && it.uid === selectedUid ? " sel" : "");
  el.dataset.uid = it.uid;
  el.setAttribute("aria-label", byId[it.id].label);
  Object.assign(el.style, {
    left: it.x * 100 + "%", top: it.y * 100 + "%",
    width: FURNITURE_SIZE[it.id] * gridScale(level) * 100 + "%",
    aspectRatio: `${bw} / ${bh}`, zIndex: String(zOf(it)),
  });
  const img = new Image();
  img.src = asset(it.id); img.alt = ""; img.draggable = false;
  Object.assign(img.style, {
    width: (CANVAS / bw) * 100 + "%", left: (-x0 / bw) * 100 + "%", top: (-y0 / bh) * 100 + "%",
  });
  const inner = document.createElement("div"); inner.className = "fi-in"; inner.append(img);
  el.append(inner);
  if (interactive) el.addEventListener("pointerdown", (e) => startDrag(e, it, el));
  return el;
}
function renderFurniture() {
  const layer = $("#furn-layer"); layer.innerHTML = "";
  if (!house) return;
  for (const it of roomItems()) layer.append(itemEl(it, house.level, house.owner === "me"));
}

function renderPalette() {
  const pal = $("#palette"); pal.innerHTML = "";
  for (const a of M.assets.filter((x) => x.group === "furniture")) {
    const [x0, y0, x1, y1] = L.furniture[a.id], bw = x1 - x0, bh = y1 - y0;
    const s = Math.min(56 / bw, 48 / bh);
    const b = document.createElement("button");
    b.type = "button"; b.className = "pal";
    b.innerHTML = `<div class="thumb"><img alt="" src="${asset(a.id)}" style="width:${CANVAS * s}px;left:${-x0 * s + (56 - bw * s) / 2}px;top:${-y0 * s + (48 - bh * s) / 2}px"></div>${a.label}`;
    b.onclick = () => addItem(a.id);
    pal.append(b);
  }
}
function addItem(id) {
  if (!house || house.owner !== "me") return;
  if ($("#stage").dataset.mode !== "interior") setMode("interior");
  const items = roomItems();
  // 새 가구가 겹치지 않게 놓을 자리를 조금씩 돌려 가며 고른다
  const OFF = [[0, 0], [-0.13, 0.04], [0.13, 0.04], [-0.07, -0.05], [0.08, -0.06], [0, 0.08], [-0.16, -0.02], [0.16, -0.02]];
  const [ox, oy] = RUG.has(id) ? [0, 0] : OFF[items.length % OFF.length];
  const it = { uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), id, ...placeFor(id, ox, oy, house.level), flip: false };
  items.push(it); save();
  select(it.uid);
  toast(`${byId[id].label}을(를) 놓았어요. 끌어서 옮겨 보세요`);
}
function select(uid) {
  selectedUid = uid;
  const it = uid && roomItems().find((x) => x.uid === uid);
  $("#selected-tools").hidden = !it;
  if (it) $("#selected-name").textContent = byId[it.id].label;
  renderFurniture();
}
function startDrag(e, it, el) {
  e.preventDefault(); e.stopPropagation();
  if (selectedUid !== it.uid) { selectedUid = it.uid; $("#selected-tools").hidden = false; $("#selected-name").textContent = byId[it.id].label; document.querySelectorAll(".fi.sel").forEach((n) => n.classList.remove("sel")); el.classList.add("sel"); }
  const r = $("#stage").getBoundingClientRect();
  const dx = (e.clientX - r.left) / r.width - it.x, dy = (e.clientY - r.top) / r.height - it.y;
  el.setPointerCapture(e.pointerId); el.classList.add("dragging");
  const move = (ev) => {
    it.x = Math.min(0.98, Math.max(0.02, (ev.clientX - r.left) / r.width - dx));
    it.y = Math.min(1, Math.max(0.08, (ev.clientY - r.top) / r.height - dy));
    el.style.left = it.x * 100 + "%"; el.style.top = it.y * 100 + "%"; el.style.zIndex = String(zOf(it));
  };
  const up = () => { el.removeEventListener("pointermove", move); el.classList.remove("dragging"); save(); };
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up, { once: true });
  el.addEventListener("pointercancel", up, { once: true });
}

/* ---------- 게시판 · 올리기 · 쿠폰 ---------- */
const REACTIONS = () => M.assets.filter((a) => a.group === "reaction");
function baseCount(postId, sid) { let h = 0; for (const c of postId + sid) h = (h * 31 + c.charCodeAt(0)) % 997; return h % 13; }
let boardTown = null;

function openBoard(t) {
  boardTown = t;
  $("#board-img").src = asset("board");
  $("#board-title").textContent = `${townLabel(t)} 게시판`;
  renderPosts();
  $("#board-dlg").showModal();
}
function renderPosts() {
  const list = $("#posts"); list.innerHTML = "";
  const t = boardTown;
  const mine = state.posts.filter((p) => p.town === t);
  const posts = [...mine, ...SAMPLE_POSTS[t].map((p, i) => ({ ...p, id: `${t}-${i}` }))];
  for (const p of posts) {
    const el = document.createElement("article"); el.className = "post";
    const ph = p.photo ? `<div class="ph" style="background-image:url(${p.photo})"></div>` : `<div class="ph">${p.emoji || "🍚"}</div>`;
    el.innerHTML = `${ph}<div><h3>${escapeHtml(p.menu)}</h3><div class="meta">${escapeHtml(p.author)}${p.author === "나" ? "" : " · 이웃"}</div>` +
      (p.ing ? `<div class="ing">재료: ${p.ing.map(escapeHtml).join(", ")}</div>` : "") + `<div class="row"></div></div>`;
    const row = el.querySelector(".row");
    for (const r of REACTIONS()) {
      const on = !!state.reacted[p.id]?.[r.id];
      const b = document.createElement("button");
      b.type = "button"; b.className = "react"; b.setAttribute("aria-pressed", String(on));
      b.innerHTML = `<img alt="" src="${asset(r.id)}">${r.label} <span>${baseCount(p.id, r.id) + (on ? 1 : 0)}</span>`;
      b.onclick = () => { (state.reacted[p.id] ||= {})[r.id] = !on; save(); renderPosts(); };
      row.append(b);
    }
    if (p.ing) {
      const c = document.createElement("button");
      c.type = "button"; c.className = "cart"; c.textContent = "재료 B마트에 담기";
      c.onclick = () => toast(`${p.ing.join(", ")} 담기 (B마트 연동 예정)`);
      row.append(c);
    }
    const nb = p.author !== "나" && neighborsOf(t).find((n) => n.name === p.author);
    if (nb) { // 글쓴이 집으로 가서 요리일기 보기
      const v = document.createElement("button");
      v.type = "button"; v.className = "ghost small"; v.textContent = `${nb.name}네 요리일기`;
      v.onclick = () => { $("#board-dlg").close(); if (house) closeHouse(); openHouse(nb.level, { town: t, i: nb.i, name: nb.name }); };
      row.append(v);
    }
    list.append(el);
  }
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

let pendingPhoto = null;
function openUpload(first) {
  $("#onboarding-img").src = asset("onboarding_first");
  $("#upload-title").textContent = first ? "첫 밥일지를 써요" : "오늘의 밥일지 쓰기";
  $("#menu-name").value = ""; $("#menu-ing").value = ""; $("#menu-memo").value = ""; $("#photo").value = ""; pendingPhoto = null;
  const h = new Date().getHours(); // 지금 시간에 맞는 끼니를 미리 골라 둔다
  const meal = h < 10 ? "아침" : h < 15 ? "점심" : h < 21 ? "저녁" : "야식";
  document.querySelector(`#upload-dlg input[name=meal][value="${meal}"]`).checked = true;
  $("#upload-dlg").showModal();
}
$("#photo").addEventListener("change", (e) => {
  const f = e.target.files[0]; if (!f) return;
  const img = new Image();
  img.onload = () => { // 저장 공간을 아끼려고 작게 줄여 둔다
    const c = document.createElement("canvas"), s = 240 / Math.max(img.width, img.height);
    c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    pendingPhoto = c.toDataURL("image/jpeg", 0.8); URL.revokeObjectURL(img.src);
    toast("사진을 골랐어요");
  };
  img.src = URL.createObjectURL(f);
});
$("#upload-go").onclick = () => {
  const menu = $("#menu-name").value.trim() || "오늘의 한 끼";
  const t = $("#board-dlg").open && boardTown ? boardTown : state.town;
  const ing = $("#menu-ing").value.split(/[,，]/).map((x) => x.trim()).filter(Boolean);
  const meal = document.querySelector("#upload-dlg input[name=meal]:checked")?.value || "";
  const now = Date.now();
  state.posts.unshift({ id: "me-" + now, at: now, town: t, author: "나", menu, meal, memo: $("#menu-memo").value.trim(),
    ing: ing.length ? ing : undefined, photo: pendingPhoto, emoji: "🍚" });
  state.onboarded = true; save();
  $("#upload-dlg").close();
  if ($("#board-dlg").open) renderPosts();
  if (house?.owner === "me") renderProfile();
  toast("내 요리일기에 기록했어요");
  showCoupon();
};
function showCoupon() {
  $("#coupon-img").src = asset("coupon");
  const won = (2 + Math.floor(Math.random() * 7)) * 500; // 1,000~4,000원 랜덤
  $("#coupon-amount").textContent = won.toLocaleString("ko-KR") + "원";
  $("#coupon-dlg").showModal();
}

/* ---------- 연결 ---------- */
function wire() {
  $("#app-icon").src = asset("app_icon");
  $("#post-mine").onclick = () => openUpload(false);
  $("#diary-add").onclick = () => openUpload(false);
  $("#intro-edit-btn").onclick = () => {
    $("#intro-input").value = state.intro || "";
    $("#intro-edit").hidden = false; $("#intro-text").hidden = true; $("#intro-edit-btn").hidden = true;
    $("#intro-input").focus();
  };
  $("#intro-cancel").onclick = () => renderProfile();
  $("#intro-save").onclick = () => { state.intro = $("#intro-input").value.trim(); save(); renderProfile(); toast("소개 게시판을 고쳤어요"); };
  wireBottomBar();
  $("#back").onclick = closeHouse;
  $("#toggle-view").onclick = () => setMode($("#stage").dataset.mode === "interior" ? "exterior" : "interior");
  $("#flip").onclick = () => { const it = roomItems().find((x) => x.uid === selectedUid); if (it) { it.flip = !it.flip; save(); renderFurniture(); } };
  $("#remove").onclick = () => { const items = roomItems(); const i = items.findIndex((x) => x.uid === selectedUid); if (i >= 0) { items.splice(i, 1); save(); select(null); } };
  // confirm() 대신 두 번 누르기로 확인 (artifact 같은 샌드박스에서는 confirm 이 막힌다)
  $("#clear").onclick = (e) => {
    const b = e.currentTarget;
    if (!house) return;
    if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "한 번 더 누르면 비워요"; setTimeout(() => { delete b.dataset.armed; b.textContent = "방 비우기"; }, 2500); return; }
    delete b.dataset.armed; b.textContent = "방 비우기";
    state.rooms[house.level] = []; save(); select(null);
  };
  $("#stage").addEventListener("pointerdown", (e) => { if (e.target === e.currentTarget || e.target.id === "furn-layer") select(null); });
  document.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => b.closest("dialog").close()));
  $("#upload-dlg").addEventListener("close", () => { if (!state.onboarded) { state.onboarded = true; save(); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && house && !document.querySelector("dialog[open]")) closeHouse(); });
  setTimeout(() => $("#map-hint").classList.add("fade"), 14000);
}

(async function start() {
  await loadData();
  if (!M.towns[state.town]) state.town = "dorm";
  vp = $("#viewport"); world = $("#world");
  prepGeometry(); buildNeighbors();
  wire(); renderWorld(); renderLevelSelect(); renderPalette(); renderHouses(); renderStatus();
  wireCamera();
  const [ix, iy] = ISLANDS[state.town];
  centerOn(ix + ISL_W / 2, iy + ISL_H / 2, islandFit()); // 처음엔 내 집이 있는 섬 전체
  if (!state.onboarded) openUpload(true);
})();
