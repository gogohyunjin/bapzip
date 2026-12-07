/* 밥.zip 데모 앱
 * - 이미지 경로: asset-manifest.json 의 path / levels.json 의 exterior·interior 를 그대로 쓰고
 *   앞에 ASSET_BASE 만 한 번 붙인다. 단계별 파일명을 조합하지 않는다(1단계 실내 = rooms/room_empty.png).
 * - 지도: 마을 다섯 개를 바다 위 큰 섬(9600×5760)으로 한 장의 지도(world)에 펼친다.
 *   섬 = 생성한 바닥(assets_gen/island_*.png) + 가운데 언덕 마을(원본 지도에서 부지만 풀로 덮은 사본) + 나무
 *   + 서쪽 마을 구역(운동장·10분 광장·헬스장·아파트 단지, 그림은 landmarks.js).
 *   카메라(이동·확대)는 transform 으로만.
 * - 집: 부지 없이 섬의 땅(islands.js 의 land 비트맵) 아무 곳에나 앉는다. 섬마다 이웃 집 약 30채(데모).
 *   캐릭터 대신 내 집이 움직인다. 끌어서 옮긴다.
 * - 확대: 조금만 확대해도 외관(지붕)이 걷히고 실내와 가구가 보인다. 많이 줄였을 때만 외관.
 * - 공항: 섬 안에 하나. 출발하면 비행기가 내 집을 싣고 다른 섬 공항으로 날아간다.
 *   지도에는 내 집이 있는 섬만 보인다(카메라도 그 섬 안). 다른 섬은 비행 중에만 보인다.
 * - 상점: 섬마다 하나. 밥일지를 쓰면 받는 밥알로 가구를 사고, 산 가구만 방에 놓는다.
 * - 집 화면: 외관과 실내를 같은 정사각형에 object-fit:contain 으로 겹쳐 두고 한 장씩만 보인다.
 */
const ASSET_BASE = "assets/";
const STORE_KEY = "babzip:v1";
const MAP_VERSION = 4;            // 지도 좌표계가 바뀌면 올린다 (저장된 집 위치를 버린다)
const CANVAS = 1024;

/* ---------- 지도 배치 (world 픽셀) ---------- */
const ISL = window.BAB_ISLANDS;   // scripts/build_islands.py 결과
const [ISL_W, ISL_H] = ISL.size;
const WORLD_W = 25500, WORLD_H = 14720;
// 큰 섬의 왼쪽 위 좌표. 위 3개 · 아래 2개로 엇갈려 놓는다
// 섬 네 개를 2×2 로 엇갈려 놓는다 (가벼운 식사 마을은 뺐다)
const ISLANDS = { dorm: [1200, 1000], "10min": [12200, 1000], workout: [3700, 7760], home: [14700, 7760] };
const apAt = (t) => ISL.towns[t].airport;   // 섬 기준 공항 중심 (섬마다 다르다)
const S_MAX = 3.2;
const REF_W = 400;                // 10단계 외관의 그림 폭(지도 픽셀). 다른 단계는 relative_world_width 비율
const NEIGHBOR_COUNT = 44;        // 섬마다 이웃 집 수 (섬이 두 배라 예전 29채보다 늘림)
const LEVEL_BAG = [1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 7, 7, 8, 9, 10];
const NAME_POOL = ["가온", "나윤", "다인", "라희", "마루", "바다", "사랑", "아라", "자윤", "차미", "하랑", "서우", "유나", "지호",
  "민서", "준우", "예준", "소율", "이안", "로아", "윤슬", "새봄", "한결", "이든", "도담", "하율", "온유", "누리", "별하", "다솜",
  "초롱", "은솔", "해온", "태린", "슬기", "라온", "보미", "산들", "미르", "찬솔"];
const BOARD_W = 720;              // 거대 게시판 그림 폭 (board.png 의 그림 영역 x 220~790, 바닥 y 940)

// 밥알(게임 안 화폐): 밥일지를 쓰면 받는다. 상점 가격(데모 값)
const COIN_START = 100, COIN_PER_LOG = 50, COIN_FIRST_TODAY = 30;
const COUPON_PCT = 10; // 밥일지를 쓰면 주는 B마트 할인 쿠폰 (%)
const PRICES = {
  floor_cushion: 30, plant: 40, wall_poster: 40, round_rug: 50, rice_table: 60, floor_lamp: 60,
  string_lights: 70, wall_shelf: 70, mini_fridge: 90, microwave_stand: 100, kitchen_counter: 140, bed: 150,
};
const STARTER_KIT = { round_rug: 1, floor_cushion: 1, rice_table: 1 };   // 처음부터 가진 가구

// 게시판 반응: 스티커를 누르면 튀어나오는 한마디. 칭찬인 척 살짝 놀리는 말도 섞는다
const STICKER_LINES = {
  sticker_tasty: ["침 고였어요 🤤", "화면 핥을 뻔했어요", "이건 반칙이죠 🤤", "배고플 때 보면 안 되는 사진"],
  sticker_laugh: ["ㅋㅋㅋ 근데 맛은 있어 보임", "비주얼은 묻어 둘게요 ㅋㅋ", "창의력 만점… 맛은 본인만 알기로", "이걸 먹었다고요? 존경합니다 ㅋㅋ"],
  sticker_clap: ["오늘도 굶지 않은 당신 👏", "설거지까지 하면 인정", "배달앱 이겼다 👏", "냉장고 털기 장인 👏"],
  sticker_recommend: ["추천 꾹! 저장해 둘게요", "내일 바로 따라 함", "이건 퍼가야 해", "레시피 비공개면 서운해요"],
};
// 한마디: 칭찬처럼 들리지만 은근히 놀리는 말 (전부 긍정 문장)
const CHEERS = ["셰프 데뷔각 👨‍🍳", "전자레인지가 일 다 했네요 👏", "플레이팅에 영혼을 갈아 넣으셨네요 ✨", "건강 생각하신 거 맞죠? 😇",
  "사진이 맛을 못 따라가는 거겠죠? 📸", "배달앱이 울고 있어요 📱", "이 정도면 요리 맞습니다 (아마도) 🍳", "엄마가 보면 우실 듯 (감동해서) 🥲",
  "자취 만렙 인정 🏆", "용기에 박수를 👏", "재료 원가 생각하면 미슐랭 ⭐", "어제보다 사람 음식 같아요 🙌"];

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
  workout: ["#고단백", "#닭가슴살", "#운동후한끼"], home: ["#집밥", "#엄마손맛", "#한상차림"],
};
const INTROS = {
  dorm: ["전자레인지 하나로 버티는 기숙사 2년 차예요. 설거지 적은 레시피 공유해요!", "룸메랑 같이 먹을 수 있는 야식 연구 중", "공용 주방 눈치 안 보고 방에서 해결하는 법 알려 드려요"],
  "10min": ["퇴근하고 10분 안에 차리는 게 목표예요", "팬 하나로 끝내는 요리만 올려요. 설거지는 싫어서요", "배달비 아끼려고 시작한 요리, 이제 꽤 늘었어요"],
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
  // 섬을 만든 마을만 쓴다 (가벼운 식사 마을은 뺐다)
  for (const t of Object.keys(M.towns)) if (!ISL.towns[t]) delete M.towns[t];
}
const asset = (id) => ASSET_BASE + byId[id].path;     // 매니페스트 path 그대로
const levelPath = (p) => ASSET_BASE + p;               // levels.json 경로 그대로
const levelInfo = (n) => LEVELS.find((l) => l.level === n);
const townLabel = (t) => byId[M.towns[t].map].label;

function loadState() {
  // town = 내 집이 지금 있는 섬, pos[town] = 그 섬에서 집 바닥 접점(섬 픽셀 좌표)
  const d = { town: "dorm", level: 1, rooms: {}, posts: [], reacted: {}, onboarded: false, pos: {}, mapVersion: MAP_VERSION,
    coins: COIN_START, inv: null, comments: {}, coupons: [] };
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
const LAND = {};   // town → 이웃 집을 지을 땅 { cell, cols, rows, rowBytes, bytes } (길·광장 제외)
const FREE = {};   // town → 내 집이 다닐 수 있는 땅: 건물·공항·거대 게시판만 빼고 다 (길·나무·절벽도 지나간다)
const TREE = {};   // town → 나무 밑동 칸 (이웃 집만 피한다)
const NB = {};     // town → 이웃 집 목록
let DRAWN10;       // 10단계 외관의 실제 그림 폭(캔버스 px)
function prepGeometry() {
  DRAWN10 = L.exteriors[10].bbox[2] - L.exteriors[10].bbox[0];
  for (const [t, isl] of Object.entries(ISL.towns)) {
    const unpack = (m) => {
      const bin = atob(m.bits), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { ...m, rowBytes: Math.ceil(m.cols / 8), bytes };
    };
    const m = isl.land;
    LAND[t] = unpack(m); FREE[t] = unpack(isl.free);
    // build_islands.py 의 iso_ellipse(x, y-10, 75, 38) 를 칸 가운데 점으로 그대로 따라 한다
    const tb = new Uint8Array(m.cols * m.rows), S3 = ISL.scale, pc = (v) => Math.floor(v / S3) * S3 + S3 / 2;
    for (const [tx, ty] of isl.trees) {
      const c0 = Math.max(0, Math.floor((tx - 80) / m.cell)), c1 = Math.min(m.cols - 1, Math.floor((tx + 80) / m.cell));
      const r0 = Math.max(0, Math.floor((ty - 50) / m.cell)), r1 = Math.min(m.rows - 1, Math.floor((ty + 30) / m.cell));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const px = pc(c * m.cell + m.cell / 2), py = pc(r * m.cell + m.cell / 2);
        if (((px - tx) / 75) ** 2 + ((py - (ty - 10)) / 38) ** 2 <= 1) tb[r * m.cols + c] = 1;
      }
    }
    TREE[t] = tb;
  }
}
function isLand(t, x, y, masks = LAND) {
  const m = masks[t], c = Math.floor(x / m.cell), r = Math.floor(y / m.cell);
  if (c < 0 || r < 0 || c >= m.cols || r >= m.rows) return false;
  return (m.bytes[r * m.rowBytes + (c >> 3)] & (0x80 >> (c & 7))) !== 0;
}
const isTree = (t, x, y) => { const m = LAND[t]; return TREE[t][Math.floor(y / m.cell) * m.cols + Math.floor(x / m.cell)] === 1; };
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

// 공항·거대 게시판·상점은 큰 집이 걸치지 않게 발자국으로도 피한다
const SHOP_AT = {};  // town → 상점 바닥 가운데 (섬 좌표). 이웃 집을 다 지은 뒤 빈 땅에 고른다
const obstacles = (t) => [
  { cx: apAt(t)[0], cy: apAt(t)[1], rx: 240, ry: 120 },
  { cx: ISL.towns[t].board[0], cy: ISL.towns[t].board[1] - 60, rx: 375, ry: 188 },
  ...(SHOP_AT[t] ? [{ cx: SHOP_AT[t][0], cy: SHOP_AT[t][1] - 60, rx: 170, ry: 85 }] : []),
];
// 막히는 건물(캠퍼스 건물·전자레인지·타이머·컵라면·아파트): 아이소 사각형 (a, b 반 크기)
const blocksOf = (t) => (ISL.towns[t].items || []).filter((it) => it.block);
function inPoly(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function hitsBlock(t, f) {
  const rim = [[0, 0]];
  for (let k = 0; k < 12; k++) { const th = (k / 12) * Math.PI * 2; rim.push([Math.cos(th) * .9, Math.sin(th) * .9]); }
  return blocksOf(t).some((it) => {
    if (it.poly && Math.abs(f.cx - it.x) > 1400) return false;
    return rim.some(([u, v]) => {
      const dx = f.cx + u * f.rx - it.x, dy = f.cy + v * f.ry - it.y;
      if (it.poly) return inPoly(it.poly, dx, dy);
      return Math.abs(dx / 2 - dy) <= it.ha + 10 && Math.abs(dx / 2 + dy) <= it.hb + 10;
    });
  });
}
// strict: 이웃 집 짓기용 (길·나무 피함). 아니면 내 집용 (건물만 피함)
function onLand(t, f, strict = false) {
  const probes = [[f.cx, f.cy], [f.cx - f.rx * .8, f.cy], [f.cx + f.rx * .8, f.cy], [f.cx, f.cy - f.ry * .8], [f.cx, f.cy + f.ry * .8]];
  const ok = strict ? ([px, py]) => isLand(t, px, py) && !isTree(t, px, py) : ([px, py]) => isLand(t, px, py, FREE);
  return probes.every(ok) && !obstacles(t).some((o) => overlaps(f, o)) && !hitsBlock(t, f);
}
// 데모 이웃: 섬마다 같은 씨앗으로 늘 같은 자리에 지어 둔다. 처음 온 집이 앉을 자리(spawn)는 비워 둔다
function seeded(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function buildNeighbors() {
  Object.keys(M.towns).forEach((t, ti) => {
    const rnd = seeded(77 + ti * 101), list = [], fixed = NEIGHBORS[t];
    const keep = footprint(10, t, ...ISL.towns[t].spawn);
    for (let tries = 0; list.length < NEIGHBOR_COUNT && tries < 8000; tries++) {
      const i = list.length;
      const level = i < fixed.length ? fixed[i][1] : LEVEL_BAG[Math.floor(rnd() * LEVEL_BAG.length)];
      const x = 150 + rnd() * (ISL_W - 300), y = 150 + rnd() * (ISL_H - 300), f = footprint(level, t, x, y);
      if (!onLand(t, f, true) || overlaps(f, keep, 1.2)) continue;
      if (list.some((n) => overlaps(f, footprint(n.level, t, n.x, n.y), 1.25))) continue; // 집 사이에 골목을 남긴다
      const name = i < fixed.length ? fixed[i][0] : NAME_POOL[(ti * 29 + i * 7) % NAME_POOL.length];
      list.push({ name, level, i, town: t, x: Math.round(x), y: Math.round(y) });
    }
    NB[t] = list;
  });
}
const neighborsOf = (t) => NB[t];
// 상점 자리: 길·나무·이웃 집이 없는 풀밭 중 광장에서 가장 가까운 곳 (섬마다 늘 같은 자리)
function placeShops() {
  for (const t of Object.keys(M.towns)) {
    const [px, py] = ISL.towns[t].plaza, [gx, gy] = ISL.towns[t].board;
    const free = (x, y) => {
      const rx = 190, ry = 95, cy = y - ry;
      for (const a of [0, .5, 1]) for (let k = 0; k < 16; k++) {
        const th = (k / 16) * Math.PI * 2, qx = x + Math.cos(th) * rx * a, qy = cy + Math.sin(th) * ry * a;
        if (!isLand(t, qx, qy) || isTree(t, qx, qy)) return false;
      }
      const f = { cx: x, cy, rx: rx / .8, ry: ry / .8 };
      return !neighborsOf(t).some((n) => overlaps(f, footprint(n.level, t, n.x, n.y), 1.1)) && !overlaps(f, footprint(10, t, ...ISL.towns[t].spawn), 1.2);
    };
    let best = null, bd = Infinity;
    for (let x = 600; x < ISL_W - 600; x += 50) for (let y = 600; y < ISL_H - 600; y += 50) {
      const d = Math.hypot(x - px, (y - py) * 2);
      if (d < 700) continue;                                                   // 광장 바로 옆은 비워 둔다
      if (Math.abs(x - gx) < 1000 && y > gy - 1800 && y < gy + 300) continue;   // 거대 게시판(위로 약 1040px)·이름표와 겹치지 않게
      if (d < bd && free(x, y)) { best = [x, y]; bd = d; }
    }
    if (best) SHOP_AT[t] = best;
  }
}
const defaultPos = (t = state.town) => ISL.towns[t].spawn;
const myPos = () => state.pos[state.town] || defaultPos();

function validSpot(t, level, x, y) {
  const f = footprint(level, t, x, y);
  return onLand(t, f) && !neighborsOf(t).some((n) => overlaps(f, footprint(n.level, t, n.x, n.y)));
}
function findSpot(t, level) {
  const def = defaultPos(t), cands = [];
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
// 카메라가 갈 수 있는 범위: 평소엔 내 섬(여백 조금), 비행 중엔 지도 전체
const ISL_PAD = 260;
function camBounds() {
  if (flying) return [0, 0, WORLD_W, WORLD_H];
  const [ix, iy] = ISLANDS[state.town];
  return [ix - ISL_PAD, iy - ISL_PAD, ix + ISL_W + ISL_PAD, iy + ISL_H + ISL_PAD];
}
const sMin = () => { const r = vpRect(), [x0, y0, x1, y1] = camBounds(); return Math.min(r.width / (x1 - x0), r.height / (y1 - y0)); };
const islandFit = () => { const r = vpRect(); return Math.min(r.width / (ISL_W + 100), r.height / (ISL_H + 100)); };
// 지붕이 열리는 배율: 섬 전체가 보이는 배율보다 조금만 크면 실내가 보인다
function cutRange() { const c0 = clamp(islandFit() * 1.2, 0.11, 0.34); return [c0, c0 * 1.35]; }

function applyCam() {
  const r = vpRect();
  cam.s = clamp(cam.s, sMin(), S_MAX);
  // 화면 한가운데가 범위(내 섬) 밖으로 나가지 않을 만큼만 움직인다
  const [x0, y0, x1, y1] = camBounds();
  cam.x = clamp(cam.x, r.width / 2 - x1 * cam.s, r.width / 2 - x0 * cam.s);
  cam.y = clamp(cam.y, r.height / 2 - y1 * cam.s, r.height / 2 - y0 * cam.s);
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
  im.className = cls; im.alt = ""; im.dataset.src = src; im.draggable = false; im.decoding = "async"; // src 는 섬이 보일 때 (showIslands)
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
    const add = (el) => { el.dataset.isle = t; world.append(el); return el; };
    add(worldImg("terrain", isl.terrain, ix, iy, ISL_W, ISL_H));
    if (isl.center) { // 가운데 언덕 마을 (캠퍼스 섬은 없음)
      const center = add(worldImg("center", isl.center, ix + ISL.plateau[0], iy + ISL.plateau[1], 1536, 1024));
      center.alt = `${townLabel(t)} 언덕 마을`;
    }
    for (const [x, y, k] of isl.trees) {
      const tr = ISL.tree[k];
      add(worldImg("tree", tr.src, ix + x - tr.w / 2, iy + y - tr.baseY, tr.w, tr.h, 1000 + iy + y));
    }

    const name = document.createElement("div");
    name.className = "wlabel island-name"; name.dataset.town = t;
    Object.assign(name.style, { left: ix + ISL_W / 2 + "px", top: iy + 300 + "px" });
    add(name);

    // 테마 물건: 건물·기구·진열대 등 (바닥은 섬 그림에 이미 있다). 그림은 landmarks.js
    for (const it of isl.items || []) {
      const lm = window.BAB_LANDMARK(it);
      if (!lm) continue;
      const el = document.createElement("div");
      el.className = "lm lm-" + it.k;
      Object.assign(el.style, { left: ix + it.x - lm.ox + "px", top: iy + it.y - lm.oy + "px", width: lm.w + "px", height: lm.h + "px", zIndex: String(1000 + iy + it.y) });
      el.innerHTML = lm.svg;
      add(el);
    }

    // 거대 게시판: 아래 광장 한가운데
    const [gx, gy] = isl.board, board = document.createElement("button");
    board.type = "button"; board.className = "giant-board";
    board.setAttribute("aria-label", `${townLabel(t)} 게시판 열기`);
    Object.assign(board.style, { left: ix + gx - bCanvas / 2 + "px", top: iy + gy - (bb[3] / CANVAS) * bCanvas + "px", width: bCanvas + "px", zIndex: String(1000 + iy + gy) });
    board.innerHTML = `<img alt="" src="${asset("board")}" draggable="false">` +
      `<span class="hit" style="left:${bb[0] / 10.24}%;top:${bb[1] / 10.24}%;width:${(bb[2] - bb[0]) / 10.24}%;height:${(bb[3] - bb[1]) / 10.24}%"></span>` +
      `<span class="wlabel" style="top:${bb[1] / 10.24}%">📌 ${townLabel(t)} 게시판</span>`;
    board.onclick = () => openBoard(t);
    add(board);

    const ap = document.createElement("button");
    ap.type = "button"; ap.className = "airport"; ap.dataset.town = t;
    ap.setAttribute("aria-label", `${townLabel(t)} 공항: 다른 마을로 이사`);
    const [ax, ay] = apCenter(t);
    Object.assign(ap.style, { left: ax - AP.ox + "px", top: ay - AP.oy + "px", zIndex: String(1000 + Math.round(ay - 60)) });
    // 멀리서도 보이는 큰 간판 (게시판처럼 지도 크기 그대로)
    ap.innerHTML = airportSVG() + bigSign("✈", "공항", "air");
    ap.onclick = () => openAirport();
    add(ap);

    if (SHOP_AT[t]) {
      const [sx, sy] = SHOP_AT[t], sh = document.createElement("button");
      sh.type = "button"; sh.className = "shop"; sh.dataset.town = t;
      sh.setAttribute("aria-label", `${townLabel(t)} 상점: 밥알로 가구 사기`);
      Object.assign(sh.style, { left: ix + sx - SHOP.ox + "px", top: iy + sy - SHOP.oy + "px", zIndex: String(1000 + Math.round(iy + sy)) });
      sh.innerHTML = shopSVG() + bigSign("🛋", "상점", "shop");
      sh.onclick = () => openShop();
      add(sh);
    }
  }
  const houses = document.createElement("div"); houses.id = "houses"; world.append(houses);
  const ring = document.createElement("div"); ring.className = "drop-ring"; ring.hidden = true; ring.id = "drop-ring"; world.append(ring);
  const fl = document.createElement("div"); fl.id = "flight"; world.append(fl);
}

// 내 섬만 보이게 (비행 중엔 출발·도착 섬 둘 다)
let shownIsles = null;
function showIslands(towns) {
  shownIsles = new Set(towns);
  world.querySelectorAll("[data-isle]").forEach((el) => {
    const on = shownIsles.has(el.dataset.isle);
    el.style.display = on ? "" : "none";
    if (on && el.dataset.src && !el.getAttribute("src")) el.src = el.dataset.src;   // 처음 보일 때 그림을 불러온다
  });
}
function bigSign(icon, text, kind) {
  return `<span class="big-sign ${kind}" aria-hidden="true"><span class="bs-board"><i>${icon}</i>${text}</span><span class="bs-pole"></span></span>`;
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
  el.dataset.isle = town;
  Object.assign(el.style, { left: b.left + "px", top: b.top + "px", width: b.w + "px", zIndex: String(1000 + Math.round(b.wy)) });
  el.innerHTML = `<div class="hb"><img class="ext" alt="" src="${levelPath(lv.exterior)}" draggable="false" decoding="async">` +
    (interiorsOn ? `<img class="int" alt="" src="${levelPath(lv.interior)}" draggable="false" decoding="async"><div class="hb-furn"></div>` : "") + `</div>`;
  const furn = el.querySelector(".hb-furn");
  if (furn) for (const it of itemsFor(owner, level)) furn.append(itemEl(it, level, false));

  const who = mine ? "내 집" : `${owner.name}네 집`;
  const hit = document.createElement("button");
  hit.type = "button"; hit.className = "hit";
  hit.setAttribute("aria-label", `${who} · ${lv.level}단계 ${lv.name} ${mine ? "들어가기. 끌거나 방향키·조이스틱으로 옮기기" : "구경하기"}`);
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
  showIslands(shownIsles && flying ? shownIsles : [state.town]);
}
const myHouseEl = () => $("#houses .house-btn.mine");

function renderStatus() {
  $("#level-select").value = state.level;
  $("#here").innerHTML = `<img alt="" src="${asset(M.towns[state.town].icon)}"><span><small>지금 사는 곳</small>${townLabel(state.town)}</span>`;
  renderCoins(); renderIslandNames(); renderBottomBar();
}
function renderCoins() {
  $("#coin-n").textContent = state.coins.toLocaleString("ko-KR");
  $("#shop-coins").innerHTML = `<i aria-hidden="true">🍚</i><b>${state.coins.toLocaleString("ko-KR")}</b><span>밥알</span>`;
}

function renderLevelSelect() {
  const s = $("#level-select"); s.innerHTML = "";
  for (const l of LEVELS) s.add(new Option(`${l.level}단계 · ${l.name}`, l.level));
  s.value = state.level;
  s.onchange = () => {
    state.level = Number(s.value); save(); renderHouses(); renderStatus();
    if (house?.owner === "me") openHouse(state.level, "me");
    const [x, y] = myPos();
    if (!validSpot(state.town, state.level, x, y)) toast("집이 커져서 자리가 좁아요. 조이스틱이나 끌어서 넓은 곳으로 옮겨 주세요");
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

  $("#go-home").onclick = () => { const b = myBox(); flyCam(b.wx, b.wy - b.w * .3, Math.max(cutRange()[1] * 2.2, 0.7)); };
  $("#go-all").onclick = () => islandView();
}
const myBox = () => { const [x, y] = myPos(); return boxAt(state.level, state.town, x, y); };
function islandView() { const [ix, iy] = ISLANDS[state.town]; return flyCam(ix + ISL_W / 2, iy + ISL_H / 2, islandFit()); }

// 내 집 끌기: 집 바닥 접점을 손가락(마우스) 위치에 붙여 옮기고, 땅·이웃·게시판을 피해야 내려앉는다
let drag = null;
function beginHouseDrag(e) {
  if (driving) return;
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
    if (!cancel) toast("건물·게시판·공항이나 다른 집 위에는 앉을 수 없어요");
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

/* ---------- 조이스틱: 내 집을 몰고 다니기 ---------- */
const DRIVE = 760;   // 끝까지 밀었을 때 초당 이동 거리(지도 px)
let driving = false, joyFly = false;
function wireJoystick() {
  const pad = $("#joystick"), knob = pad.querySelector(".joy-knob");
  let pid = null, vec = [0, 0], last = 0;
  const read = (e) => {
    const r = pad.getBoundingClientRect(), reach = r.width * 0.3;
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > reach) { dx *= reach / d; dy *= reach / d; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    const m = Math.min(1, d / reach);
    vec = m < 0.15 ? [0, 0] : [(dx / reach), (dy / reach)];   // 가운데 살짝은 무시
  };
  const tick = (now) => {
    if (pid === null) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if ((vec[0] || vec[1]) && !flying && !house) driveHouse(vec[0], vec[1], dt);
    requestAnimationFrame(tick);
  };
  pad.addEventListener("pointerdown", (e) => {
    if (pid !== null || flying || house || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    pid = e.pointerId; try { pad.setPointerCapture(pid); } catch {}
    pad.classList.add("on"); read(e);
    startDrive();
    last = performance.now(); requestAnimationFrame(tick);
  });
  pad.addEventListener("pointermove", (e) => { if (e.pointerId === pid) read(e); });
  const end = (e) => {
    if (e.pointerId !== pid) return;
    pid = null; vec = [0, 0];
    pad.classList.remove("on"); knob.style.transform = "";
    stopDrive();
  };
  pad.addEventListener("pointerup", end);
  pad.addEventListener("pointercancel", end);
}
function myHouseCenter() { const b = myBox(); return [b.wx, b.wy - b.w * .3]; }
function startDrive() {
  if (drag) cancelHouseDrag();
  driving = true;
  $("#map-hint").classList.add("fade");
  const el = myHouseEl(); el?.classList.add("lifted");
  // 내 집이 화면 밖이면 먼저 그쪽으로 날아간다
  const r = vpRect(), [hx, hy] = myHouseCenter(), sx = cam.x + hx * cam.s, sy = cam.y + hy * cam.s;
  if (sx < 0 || sy < 0 || sx > r.width || sy > r.height) {
    joyFly = true;
    flyCam(hx, hy, Math.max(cam.s, islandFit() * 1.6), 450).then(() => (joyFly = false));
  } else camAnim++; // 진행 중이던 카메라 이동은 멈춘다
  showRing();
}
function stopDrive() {
  if (!driving) return;
  driving = false;
  $("#drop-ring").hidden = true;
  const el = myHouseEl(), [x, y] = myPos(), ok = validSpot(state.town, state.level, x, y);
  el?.classList.remove("lifted", "bad");
  state.pos[state.town] = [Math.round(x), Math.round(y)]; save();
  if (el) hop(el);
  if (!ok) toast("여기는 자리가 좁아요. 조금 더 넓은 땅으로 옮겨 주세요");
}
function driveHouse(ux, uy, dt) {
  const t = state.town, [x, y] = myPos(), dx = ux * DRIVE * dt, dy = uy * DRIVE * dt;
  const ok = (nx, ny) => validSpot(t, state.level, nx, ny);
  let to = null;
  if (ok(x + dx, y + dy)) to = [x + dx, y + dy];
  else if (Math.abs(dx) > 0.05 && ok(x + dx, y)) to = [x + dx, y];   // 막히면 벽을 따라 미끄러진다
  else if (Math.abs(dy) > 0.05 && ok(x, y + dy)) to = [x, y + dy];
  else if (!ok(x, y) && isLand(t, x + dx, y + dy, FREE)) to = [x + dx, y + dy]; // 집이 커져 끼었을 땐 빠져나올 수 있게
  if (!to) return;
  state.pos[t] = to;
  placeMyHouseEl(...to);
  myHouseEl()?.classList.toggle("bad", !ok(...to));
  showRing();
  followHouse();
}
function showRing() {
  const [x, y] = myPos(), [ix, iy] = ISLANDS[state.town], f = footprint(state.level, state.town, x, y), ring = $("#drop-ring");
  ring.hidden = false;
  ring.classList.toggle("bad", !validSpot(state.town, state.level, x, y));
  Object.assign(ring.style, { left: ix + f.cx - f.rx + "px", top: iy + f.cy - f.ry + "px", width: f.rx * 2 + "px", height: f.ry * 2 + "px" });
}
// 집이 화면 가운데 영역을 벗어나려 하면 지도가 따라온다
function followHouse() {
  if (joyFly) return;
  const r = vpRect(), [hx, hy] = myHouseCenter(), sx = cam.x + hx * cam.s, sy = cam.y + hy * cam.s;
  const mx = r.width * 0.3, my = r.height * 0.3;
  let vx = 0, vy = 0;
  if (sx < mx) vx = mx - sx; else if (sx > r.width - mx) vx = r.width - mx - sx;
  if (sy < my) vy = my - sy; else if (sy > r.height - my) vy = r.height - my - sy;
  if (vx || vy) { cam.x += vx; cam.y += vy; applyCam(); }
}

/* ---------- 공항 ---------- */
// 공항 그림: 아이소메트릭 좌표 (a = 오른쪽 위, b = 오른쪽 아래) → 상자 안 픽셀
const AP = { w: 420, h: 270, ox: 210, oy: 120 };
const isoP = (a, b, z = 0) => [AP.ox + a + b, AP.oy - 0.5 * a + 0.5 * b - z];
const apCenter = (t) => [ISLANDS[t][0] + apAt(t)[0], ISLANDS[t][1] + apAt(t)[1]];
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

/* ---------- 상점 건물 ---------- */
// 공항과 같은 아이소 좌표. (ox, oy) = 바닥 가운데
const SHOP = { w: 360, h: 300, ox: 180, oy: 210 };
function shopSVG() {
  const P = (a, b, z = 0) => [SHOP.ox + a + b, SHOP.oy - 0.5 * a + 0.5 * b - z];
  const face = (pts, fill, extra) => poly(pts, fill, extra);
  const box = (a0, a1, b0, b1, z0, h, top, left, right) =>
    face([P(a0, b0, z0), P(a0, b1, z0), P(a0, b1, z0 + h), P(a0, b0, z0 + h)], left) +
    face([P(a0, b1, z0), P(a1, b1, z0), P(a1, b1, z0 + h), P(a0, b1, z0 + h)], right) +
    face([P(a0, b0, z0 + h), P(a1, b0, z0 + h), P(a1, b1, z0 + h), P(a0, b1, z0 + h)], top);
  let s = `<svg viewBox="0 0 ${SHOP.w} ${SHOP.h}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">`;
  const c = P(0, 0);
  s += `<ellipse cx="${c[0]}" cy="${c[1] + 6}" rx="150" ry="70" fill="#2A211B" opacity=".12"/><g class="solid">`;
  s += face([P(-100, -72), P(100, -72), P(100, 72), P(-100, 72)], "#E9DCC3", 'stroke-width="1.5"');   // 앞마당 돌바닥
  s += box(-70, 70, -50, 50, 0, 78, "#F1DDBD", "#FFF3DE", "#F1DDBD");                                      // 벽
  // 진열창 · 문 (오른쪽 앞면 b=50), 옆 창 (왼쪽 앞면 a=-70)
  s += face([P(-58, 50, 14), P(-6, 50, 14), P(-6, 50, 52), P(-58, 50, 52)], "#8FD3F0", 'stroke-width="1.5"');
  s += face([P(-50, 50, 16), P(-16, 50, 16), P(-16, 50, 28), P(-50, 50, 28)], "#FF6B3D", 'stroke-width="1"');  // 창 안의 소파
  s += face([P(14, 50, 0), P(44, 50, 0), P(44, 50, 50), P(14, 50, 50)], "#B07A4C", 'stroke-width="1.5"');
  s += face([P(-70, -34, 22), P(-70, 22, 22), P(-70, 22, 56), P(-70, -34, 56)], "#8FD3F0", 'stroke-width="1.5"');
  // 줄무늬 차양 (오른쪽 앞면에서 바깥으로)
  for (let i = 0; i < 7; i++) {
    const a0 = -70 + i * 20, a1 = a0 + 20;
    s += face([P(a0, 50, 66), P(a1, 50, 66), P(a1, 72, 54), P(a0, 72, 54)], i % 2 ? "#FFFDF8" : "#FF6B3D", 'stroke-width="1.5"');
  }
  s += box(-80, 80, -60, 60, 78, 14, "#2FA36B", "#25875A", "#1E7049");                                   // 지붕
  // 문 앞 화분 둘
  for (const a of [4, 54]) s += box(a, a + 8, 58, 66, 0, 10, "#2FA36B", "#B07A4C", "#8C5B36");
  s += `</g></svg>`;
  return s;
}

/* ---------- 상점 · 내 가구 ---------- */
const placedCount = (id) => Object.values(state.rooms).reduce((n, items) => n + items.filter((x) => x.id === id).length, 0);
const ownedCount = (id) => state.inv[id] || 0;
const availCount = (id) => ownedCount(id) - placedCount(id);
// 처음 쓰는 사람 · 상점 이전에 꾸민 방: 이미 놓은 가구는 가진 것으로 친다
function migrateInventory() {
  if (!state.inv) state.inv = { ...STARTER_KIT };
  for (const a of M.assets.filter((x) => x.group === "furniture")) state.inv[a.id] = Math.max(ownedCount(a.id), placedCount(a.id));
  if (typeof state.coins !== "number") state.coins = COIN_START;
  state.comments ||= {}; state.coupons ||= [];
  save();
}
function furnThumb(id, W, H) {
  const [x0, y0, x1, y1] = L.furniture[id], bw = x1 - x0, bh = y1 - y0, k = Math.min(W / bw, H / bh);
  return `<div class="thumb" style="width:${W}px;height:${H}px"><img alt="" src="${asset(id)}" style="width:${CANVAS * k}px;left:${-x0 * k + (W - bw * k) / 2}px;top:${-y0 * k + (H - bh * k) / 2}px"></div>`;
}
function openShop(focus) {
  if (flying) return;
  renderShop(focus);
  if (!$("#shop-dlg").open) $("#shop-dlg").showModal();
}
function renderShop(focus) {
  renderCoins();
  const grid = $("#shop-items"); grid.innerHTML = "";
  const items = M.assets.filter((x) => x.group === "furniture").sort((a, b) => PRICES[a.id] - PRICES[b.id]);
  for (const a of items) {
    const price = PRICES[a.id], own = ownedCount(a.id), can = state.coins >= price;
    const card = document.createElement("article");
    card.className = "shop-card" + (focus === a.id ? " focus" : "");
    card.innerHTML = furnThumb(a.id, 96, 80) + `<h3>${escapeHtml(a.label)}</h3>` +
      `<p class="own">${own ? `가진 것 ${own}개${placedCount(a.id) ? ` · 방에 ${placedCount(a.id)}개` : ""}` : "아직 없음"}</p>`;
    const b = document.createElement("button");
    b.type = "button"; b.className = "buy";
    b.innerHTML = can ? `<i aria-hidden="true">🍚</i> ${price} 사기` : `🍚 ${price} · 밥알 부족`;
    b.disabled = !can;
    b.setAttribute("aria-label", `${a.label} 밥알 ${price}개로 사기`);
    b.onclick = () => {
      if (state.coins < price) return;
      state.coins -= price; state.inv[a.id] = own + 1; save();
      renderShop(a.id); renderPalette(); renderCoins();
      const c = $("#shop-items .shop-card.focus"); if (c) { c.classList.remove("bought"); void c.offsetWidth; c.classList.add("bought"); }
      toast(`${a.label} 샀어요! 내 집에서 놓아 보세요`);
    };
    card.append(b);
    grid.append(card);
  }
  if (focus) $("#shop-items .shop-card.focus")?.scrollIntoView({ block: "nearest" });
}

function openAirport() {
  if (flying) return;
  const here = state.town;
  $("#air-title").textContent = `${townLabel(here)} 공항`;
  $("#air-sub").textContent = "다른 마을은 비행기로만 갈 수 있어요. 집을 통째로 싣고 이사해요.";
  const list = $("#flights"); list.innerHTML = "";
  Object.keys(M.towns).forEach((t, i) => {
    const row = document.createElement("div");
    row.className = "fids-row"; row.setAttribute("role", "row");
    const isHere = t === here;
    row.innerHTML = `<span class="code" role="cell">BZ ${101 + i * 7}</span>` +
      `<span class="dest" role="cell"><img alt="" src="${asset(M.towns[t].icon)}">${townLabel(t)}</span>` +
      `<span class="st${isHere ? " now" : ""}" role="cell">${isHere ? "현재 위치" : "탑승 가능"}</span>`;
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
  showIslands([from, dest]);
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
  flying = false;
  renderHouses(); renderStatus(); hop(myHouseEl()); applyCam();
  toast(`${townLabel(dest)}에 도착했어요! 조이스틱이나 끌어서 자리를 잡아 보세요`);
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
    if (!mine && e.ing?.length) it.querySelector(".body").append(bmartButton(e.ing, e.menu, true));
    dayBox.querySelector(".meals").append(it);
  }
}

/* ---------- 하단 바 ---------- */
// 지금 보고 있는 마을 = 내 마을 (이웃 집 안이면 그 집 마을)
const viewedTown = () => (house && house.owner !== "me" ? house.owner.town : state.town);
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
    map: () => { if (house) closeHouse(); else islandView(); },
    board: () => openBoard(viewedTown()),
    write: () => openUpload(false),
    home: () => { if (house?.owner === "me") { window.scrollTo({ top: 0, behavior: REDUCED ? "auto" : "smooth" }); return; } if (house) closeHouse(); openHouse(state.level, "me"); },
    air: () => openAirport(),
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
  const all = M.assets.filter((x) => x.group === "furniture");
  const owned = all.filter((a) => ownedCount(a.id) > 0), rest = all.filter((a) => ownedCount(a.id) === 0);
  for (const a of [...owned, ...rest]) {
    const own = ownedCount(a.id), left = own - placedCount(a.id);
    const b = document.createElement("button");
    b.type = "button"; b.className = "pal" + (own ? "" : " locked") + (own && left <= 0 ? " used" : "");
    b.innerHTML = furnThumb(a.id, 56, 48) + `<span class="pal-name">${a.label}</span>` +
      (own ? `<span class="pal-n">${left > 0 ? `${left}개 남음` : "다 놓음"}</span>` : `<span class="pal-n lock">🛋 상점</span>`);
    b.setAttribute("aria-label", own ? `${a.label} 놓기, ${left}개 남음` : `${a.label}: 상점에서 사기`);
    b.onclick = () => addItem(a.id);
    pal.append(b);
  }
}
function addItem(id) {
  if (!house || house.owner !== "me") return;
  if (availCount(id) <= 0) {
    toast(ownedCount(id) ? `가진 ${byId[id].label}은(는) 다 놓았어요. 하나 더 사 올까요?` : `${byId[id].label}은(는) 상점에서 살 수 있어요`);
    return openShop(id);
  }
  if ($("#stage").dataset.mode !== "interior") setMode("interior");
  const items = roomItems();
  // 새 가구가 겹치지 않게 놓을 자리를 조금씩 돌려 가며 고른다
  const OFF = [[0, 0], [-0.13, 0.04], [0.13, 0.04], [-0.07, -0.05], [0.08, -0.06], [0, 0.08], [-0.16, -0.02], [0.16, -0.02]];
  const [ox, oy] = RUG.has(id) ? [0, 0] : OFF[items.length % OFF.length];
  const it = { uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), id, ...placeFor(id, ox, oy, house.level), flip: false };
  items.push(it); save();
  select(it.uid); renderPalette();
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
  const posts = [...state.posts.filter((p) => p.town === t), ...SAMPLE_POSTS[t].map((p, i) => ({ ...p, id: `${t}-${i}` }))];
  for (const p of posts) list.append(postEl(p, t));
}
// 이웃이 남긴 한마디 (데모): 글마다 같은 씨앗으로 늘 같은 말 1~2개
function seededCheers(p, t) {
  const rnd = seeded(hashStr(String(p.id))), names = neighborsOf(t).map((n) => n.name).filter((n) => n !== p.author);
  return Array.from({ length: 1 + Math.floor(rnd() * 2) }, () =>
    ({ by: names[Math.floor(rnd() * names.length)], text: CHEERS[Math.floor(rnd() * CHEERS.length)] }));
}
function postEl(p, t) {
  const el = document.createElement("article"); el.className = "post";
  const ph = p.photo ? `<div class="ph" style="background-image:url(${p.photo})"></div>` : `<div class="ph">${p.emoji || "🍚"}</div>`;
  el.innerHTML = `${ph}<div class="post-body"><h3>${escapeHtml(p.menu)}</h3>` +
    `<div class="meta">${escapeHtml(p.author)}${p.author === "나" ? " (나)" : " · 이웃"}${p.memo ? ` · “${escapeHtml(p.memo)}”` : ""}</div>` +
    (p.ing ? `<div class="ing">재료 · ${p.ing.map(escapeHtml).join(", ")}</div>` : "") +
    `<div class="reacts" role="group" aria-label="스티커 반응"></div>` +
    `<div class="cheers"><ul class="cheer-list" aria-label="한마디"></ul>` +
    `<button type="button" class="cheer-open" aria-expanded="false">💬 한마디 남기기</button><div class="cheer-chips" hidden></div></div></div>`;

  // 스티커: 누르면 톡 튀고, 스티커가 흩날리고, 한마디가 말풍선으로 뜬다
  const row = el.querySelector(".reacts");
  for (const r of REACTIONS()) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "react";
    const paint = () => {
      const on = !!state.reacted[p.id]?.[r.id];
      b.setAttribute("aria-pressed", String(on));
      const n = baseCount(p.id, r.id) + (on ? 1 : 0);
      b.innerHTML = `<img alt="" src="${asset(r.id)}"><span class="lbl">${r.label}</span><span class="n">${n}</span>`;
      b.setAttribute("aria-label", `${r.label} ${n}`);
    };
    paint();
    b.onclick = () => {
      const on = !state.reacted[p.id]?.[r.id];
      (state.reacted[p.id] ||= {})[r.id] = on; save(); paint();
      if (on) stickerPop(b, r.id);
    };
    row.append(b);
  }

  // 한마디: 칭찬인 척 놀리는 말 고르기
  const ul = el.querySelector(".cheer-list"), open = el.querySelector(".cheer-open"), chips = el.querySelector(".cheer-chips");
  const paintCheers = () => {
    const all = [...seededCheers(p, t), ...(state.comments[p.id] || [])];
    ul.innerHTML = all.map((c) => `<li class="${c.by === "나" ? "me" : ""}"><b>${escapeHtml(c.by)}</b>${escapeHtml(c.text)}</li>`).join("");
  };
  const paintChips = () => {
    const pick = [...CHEERS].sort(() => Math.random() - .5).slice(0, 5);
    chips.innerHTML = "";
    for (const text of pick) {
      const c = document.createElement("button");
      c.type = "button"; c.className = "chip"; c.textContent = text;
      c.onclick = () => {
        (state.comments[p.id] ||= []).push({ by: "나", text, at: Date.now() }); save();
        paintCheers(); chips.hidden = true; open.setAttribute("aria-expanded", "false");
        const li = ul.lastElementChild; li?.classList.add("new");
      };
      chips.append(c);
    }
    const more = document.createElement("button");
    more.type = "button"; more.className = "chip more"; more.textContent = "🔀 다른 말";
    more.onclick = paintChips;
    chips.append(more);
  };
  open.onclick = () => {
    const show = chips.hidden; chips.hidden = !show; open.setAttribute("aria-expanded", String(show));
    if (show) paintChips();
  };
  paintCheers();

  // B마트: 재료 담기는 따로, 크게
  if (p.ing?.length) el.append(bmartButton(p.ing, p.menu));
  return el;
}
function bmartButton(ing, menu, small = false) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "bmart" + (small ? " small" : "");
  b.setAttribute("aria-label", `${menu} 재료 ${ing.length}가지 B마트 장바구니에 담기`);
  b.innerHTML = `<span class="bm-logo">B마트</span><span class="bm-text"><b>${small ? "재료 담기" : "이 재료 한 번에 담기"}</b>` +
    (small ? "" : `<small>${ing.map(escapeHtml).join(" · ")}</small>`) + `</span><span class="bm-go" aria-hidden="true">🛒</span>`;
  b.onclick = () => {
    b.classList.add("done");
    b.querySelector(".bm-text b").textContent = small ? "담았어요 ✓" : `장바구니에 ${ing.length}개 담았어요 ✓`;
    toast(`🛒 B마트 장바구니에 ${ing.join(", ")} 담았어요 (연동 예정)`);
  };
  return b;
}
function stickerPop(btn, id) {
  const lines = STICKER_LINES[id] || ["좋아요!"], line = lines[Math.floor(Math.random() * lines.length)];
  btn.classList.remove("pop"); void btn.offsetWidth; btn.classList.add("pop");
  const say = document.createElement("span"); say.className = "say"; say.textContent = line; btn.append(say);
  setTimeout(() => say.remove(), 1900);
  if (REDUCED) return;
  for (let i = 0; i < 7; i++) {
    const im = document.createElement("img"); im.className = "spark"; im.alt = ""; im.src = asset(id);
    const ang = -Math.PI / 2 + (i - 3) * .42, d = 40 + Math.random() * 30;
    im.style.setProperty("--dx", Math.cos(ang) * d + "px"); im.style.setProperty("--dy", Math.sin(ang) * d + "px");
    im.style.setProperty("--r", Math.random() * 90 - 45 + "deg");
    btn.append(im); setTimeout(() => im.remove(), 800);
  }
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

let pendingPhoto = null;
function setPhoto(src) {
  pendingPhoto = src;
  $("#photo-preview").hidden = !src; if (src) $("#photo-preview").src = src;
  $("#ph-empty").hidden = !!src; $("#ph-change").hidden = !src;
  $("#photo-drop").classList.toggle("has", !!src);
  $("#upload-go").classList.toggle("ready", !!src);
  $("#upload-go-sub").textContent = src ? "오늘 먹은 한 끼를 기록하면 바로 발급돼요" : "먼저 밥 사진을 넣어 주세요 📷";
}
function openUpload(first) {
  $("#onboarding-img").src = asset("onboarding_first");
  $("#upload-title").textContent = first ? "첫 밥일지를 써요" : "오늘의 밥일지 쓰기";
  $("#menu-name").value = ""; $("#menu-ing").value = ""; $("#menu-memo").value = ""; $("#photo").value = ""; setPhoto(null);
  const h = new Date().getHours(); // 지금 시간에 맞는 끼니를 미리 골라 둔다
  const meal = h < 10 ? "아침" : h < 15 ? "점심" : h < 21 ? "저녁" : "야식";
  document.querySelector(`#upload-dlg input[name=meal][value="${meal}"]`).checked = true;
  $("#upload-dlg").showModal();
}
$("#photo").addEventListener("change", (e) => {
  const f = e.target.files[0]; if (!f) return;
  const img = new Image();
  img.onload = () => { // 저장 공간을 아끼려고 줄여 둔다 (보상 화면에 크게 보일 만큼)
    const c = document.createElement("canvas"), s = Math.min(1, 480 / Math.max(img.width, img.height));
    c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    setPhoto(c.toDataURL("image/jpeg", 0.8)); URL.revokeObjectURL(img.src);
  };
  img.src = URL.createObjectURL(f);
});
$("#upload-go").onclick = () => {
  if (!pendingPhoto) {
    const d = $("#photo-drop"); d.classList.remove("shake"); void d.offsetWidth; d.classList.add("shake");
    return toast("먼저 오늘 먹은 밥 사진을 넣어 주세요 📷");
  }
  const menu = $("#menu-name").value.trim() || "오늘의 한 끼";
  const ing = $("#menu-ing").value.split(/[,，]/).map((x) => x.trim()).filter(Boolean);
  const meal = document.querySelector("#upload-dlg input[name=meal]:checked")?.value || "";
  const now = Date.now(), today = dayStart(now);
  const firstToday = !state.posts.some((p) => dayStart(p.at || 0) === today);
  const post = { id: "me-" + now, at: now, town: state.town, author: "나", menu, meal, memo: $("#menu-memo").value.trim(),
    ing: ing.length ? ing : undefined, photo: pendingPhoto, emoji: "🍚" };
  state.posts.unshift(post);
  const earned = COIN_PER_LOG + (firstToday ? COIN_FIRST_TODAY : 0);
  state.coins += earned; state.coupons.push({ pct: COUPON_PCT, at: now });
  state.onboarded = true; save();
  $("#upload-dlg").close();
  if ($("#board-dlg").open) renderPosts();
  if (house?.owner === "me") renderProfile();
  renderCoins();
  showReward(post, earned, firstToday);
};
// 오늘까지 며칠 연속으로 썼는지
function streakDays() {
  const days = new Set(state.posts.map((p) => dayStart(p.at || 0)));
  let n = 0, d = dayStart(Date.now());
  while (days.has(d)) { n++; d = dayStart(d - DAY / 2); }
  return n;
}
function showReward(post, earned, firstToday) {
  $("#reward-photo").src = post.photo; $("#reward-photo").alt = `${post.menu} 사진`;
  $("#reward-title").textContent = `${post.menu} 기록 완료`;
  $("#reward-sub").textContent = `내 요리일기와 ${townLabel(post.town)} 게시판에 올라갔어요. 이웃 반응을 기다려 봐요!`;
  $("#rw-coin").textContent = `밥알 +${earned}`;
  $("#rw-coin-sub").textContent = firstToday ? `기본 ${COIN_PER_LOG} + 오늘 첫 기록 보너스 ${COIN_FIRST_TODAY}` : `기본 ${COIN_PER_LOG} (첫 기록 보너스는 내일 또!)`;
  const st = streakDays();
  $("#rw-streak").textContent = `${st}일 연속 기록`;
  $("#rw-streak-sub").textContent = st >= 2 ? `대단해요! 내일 쓰면 ${st + 1}일째` : "내일도 쓰면 연속 기록이 시작돼요";
  $("#coupon-img").src = asset("coupon");
  $("#coupon-amount").textContent = `${COUPON_PCT}% 할인`;
  $("#rw-total").textContent = state.coins.toLocaleString("ko-KR");
  const cf = $("#confetti"); cf.innerHTML = "";
  if (!REDUCED) for (let i = 0; i < 26; i++) {
    const c = document.createElement("i");
    c.style.left = Math.random() * 100 + "%"; c.style.animationDelay = Math.random() * .5 + "s";
    c.style.background = ["#FF6B3D", "#FFC93C", "#2FA36B", "#4C8DF6", "#2AC1BC"][i % 5];
    c.style.setProperty("--r", Math.random() * 720 - 360 + "deg");
    cf.append(c);
  }
  $("#reward-dlg").showModal();
}

/* ---------- 연결 ---------- */
function wire() {
  $("#app-icon").src = asset("app_icon");
  $("#coin-chip").onclick = () => openShop();
  $("#palette-shop").onclick = () => openShop();
  $("#reward-shop").onclick = () => { $("#reward-dlg").close(); openShop(); };
  $("#shop-home").onclick = () => {
    $("#shop-dlg").close();
    if (house?.owner === "me") { setMode("interior"); return; }
    if (house) closeHouse();
    openHouse(state.level, "me");
  };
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
  $("#remove").onclick = () => { const items = roomItems(); const i = items.findIndex((x) => x.uid === selectedUid); if (i >= 0) { items.splice(i, 1); save(); select(null); renderPalette(); } };
  // confirm() 대신 두 번 누르기로 확인 (artifact 같은 샌드박스에서는 confirm 이 막힌다)
  $("#clear").onclick = (e) => {
    const b = e.currentTarget;
    if (!house) return;
    if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "한 번 더 누르면 비워요"; setTimeout(() => { delete b.dataset.armed; b.textContent = "방 비우기"; }, 2500); return; }
    delete b.dataset.armed; b.textContent = "방 비우기";
    state.rooms[house.level] = []; save(); select(null); renderPalette();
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
  migrateInventory();
  prepGeometry(); buildNeighbors(); placeShops();
  wire(); renderWorld(); renderLevelSelect(); renderPalette(); renderHouses(); renderStatus();
  wireCamera(); wireJoystick();
  const tick = () => window.BAB_LANDMARK_TICK(world); tick(); setInterval(tick, 1000);   // 전자레인지·타이머 10분 카운트다운
  const [ix, iy] = ISLANDS[state.town];
  centerOn(ix + ISL_W / 2, iy + ISL_H / 2, islandFit()); // 처음엔 내 집이 있는 섬 전체 (다른 섬은 공항으로)
  if (!state.onboarded) openUpload(true);
})();
