"""큰 섬 만들기: 섬 하나 = 9600×5760 지도 픽셀. 섬마다 땅 전체를 마을 성격에 맞는 테마로 꾸민다.
결과는 assets_gen/ 의 PNG 와 islands.js.
사용법: python3 scripts/build_islands.py  (babzip_app 폴더에서, build_layout.py 다음에 실행)
필요: Pillow, numpy, scipy

테마 (THEMES)
- dorm(기숙사 마을) = campus: 고려대학교 세종캠퍼스. scripts/data/ku_sejong_osm.json(OpenStreetMap)의
  실제 건물 모양·길·운동장·저수지를 그대로 옮긴다. 가운데 언덕 마을 그림은 쓰지 않는다.
- 10min(10분 식사 마을) = store: 섬 전체가 편의점. 타일 바닥 + 진열대·음료 냉장고·계산대 + 거대 전자레인지·10분 타이머.
- workout(운동 마을) = gym: 섬 전체가 헬스장. 고무 매트 + 트랙 길 + 운동 기구 (지나갈 수 있다).
- home(집밥 골목 마을) = apt: 섬 전체가 아파트 단지. 회색 보도블록(잔디 없음) + 아파트 동 + 놀이터 + 주차장.
- 가벼운 식사 마을(diet)은 뺐다.

- 원본 에셋(assets/)은 고치지 않는다. 언덕 마을 그림은 원본 지도에서 부지(모래 마름모)만 바닥으로 덮은 사본이다.
- 바닥 그림은 1/3 해상도로 그리고 화면에서 3배로 늘린다.
- land: 이웃 집을 지을 칸(16px) 비트맵. 길·광장·공항·게시판·건물·기구 자리를 뺀 곳 (나무는 app.js 에서 피한다).
- free: 내 집이 지나가고 앉을 수 있는 칸. 건물(언덕 마을 BUILDINGS, block 인 랜드마크·캠퍼스 건물)·공항·거대 게시판만 뺀 곳.
- 건물·기구 그림은 landmarks.js 가 그린다. 여기서는 자리(items)만 정한다.
"""
import base64, json, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
A, OUT = ROOT / "assets", ROOT / "assets_gen"
OUT.mkdir(exist_ok=True)
manifest = json.loads((A / "asset-manifest.json").read_text(encoding="utf-8"))
by_id = {a["id"]: a for a in manifest["assets"]}
layout = json.loads((ROOT / "layout.js").read_text(encoding="utf-8").split("=", 1)[1].rstrip().rstrip(";"))

THEMES = {"dorm": "campus", "10min": "store", "workout": "gym", "home": "apt"}
TOWNS = [t for t in manifest["towns"] if t in THEMES]

S = 3                                  # 바닥 그림 축소 배율
IW, IH = 9600, 5760                    # 섬 하나의 지도 픽셀 크기
CX, CY, RX, RY = 4800, 2600, 4560, 2280  # 섬 윗면(아이소 둥근 마름모)
CLIFF = 240                            # 절벽 높이
PL = (4032, 800)                       # 언덕 마을(원본 지도 1536×1024) 왼쪽 위. 16의 배수 → land 칸이 맞는다
PLAZA = (4800, 2300, 420, 210)         # 광장 (cx, cy, rx, ry)
AIRPORT = (7600, 2450)                 # 공항 중심 (app.js 의 공항 그림과 같은 아이소 좌표)
SPAWN = (5650, 2150)                   # 처음 온 내 집이 앉는 자리(비워 둔다)
BOARD_R = (495, 255)                   # 거대 게시판 자리 타원 반지름
CELL = 16
ROAD_W = 70
# 언덕 마을 그림(1536×1024) 속 건물 자리 (x0, y0, x1, y1). 눈으로 잡은 값. 내 집은 이 건물들을 못 지나간다
BUILDINGS = {
    "10min": [(700, 30, 835, 260), (145, 205, 390, 420), (1170, 195, 1390, 400), (705, 420, 830, 540)],  # 시계탑, 편의점, 버거 가게, 게시판
    "workout": [(705, 30, 835, 135), (710, 380, 825, 510)],       # 쉼터, 게시판
    "home": [(345, 110, 530, 300), (250, 235, 375, 350), (65, 300, 260, 480), (800, 80, 925, 200),
             (1030, 145, 1195, 295), (1285, 270, 1480, 430), (1230, 445, 1465, 640), (700, 395, 830, 540)],  # 한옥들, 대문, 초록 지붕 집, 빨간 지붕 집, 정자, 게시판
}

def iso_route(p, q):
    """p→q 를 아이소 방향 (2,1)·(2,-1) 두 토막으로 잇는다"""
    dx, dy = q[0] - p[0], q[1] - p[1]
    a = (dx / 2 + dy) / 2; b = (dx / 2 - dy) / 2
    m = (p[0] + 2 * a, p[1] + a)
    return [p, m, q]

ROADS = [
    iso_route((5220, 2300), (7420, 2470)),          # 광장 → 공항
    [(4380, 2300), (2600, 1410)],                   # 광장 → 북서
    [(4800, 2510), (3000, 3410)],                   # 광장 → 남서
    [(4800, 2510), (6200, 3210)],                   # 광장 → 남동
    [(4800, 2090), (4800, 1840)],                   # 광장 → 언덕 아래
]

# ---------- 고려대 세종캠퍼스 (OpenStreetMap) ----------
OSM = json.loads((ROOT / "scripts/data/ku_sejong_osm.json").read_text(encoding="utf-8"))
LAT0, LON0 = 36.6105, 127.28732        # 캠퍼스 가운데 → 섬 (CAMPUS_AT)
CAMPUS_AT = (4800, 2560)
KX = 7.4                               # 지도 px / m (동서). 남북은 아이소라 절반
MX, MY = 111320 * math.cos(math.radians(LAT0)), 110950
def geo(lat, lon):
    """위경도 → 섬 좌표 (북쪽이 화면 위, 남북은 절반으로 눌린다)"""
    return CAMPUS_AT[0] + (lon - LON0) * MX * KX, CAMPUS_AT[1] - (lat - LAT0) * MY * KX / 2
CAMPUS_PLAZA = geo(36.60995, 127.2860)  # 중앙광장: 과학기술1관 · 학술정보원 · 농심국제관 사이 잔디
CAMPUS_AIRPORT = geo(36.6129, 127.29095)  # 캠퍼스 북쪽 빈 땅
LEVEL_PX = 34                          # 건물 한 층 높이 (지도 px)
CAMPUS_LEVELS = {"체육과학관": 2, "학생회관": 3, "학군단": 2, "가속기ICT융합관": 4, "산학협력관": 4, "문화스포츠관": 3, "고고환경연구원": 2}
CAMPUS_STYLE = {"석원경상관": "stone", "행정관": "stone", "학술정보원": "brick", "자유관": "cream", "정의관": "cream", "진리관": "cream", "미래관": "cream"}

rng_master = np.random.default_rng(7)

def value_noise(h, w, scale, rng):
    g = rng.random((h // scale + 3, w // scale + 3))
    z = ndimage.zoom(g, scale, order=3)[:h, :w]
    return (z - z.min()) / (np.ptp(z) + 1e-9)

def mix(c1, c2, t):
    t = np.clip(t, 0, 1)[..., None]
    return c1 * (1 - t) + c2 * t

def palette_from_map(arr):
    r, g, b, al = [arr[..., i].astype(int) for i in range(4)]
    grass = (al > 220) & (g > b + 35) & (g > r - 20) & (g > 90)
    px = arr[grass][:, :3].astype(float)
    lum = px @ [0.3, 0.59, 0.11]
    q = lambda lo, hi: np.median(px[(lum >= np.percentile(lum, lo)) & (lum <= np.percentile(lum, hi))], axis=0)
    return {"dark": q(5, 20), "mid": q(40, 60), "light": q(80, 95)}

def path_color(arr, bd):
    x, y = bd["cx"], bd["cy"]
    reg = arr[y - 10:y + 120, x - 200:x + 200].reshape(-1, 4).astype(int)
    r, g, b, al = reg.T
    m = (al > 220) & (r > 200) & (g > 160) & (b > 120) & (r - b < 90)
    return np.median(reg[m][:, :3], axis=0) if m.sum() > 50 else np.array([230, 200, 165.])

def grass_texture(h, w, pal, rng):
    n1 = value_noise(h, w, 60, rng); n2 = value_noise(h, w, 9, rng)
    t = 0.45 * n1 + 0.55 * n2
    img = np.where((t < 0.25)[..., None], mix(pal["dark"] * 0.5 + pal["mid"] * 0.5, pal["mid"], t / 0.25),
                   mix(pal["mid"], pal["light"], (t - 0.25) / 0.75 * 0.85))
    img = img * (0.98 + 0.04 * rng.random((h, w)))[..., None]
    return img

# ---------- 나무 스프라이트 ----------
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16

def tree_sprite(kind, seed):
    rng = np.random.default_rng(seed)
    w, h = 50, 62
    img = np.zeros((h, w, 4), np.uint8)
    yy, xx = np.mgrid[0:h, 0:w]
    # 땅 그림자
    sh = ((xx - 25) / 17) ** 2 + ((yy - 57) / 4.5) ** 2 <= 1
    img[sh] = (40, 60, 30, 70)
    # 줄기
    trunk = (abs(xx - 25) <= 3) & (yy >= 36) & (yy <= 57)
    img[trunk] = (128, 84, 52, 255)
    img[(abs(xx - 25) == 3) & (yy >= 36) & (yy <= 57)] = (82, 52, 34, 255)
    img[(yy == 57) & (abs(xx - 25) <= 3)] = (82, 52, 34, 255)
    pals = {
        "round": [(46, 98, 52), (72, 140, 62), (110, 176, 74), (168, 214, 104)],
        "round2": [(52, 104, 46), (86, 150, 58), (132, 186, 70), (190, 222, 112)],
        "blossom": [(176, 92, 120), (226, 140, 168), (246, 182, 204), (255, 226, 236)],
        "fruit": [(46, 98, 52), (72, 140, 62), (110, 176, 74), (168, 214, 104)],
        "pine": [(30, 74, 58), (44, 104, 74), (70, 138, 88), (120, 180, 112)],
    }[kind]
    outline = np.array(pals[0]) * 0.55
    if kind == "pine":
        mask = np.zeros((h, w), bool); shade = np.zeros((h, w))
        for (top, bot, half) in [(4, 22, 10), (13, 33, 15), (22, 45, 19)]:
            t = (yy - top) / (bot - top)
            m = (yy >= top) & (yy <= bot) & (abs(xx - 25) <= t * half)
            mask |= m
        shade = 0.85 - (xx - 25) / 26 - (yy - 4) / 90
    else:
        circles = [(25, 22, 15), (15, 28, 11), (35, 28, 11), (25, 33, 12), (19, 16, 9), (31, 17, 9)]
        circles = [(cx + rng.integers(-1, 2), cy + rng.integers(-1, 2), r) for cx, cy, r in circles]
        best = np.full((h, w), -1.0); shade = np.zeros((h, w))
        L = np.array([-0.5, -0.75, 0.6]); L /= np.linalg.norm(L)
        for cx, cy, r in circles:
            d2 = (xx - cx) ** 2 + (yy - cy) ** 2
            inside = d2 <= r * r
            z = np.sqrt(np.clip(r * r - d2, 0, None)) / r
            score = z * r + cy * 0.3
            upd = inside & (score > best)
            nx, ny = (xx - cx) / r, (yy - cy) / r
            s = nx * L[0] + ny * L[1] + z * L[2]
            shade[upd] = s[upd]; best[upd] = score[upd]
        mask = best >= 0
    lvl = np.clip(shade * 3.2 + 0.9 + (BAYER[yy % 4, xx % 4] - 0.5) * 0.7, 0, 3).astype(int)
    cols = np.array(pals, float)
    img[mask, :3] = cols[lvl[mask]]; img[mask, 3] = 255
    edge = mask & ~ndimage.binary_erosion(mask)
    img[edge, :3] = outline
    if kind in ("blossom", "fruit"):
        dots = mask & ~edge & (rng.random((h, w)) < (0.05 if kind == "blossom" else 0.03))
        img[dots, :3] = (255, 248, 250) if kind == "blossom" else (240, 120, 50)
    return Image.fromarray(img)

TREE_KINDS = ["round", "round2", "pine", "blossom", "fruit"]
for i, k in enumerate(TREE_KINDS):
    tree_sprite(k, 100 + i).save(OUT / f"tree_{k}.png", optimize=True)
# 테마별 나무: 편의점·헬스장은 나무 없음, 아파트는 가로수 조금, 캠퍼스는 숲·잔디밭·가장자리
TOWN_TREES = {"dorm": ["round", "round2", "blossom", "pine"], "home": ["round", "blossom", "round2", "blossom"]}
TREE_COUNT = {"dorm": (110, 0), "home": (70, 0), "10min": (0, 0), "workout": (0, 0)}   # (가장자리, 안쪽 숲)

# ---------- 섬 공통 격자 ----------
H3, W3 = IH // S, IW // S
yy, xx = np.mgrid[0:H3, 0:W3]
wx, wy = xx * S + S / 2, yy * S + S / 2
AA, BB = wx / 2 - wy, wx / 2 + wy          # 아이소 좌표 (a = 오른쪽 위, b = 오른쪽 아래)
th = np.arctan2((wy - CY) / RY, (wx - CX) / RX)

def shape_value(seed):
    rng = np.random.default_rng(seed)
    noise = np.zeros_like(th)
    for k, amp in [(3, .035), (5, .025), (9, .015), (15, .008)]:
        noise += amp * np.sin(k * th + rng.random() * 6.28)
    f = (np.abs(wx - CX) / RX) ** 1.6 + (np.abs(wy - CY) / RY) ** 1.6
    return f / (1 + noise)

def draw_poly_mask(poly_pts, scale=S):
    m = Image.new("L", (W3, H3), 0)
    ImageDraw.Draw(m).polygon([(x / scale, y / scale) for x, y in poly_pts], fill=255)
    return np.asarray(m) > 0

def road_mask(roads, width):
    m = Image.new("L", (W3, H3), 0); d = ImageDraw.Draw(m)
    for pts in roads:
        q = [(x / S, y / S) for x, y in pts]
        d.line(q, fill=255, width=int(width / S), joint="curve")
        for x, y in q: d.ellipse([x - width / S / 2, y - width / S / 4, x + width / S / 2, y + width / S / 4], fill=255)
    return np.asarray(m) > 0

def iso_ellipse(cx, cy, rx, ry):
    return ((wx - cx) / rx) ** 2 + ((wy - cy) / ry) ** 2 <= 1

def airport_mask(ap, pad):
    a0, a1, b0, b1 = -110 - pad, 110 + pad, -70 - pad, 70 + pad
    P = lambda a, b: (ap[0] + a + b, ap[1] - 0.5 * a + 0.5 * b)
    return draw_poly_mask([P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)])

def grass_ground(arr):
    """그림 속 잔디 바닥(밝고 매끈한 연두). 덤불·나무의 밝은 부분은 둘레가 진한 초록이라 뺀다"""
    r, g, b, al = [arr[..., i].astype(int) for i in range(4)]
    grass = (al > 200) & (g > 145) & (g - b > 90) & (np.abs(r - g) < 40)
    dark = (al > 200) & (g < 140) & (g - b > 35) & (g >= r - 10)
    sm = ndimage.binary_opening(ndimage.uniform_filter(grass.astype(float), 7) > 0.5, iterations=2)
    lab, _ = ndimage.label(sm)
    keep = np.zeros_like(sm)
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        s0, s1 = slice(max(0, sl[0].start - 8), sl[0].stop + 8), slice(max(0, sl[1].start - 8), sl[1].stop + 8)
        m = lab[s0, s1] == i
        if m.sum() < 300: continue
        ring = ndimage.binary_dilation(m, iterations=6) & ~m
        if dark[s0, s1][ring].mean() < 0.35: keep[s0, s1] |= m
    return ndimage.binary_dilation(keep, iterations=2) & (grass | ((al > 200) & (g > 120) & (g - b > 60)))

def center_map(t, seed, floor_fn, no_grass=False):
    """원본 지도에서 부지(모래 마름모)를 섬 바닥 무늬로 덮고, 반투명 안개를 지운 사본.
    no_grass 면 잔디 바닥도 섬 바닥 무늬로 덮는다 (나무·덤불·꽃은 그대로)"""
    src = Image.open(A / by_id[manifest["towns"][t]["map"]]["path"]).convert("RGBA")
    arr = np.asarray(src).copy()
    r, g, b, al = [arr[..., i].astype(int) for i in range(4)]
    sand = (al > 200) & (r > 215) & (g > 170) & (g < 225) & (b > 120) & (b < 185) & (r - b > 55)
    sand = ndimage.binary_opening(sand, iterations=2)
    lab, n = ndimage.label(sand)
    sizes = ndimage.sum(sand, lab, range(1, n + 1))
    plots = np.isin(lab, np.argsort(sizes)[::-1][:4] + 1)
    plots = ndimage.binary_fill_holes(plots)
    plots = ndimage.binary_dilation(plots, iterations=12)
    tex = floor_fn(arr.shape[0], arr.shape[1], PL[0] / S, PL[1] / S, 1 / S)   # 섬 바닥 무늬와 이음매가 맞게
    if no_grass: plots |= grass_ground(arr)
    arr[plots, :3] = tex[plots].astype(np.uint8)
    arr[..., 3] = np.where(arr[..., 3] < 200, 0, 255)
    Image.fromarray(arr).save(OUT / f"town_{t}_center.png", optimize=True)
    return arr

def pack(mask):
    return {"cell": CELL, "cols": int(mask.shape[1]), "rows": int(mask.shape[0]),
            "bits": base64.b64encode(np.packbits(mask, axis=1).tobytes()).decode()}

# ---------- 칠하기 도구 ----------
def painter(img, rng):
    n = rng.random((H3, W3))
    def put(mask, col, jit=0.05):
        c = np.array(col, float)[None, :] * (1 - jit / 2 + jit * n[mask])[:, None]
        img[mask, :3] = c
    return put

def rect_win(x, y, ha, hb, pad=0):
    """섬 좌표 (x, y) 가운데의 아이소 사각형 (a 반 ha, b 반 hb) → (창 slice, 창 안 마스크)"""
    r = ha + hb + 2 * pad + S
    x0, x1 = max(0, int((x - r) / S)), min(W3, int((x + r) / S) + 1)
    y0, y1 = max(0, int((y - r / 2) / S)), min(H3, int((y + r / 2) / S) + 1)
    sl = (slice(y0, y1), slice(x0, x1))
    dx, dy = wx[sl] - x, wy[sl] - y
    return sl, (np.abs(dx / 2 - dy) <= ha + pad) & (np.abs(dx / 2 + dy) <= hb + pad)

def fits(ok, x, y, ha, hb, pad=0):
    sl, m = rect_win(x, y, ha, hb, pad)
    return m.sum() > 0 and ok[sl][m].all() and m.sum() >= 4 * (ha + pad) * (hb + pad) / S / S * 0.85

def mark(mask, x, y, ha, hb, pad=0):
    sl, m = rect_win(x, y, ha, hb, pad)
    mask[sl] |= m

def to_xy(cx, cy, a, b):
    return cx + a + b, cy - a / 2 + b / 2

# 기구·건물 발자국 (아이소 a, b 반 크기, landmarks.js 의 그림 배율까지 넣은 값). 이웃 집이 겹치지 않게 비워 둔다
FOOT = {
    "treadmill": (130, 55), "bike": (100, 45), "bench": (100, 140), "squat": (100, 150), "bag": (60, 60), "kettlebells": (120, 40),
    "mat": (110, 45), "dumbbells": (190, 50), "cones": (270, 30),
    "shelf": (220, 40), "fridge": (100, 45), "freezer": (110, 55), "counter": (200, 60), "coffee": (40, 40), "hotbar": (60, 45),
    "microwave": (300, 200), "timer": (150, 90), "cupnoodle": (100, 100),
    "apartment": (200, 80), "slide": (50, 210), "swings": (145, 60), "jungle": (110, 110), "seesaw": (160, 50), "car": (85, 45), "lamp": (20, 20),
}
BLOCK = {"microwave", "timer", "cupnoodle", "apartment"}     # 건물로 친다 (내 집이 못 지나감)
HEIGHT = {"microwave": 380, "apartment": 480}

def I(k, a, b, **kw):
    return (k, a, b, kw)

# 구역 틀: (이름, 구역 반 크기 (a, b), 바닥 칠, 물건들)
ZONES = {
    "gym": [
        ("cardio", (600, 330), None, [*[I("treadmill", a, -90) for a in (-420, -140, 140, 420)], *[I("bike", a, 170) for a in (-300, -100, 100, 300)]]),
        ("weights", (480, 360), "wood", [I("bench", -300, -60), I("bench", 0, -60), I("squat", 300, -60), I("dumbbells", -60, 230)]),
        ("functional", (520, 420), None, [I("bag", -300, -230), I("bag", -80, -230), I("kettlebells", 220, -230),
                                          I("mat", -280, 20, c="#7CC4E8"), I("mat", -30, 20, c="#F49AC1"), I("mat", 220, 20, c="#A8D672"), I("cones", 0, 300)]),
    ],
    "store": [
        ("aisle", (260, 240), None, [I("shelf", 0, -170), I("shelf", 0, 0), I("shelf", 0, 170)]),
        ("aisle", (260, 240), None, [I("shelf", 0, -170), I("shelf", 0, 0), I("shelf", 0, 170)]),
        ("cooler", (360, 90), None, [I("fridge", -220, 0), I("fridge", 0, 0), I("fridge", 220, 0)]),
        ("freezer", (280, 100), None, [I("freezer", -130, 0), I("freezer", 130, 0)]),
        ("counter", (260, 230), "mat", [I("counter", 0, 60), I("coffee", -170, -130), I("hotbar", 150, -130)]),
    ],
    "apt": [
        ("danji", (700, 260), None, [I("apartment", -470, 0), I("apartment", 0, 0), I("apartment", 470, 0), I("lamp", -240, 200), I("lamp", 240, 200)]),
        ("danji2", (470, 260), None, [I("apartment", -235, 0), I("apartment", 235, 0), I("lamp", 0, 200)]),
        ("play", (360, 300), "play", [I("slide", -190, -120), I("swings", 150, -150), I("jungle", -180, 160), I("seesaw", 160, 170)]),
        ("parking", (400, 240), "parking", [I("car", -220, -90, c="#E8533A"), I("car", 40, -90, c="#4C8DF6"), I("car", -90, 110, c="#F2F2F2"), I("car", 180, 110, c="#2FA36B")]),
    ],
}
# 큰 것부터 차례로 몇 개씩 놓는다 (작은 것이 먼저 자리를 쪼개지 않게)
ZONE_PLAN = {"gym": [("cardio", 1), ("weights", 1), ("functional", 1)] * 5,
             "store": [("cooler", 1), ("aisle", 2), ("counter", 1), ("freezer", 1)] * 4,
             "apt": [("danji", 1), ("play", 1), ("danji2", 1), ("parking", 1)] * 4}
APT_LABELS = iter(f"{n}" for n in range(101, 200))

# ---------- 테마 바닥 ----------
def floor_colors(theme):
    """테마 바닥 텍스처 함수 (h, w → RGB 배열). 언덕 마을 그림의 부지 자리도 이걸로 덮는다"""
    def grid(h, w, x0, y0, st):
        yy_, xx_ = np.mgrid[0:h, 0:w]; gx_, gy_ = x0 + xx_ * st, y0 + yy_ * st
        return gx_ / 2 - gy_, gx_ / 2 + gy_
    def gym(h, w, x0=0, y0=0, st=1):
        a, b = grid(h, w, x0, y0, st)
        base = np.full((h, w, 3), (66, 70, 78), float) * (0.97 + 0.06 * np.random.default_rng(3).random((h, w)))[..., None]
        base[(np.mod(a, 33) < 1.3) | (np.mod(b, 33) < 1.3)] = (50, 53, 60)
        return base
    def store(h, w, x0=0, y0=0, st=1):
        a, b = grid(h, w, x0, y0, st)
        chk = (np.floor(a / 40) + np.floor(b / 40)) % 2
        base = np.where(chk[..., None] == 0, np.array((244, 245, 247.)), np.array((231, 234, 238.)))
        base[(np.mod(a, 40) < 1.3) | (np.mod(b, 40) < 1.3)] = (206, 210, 216)
        return base
    def apt(h, w, x0=0, y0=0, st=1):
        a, b = grid(h, w, x0, y0, st)
        base = np.full((h, w, 3), (200, 202, 206), float) * (0.98 + 0.04 * np.random.default_rng(4).random((h, w)))[..., None]
        off = np.where(np.mod(np.floor(a / 20), 2) == 0, 0, 10)
        base[(np.mod(a, 20) < 1) | (np.mod(b + off, 20) < 1)] = (176, 178, 184)
        return base
    return {"gym": gym, "store": store, "apt": apt}.get(theme)

THEME_RIM = {"gym": (40, 40, 44), "store": (150, 156, 166), "apt": (140, 142, 148)}

def paint_zone_floor(put, kind, x, y, ha, hb):
    sl, m = rect_win(x, y, ha, hb)
    full = np.zeros((H3, W3), bool); full[sl] = m
    a, b = AA - (x / 2 - y), BB - (x / 2 + y)
    near = lambda v, c, w=3.5: np.abs(v - c) < w
    if kind == "wood":
        put(full, (198, 152, 98)); put(full & (np.mod(a, 40) < 3), (150, 108, 66), .02)
        put(full & ((np.abs(np.abs(a) - ha) < 6) | (np.abs(np.abs(b) - hb) < 6)), (90, 64, 40), .02)
    elif kind == "mat":
        put(full, (60, 110, 170), .03); put(full & ((np.abs(np.abs(a) - ha) < 8) | (np.abs(np.abs(b) - hb) < 8)), (246, 200, 60), .02)
    elif kind == "play":
        blob = value_noise(H3, W3, 30, np.random.default_rng(int(x + y))) > .55
        put(full & blob, (230, 118, 82), .04); put(full & ~blob, (150, 156, 166), .04)
        put(full & ((np.abs(np.abs(a) - ha) < 8) | (np.abs(np.abs(b) - hb) < 8)), (246, 206, 90), .03)
        sb = full & (np.abs(a - 20) <= 80) & (np.abs(b - 10) <= 80)
        put(sb, (238, 214, 160), .08)
    elif kind == "parking":
        put(full, (84, 88, 96), .05)
        for k in range(-3, 4):
            put(full & near(a, k * 120, 3) & (np.abs(b) <= hb - 30) & (np.abs(b) > 30), (240, 240, 236), .02)
        put(full & near(b, 0, 4) & (np.mod(a, 80) < 40), (246, 206, 70), .02)
        put(full & ((np.abs(np.abs(a) - ha) < 6) | (np.abs(np.abs(b) - hb) < 6)), (236, 232, 222), .02)

def paint_floor_clock(put, x, y, R=270):
    sl, _ = rect_win(x, y, R, R)
    full = np.zeros((H3, W3), bool)
    p, q = AA - (x / 2 - y), BB - (x / 2 + y)
    u, v = (p - q) / math.sqrt(2), (p + q) / math.sqrt(2)
    r = np.hypot(p, q); ang = np.degrees(np.arctan2(v, u)) % 360
    near = lambda v_, c, w=3.5: np.abs(v_ - c) < w
    put(r <= R, (255, 251, 242), .02)
    put((r <= R - 22) & (ang <= 60), (236, 92, 62), .03)
    for k in range(12):
        put((np.abs(((ang - k * 30 + 180) % 360) - 180) < (2.2 if k % 3 else 3.5)) & (r > R - 62) & (r < R - 18), (72, 52, 42), .02)
    put(near(r, R, 9), (72, 52, 42), .02); put(r < 16, (72, 52, 42), .02)

# ---------- 캠퍼스 (OpenStreetMap) ----------
def campus_layers():
    """OSM → 섬 1/3 격자 마스크들 + 건물 목록. 남북을 누르기 전 '땅 그대로' 캔버스에 그려 길 폭이 방향마다 같게 한다"""
    G = lambda lat, lon: (geo(lat, lon)[0] / S, geo(lat, lon)[1] * 2 / S)
    layers = {k: Image.new("L", (W3, H3 * 2), 0) for k in
              ("major", "minor", "foot", "park", "pitch", "pline", "track", "tline", "water", "wood", "wall", "bld")}
    D = {k: ImageDraw.Draw(v) for k, v in layers.items()}
    px = lambda m: max(1, int(round(m * KX / S)))          # m → 캔버스 px
    blds = []
    for e in OSM["elements"]:
        t, pts = e["tags"], [G(*p) for p in e["pts"]]
        if len(pts) < 2: continue
        k = e["kind"]
        if k == "campus":
            D["wall"].line(pts, fill=255, width=px(1.6), joint="curve")
        elif k == "natural" and t.get("natural") == "water":
            D["water"].polygon(pts, fill=255)
        elif k == "natural" and t.get("natural") == "wood":
            D["wood"].polygon(pts, fill=255)
        elif k == "leisure" and t.get("leisure") in ("park", "garden"):
            D["park"].polygon(pts, fill=255)
        elif k == "leisure" and t.get("leisure") == "pitch":
            D["pitch"].polygon(pts, fill=255); D["pline"].line(pts + [pts[0]], fill=255, width=px(.9))
        elif k == "leisure" and t.get("leisure") == "track":
            D["track"].line(pts, fill=255, width=px(9), joint="curve"); D["tline"].line(pts, fill=255, width=px(.6))
        elif k == "highway":
            hw = t.get("highway")
            if hw in ("primary", "primary_link", "tertiary", "residential", "secondary", "unclassified", "living_street"):
                D["major"].line(pts, fill=255, width=px({"primary": 13, "primary_link": 7, "tertiary": 9}.get(hw, 7)), joint="curve")
            elif hw == "service":
                D["minor"].line(pts, fill=255, width=px(5.5), joint="curve")
            elif hw in ("footway", "path", "steps", "cycleway", "pedestrian", "track"):
                D["foot"].line(pts, fill=255, width=px(2.6), joint="curve")
        elif k == "building":
            D["bld"].polygon(pts, fill=255)
            blds.append(e)
    # 땅 그대로 → 아이소(남북 절반)
    masks = {k: np.asarray(v.resize((W3, H3), Image.NEAREST)) > 0 for k, v in layers.items()}
    return masks, blds

def campus_items(blds):
    items = []
    for e in blds:
        t = e["tags"]
        pts = [geo(*p) for p in e["pts"]]
        if pts[0] == pts[-1]: pts = pts[:-1]
        cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts)
        flat = t["name"] == "Amphitheater"
        lv = 1 if flat else int(t.get("building:levels") or CAMPUS_LEVELS.get(t["name"], 4))
        h = 16 if flat else lv * LEVEL_PX
        it = {"k": "bld", "x": round(cx), "y": round(cy), "poly": [[round(x - cx), round(y - cy)] for x, y in pts], "h": h, "lv": lv,
              "c": "amph" if flat else CAMPUS_STYLE.get(t["name"], "brick"), "block": not flat}
        if t["name"] == "학술정보원": it["tower"] = True                   # 지붕 위 시계탑
        if t["name"] == "미래관": it["bridge"] = True
        items.append(it)
    return items

result = {"size": [IW, IH], "scale": S, "plateau": list(PL),
          "tree": {k: {"src": f"assets_gen/tree_{k}.png", "w": 50 * S, "h": 62 * S, "baseY": 57 * S} for k in TREE_KINDS},
          "towns": {}}

for ti, t in enumerate(TOWNS):
    theme = THEMES[t]
    rng = np.random.default_rng(1000 + ti)
    mapimg = np.asarray(Image.open(A / by_id[manifest["towns"][t]["map"]]["path"]).convert("RGBA"))
    pal = palette_from_map(mapimg)
    pcol = path_color(mapimg, layout["towns"][t]["board"])
    campus = theme == "campus"
    plaza_c = (round(CAMPUS_PLAZA[0]), round(CAMPUS_PLAZA[1]), 300, 150) if campus else PLAZA
    airport = tuple(round(v) for v in CAMPUS_AIRPORT) if campus else AIRPORT

    f = shape_value(2000 + ti)
    top = f <= 1
    D_ = CLIFF // S
    cliff = np.zeros_like(top)
    for d in range(1, D_ + 1):
        cliff[d:] |= top[:-d]
    cliff &= ~top
    depth = np.full(top.shape, 999)
    for d in range(1, D_ + 1):
        sh = np.zeros_like(top); sh[d:] = top[:-d]
        depth[sh & ~top & (depth == 999)] = d
    ybot = np.where(top.any(axis=0), H3 - 1 - np.argmax(top[::-1], axis=0), 0).astype(float)
    slope = np.gradient(ndimage.gaussian_filter1d(ybot, 6))
    left_face = np.broadcast_to(slope > 0, top.shape)

    img = np.zeros((H3, W3, 4), float)
    put = painter(img, rng)
    rim_col = np.array(THEME_RIM.get(theme, pal["dark"] * 0.7), float)
    if campus:
        g = grass_texture(H3, W3, pal, rng)
        img[top, :3] = g[top]
        tuft = top & (rng.random(top.shape) < 0.006)
        for dy, dx in [(0, 0), (-1, -1), (-1, 1)]:
            ty, tx = np.where(tuft)
            ty, tx = np.clip(ty + dy, 0, H3 - 1), np.clip(tx + dx, 0, W3 - 1)
            img[ty, tx, :3] = pal["dark"] * 0.85
    else:
        tex = floor_colors(theme)(H3, W3)
        img[top, :3] = tex[top]
    img[top, 3] = 255

    # 절벽
    rock = np.array([[198, 152, 108], [168, 122, 84], [128, 88, 60], [96, 64, 44]], float)
    band = (np.sin((depth + value_noise(H3, W3, 7, rng) * 6) * 0.9) > 0.3).astype(int)
    lvl = np.where(left_face, 0, 1) + band
    crack = (value_noise(H3, W3, 4, rng) > 0.78) & (depth > 4)
    lvl = lvl + crack
    img[cliff, :3] = rock[np.clip(lvl[cliff], 0, 3)]
    img[cliff, 3] = 255
    lip = cliff & (depth <= 2 + (rng.random(top.shape) * 4).astype(int))
    img[lip, :3] = (pal["dark"] * 0.9) if campus else rim_col
    bottom = cliff & ~np.roll(cliff, -1, axis=0)
    img[bottom, :3] = rock[3] * 0.8
    rim = top & ~ndimage.binary_erosion(top)
    if theme == "gym":           # 가장자리 안전 띠 (노랑·검정)
        band_ = top & ~ndimage.binary_erosion(top, iterations=6)
        stripe = (np.floor((AA + BB) / 60) % 2) == 0
        put(band_ & stripe, (246, 200, 40), .03); put(band_ & ~stripe, (40, 40, 44), .03)
    elif theme == "apt":         # 가장자리 경계석
        put(top & ~ndimage.binary_erosion(top, iterations=5), (156, 158, 164), .04)
    elif theme == "store":       # 걸레받이
        put(top & ~ndimage.binary_erosion(top, iterations=4), (150, 156, 166), .03)
    img[rim & ~cliff, :3] = rim_col * 0.85
    land_all = top | cliff
    foam1 = ndimage.binary_dilation(land_all, iterations=2) & ~land_all
    foam2 = ndimage.binary_dilation(land_all, iterations=7) & ~land_all
    img[foam2] = (190, 235, 245, 90)
    sel = foam1 & (rng.random(top.shape) < 0.7)
    img[sel] = (255, 255, 255, 200)

    # ---- 길과 광장 ----
    plaza = iso_ellipse(*plaza_c) & top
    ring = np.sqrt(((wx - plaza_c[0]) / plaza_c[2]) ** 2 + ((wy - plaza_c[1]) / plaza_c[3]) ** 2)
    items, block_mask = [], np.zeros_like(top)
    if campus:
        L, blds = campus_layers()
        put(L["wood"] & top, pal["dark"] * 0.95, .1)
        put(L["park"] & top, pal["light"] * 1.02, .05)
        put(L["park"] & top & ((np.floor((AA - BB) / 40) % 2) == 0), pal["light"] * 0.95, .04)
        put(L["water"] & top, (110, 176, 226), .05)
        put((ndimage.binary_dilation(L["water"], iterations=2) & ~L["water"]) & top, (230, 222, 196), .05)
        put(L["pitch"] & top, (96, 168, 84), .05)
        put(L["pitch"] & top & ((np.floor(AA / 30) % 2) == 0), (86, 156, 76), .04)
        put(L["pline"] & top, (246, 246, 240), .02)
        put(L["track"] & top, (198, 88, 64), .05); put(L["tline"] & top, (246, 240, 230), .02)
        put(L["foot"] & top, pcol, .05)
        put(L["minor"] & top, (150, 150, 152), .04)
        put(L["major"] & top, (96, 100, 108), .05)
        edge = (L["major"] | L["minor"]) & ~ndimage.binary_erosion(L["major"] | L["minor"])
        put(edge & top, (210, 206, 196), .02)
        put(L["wall"] & top, (196, 184, 160), .03)
        roads = (L["major"] | L["minor"]) & top
        paved_soft = L["foot"] & top
        items = campus_items(blds)
        block_mask = L["bld"]
        # 캠퍼스 건물 아래 바닥 (건물 그림이 덮지만, 틈이 보이지 않게)
        put(ndimage.binary_dilation(L["bld"], iterations=2) & top, (206, 196, 180), .03)
    else:
        roads = road_mask(ROADS, ROAD_W) & top
        paved_soft = np.zeros_like(top)
        if theme == "gym":
            put(roads, (196, 88, 64), .05)
            put(roads & (np.mod(AA - BB, 46) < 3), (240, 236, 228), .02)
        elif theme == "store":
            put(roads, (212, 224, 236), .03)
        elif theme == "apt":
            # 잔디밭은 없앴다 (섬 전체 회색 보도블록). 난수 순서는 그대로 두어 건물·나무 배치가 바뀌지 않게 한다
            value_noise(H3, W3, 110, rng); grass_texture(H3, W3, pal, rng)
            put(roads, (84, 88, 96), .05)
        pedge = roads & ~ndimage.binary_erosion(roads)
        put(pedge, {"gym": (240, 240, 236), "store": (246, 200, 60), "apt": (236, 232, 222)}[theme], .02)
    # 광장
    if theme == "gym":
        put(plaza, (198, 152, 98), .05); put(plaza & (np.mod(AA, 40) < 3), (150, 108, 66), .02)
    elif theme == "store":
        put(plaza, (60, 110, 170), .03); put(plaza & (ring > 0.9), (246, 200, 60), .02)
    else:
        pc = np.array((186, 188, 194.)) if theme == "apt" else pcol
        pz = pc * (0.93 + 0.07 * ((ring * 7) % 1 > 0.12))[..., None]
        img[plaza, :3] = pz[plaza]
    pe = plaza & ~ndimage.binary_erosion(plaza)
    put(pe, (np.array((186, 188, 194.)) if theme == "apt" else pcol) * 0.72, .02)
    paved = roads | plaza

    # ---- 언덕 마을 (캠퍼스는 없음) ----
    if campus:
        c_alpha = None
        plateau_fp3 = np.zeros_like(top)
    else:
        floor_fn = floor_colors(theme)
        carr = center_map(t, 500 + ti, floor_fn, no_grass=theme == "apt")
        c_alpha = carr[..., 3] > 40
        plateau_fp = np.zeros((IH, IW), bool)
        plateau_fp[PL[1]:PL[1] + 1024, PL[0]:PL[0] + 1536] = c_alpha
        plateau_fp3 = ndimage.binary_dilation(plateau_fp[S // 2::S, S // 2::S][:H3, :W3], iterations=8)

    # ---- 처음 앉는 자리: 광장 근처 빈 땅 ----
    gb = (plaza_c[0], plaza_c[1] + 60)
    if campus:   # 게시판(가로 ±380, 위로 약 1040)이 캠퍼스 건물을 가리지 않는, 중앙광장에서 가장 가까운 잔디
        rects = [(min(p[0] for p in it["poly"]) + it["x"], max(p[0] for p in it["poly"]) + it["x"],
                  min(p[1] for p in it["poly"]) + it["y"] - it["h"] - 60, max(p[1] for p in it["poly"]) + it["y"] + 40) for it in items]
        cand = [(math.hypot(x - plaza_c[0], (y - plaza_c[1]) * 2), x, y) for x in range(3000, 6600, 50) for y in range(2600, 4400, 50)
                if top[y // S, x // S] and all(x + 380 < r[0] or x - 380 > r[1] or y + 30 < r[2] or y - 1040 > r[3] for r in rects)]
        if cand: gb = min(cand)[1:]
    board_zone = ((wx - gb[0]) / BOARD_R[0]) ** 2 + ((wy - (gb[1] - 75)) / BOARD_R[1]) ** 2 <= 1
    clear = top & (f <= 0.85) & ~ndimage.binary_dilation(paved, iterations=6) & ~plateau_fp3 & ~airport_mask(airport, 80) & ~board_zone \
        & ~ndimage.binary_dilation(block_mask, iterations=10)
    spawn = SPAWN
    if not fits(clear, spawn[0], spawn[1] - 60, 260, 130):
        sc = gb if campus else plaza_c      # 캠퍼스는 게시판 옆에서 찾는다
        for r in range(500, 2600, 100):
            ok_ = [(sc[0] + math.cos(k / 24 * 2 * math.pi) * r, sc[1] + math.sin(k / 24 * 2 * math.pi) * r / 2) for k in range(24)]
            hit = [p for p in ok_ if clear[min(H3 - 1, int(p[1] / S)), min(W3 - 1, int(p[0] / S))] and
                   (iso_ellipse(p[0], p[1] - 60, 300, 150) <= clear).all()]
            if hit: spawn = tuple(round(v) for v in hit[0]); break
    spawn_zone = iso_ellipse(spawn[0], spawn[1] - 60, 340, 170)

    # ---- 테마 구역 (기구·진열대·아파트 등) ----
    used = np.zeros_like(top)        # 물건 발자국 (이웃 집을 피하게)
    if not campus:
        ok = top & (f <= 0.84) & ~ndimage.binary_dilation(paved, iterations=12) & ~plateau_fp3 & ~airport_mask(airport, 140) \
            & ~board_zone & ~spawn_zone
        placed_zones = []
        if theme == "store":     # 거대 전자레인지 · 10분 타이머 · 컵라면 광장 (광장 서쪽)
            lx, ly = 2500, 2650
            for k, a, b, kw in [I("microwave", 300, -400), I("timer", -430, -330), I("cupnoodle", 470, 330), I("cupnoodle", 180, 600)]:
                x, y = to_xy(lx, ly, a, b); ha, hb = FOOT[k]
                it = {"k": k, "x": round(x), "y": round(y), "ha": ha, "hb": hb, "block": True}
                if k in HEIGHT: it["h"] = HEIGHT[k]
                items.append(it); mark(used, x, y, ha, hb, 40); mark(block_mask, x, y, ha + 12, hb + 12)
            paint_floor_clock(put, *to_xy(lx, ly, -250, 330))
            sl, m = rect_win(lx, ly, 900, 900); ok[sl] &= ~m
        tmpl = {z[0]: z for z in ZONES[theme]}
        plan = [name for name, n in ZONE_PLAN[theme] for _ in range(n)]
        cands = [(round((CX + (rng.random() - .5) * RX * 1.9) / 10) * 10, round((CY + (rng.random() - .5) * RY * 1.9) / 10) * 10) for _ in range(5000)]
        for want in plan:
            name, (zha, zhb), floor, objs = tmpl[want]
            spot = next(((x, y) for x, y in cands if ok[min(H3 - 1, int(y / S)), min(W3 - 1, int(x / S))] and fits(ok, x, y, zha, zhb, 40)), None)
            if not spot: continue
            x, y = spot
            placed_zones.append(name)
            if floor: paint_zone_floor(put, floor, x, y, zha, zhb)
            for k, a, b, kw in objs:
                ix, iy = to_xy(x, y, a, b); ha, hb = FOOT[k]
                it = {"k": k, "x": round(ix), "y": round(iy), **kw}
                if k in BLOCK:
                    it.update(ha=ha, hb=hb, block=True); mark(block_mask, ix, iy, ha + 12, hb + 12)
                    if k in HEIGHT: it["h"] = HEIGHT[k]
                    if k == "apartment": it["label"] = next(APT_LABELS)
                items.append(it)
            mark(used, x, y, zha, zhb, 30)
            sl, m = rect_win(x, y, zha, zhb, 150); ok[sl] &= ~m
        print(t, "zones", {z: placed_zones.count(z) for z in set(placed_zones)})

    # ---- 나무 ----
    blocked = ndimage.binary_dilation(paved | paved_soft, iterations=10) | airport_mask(airport, 60) | plateau_fp3 | spawn_zone \
        | ndimage.binary_dilation(used | block_mask, iterations=12) | board_zone
    if campus:
        blocked |= ndimage.binary_dilation(L["pitch"] | L["track"] | L["water"], iterations=6)
    trees = []
    kinds = TOWN_TREES.get(t, ["round"])
    def try_tree(x, y, gap=120):
        ix, iy = int(x / S), int(y / S)
        if not (0 <= ix < W3 and 0 <= iy < H3): return False
        if not top[iy, ix] or blocked[iy, ix] or f[iy, ix] > 0.95: return False
        if any((x - a) ** 2 + ((y - b) * 2) ** 2 < gap ** 2 for a, b, _ in trees): return False
        trees.append((int(x), int(y), kinds[int(rng.integers(0, len(kinds)))]))
        return True
    n_edge, _ = TREE_COUNT[t]
    for _ in range(8000):
        if len(trees) >= n_edge: break
        a = rng.random() * 2 * math.pi; rr = 0.8 + rng.random() * 0.18
        x = CX + RX * rr * math.copysign(abs(math.cos(a)) ** (2 / 1.6), math.cos(a))
        y = CY + RY * rr * math.copysign(abs(math.sin(a)) ** (2 / 1.6), math.sin(a))
        try_tree(x, y)
    if campus:   # 숲은 빽빽이, 잔디밭은 듬성듬성
        ys, xs = np.where(L["wood"] & top)
        for i in rng.permutation(len(xs))[:3000]:
            try_tree(xs[i] * S + S / 2, ys[i] * S + S / 2, 110)
        ys, xs = np.where(L["park"] & top & ~L["wood"])
        for i in rng.permutation(len(xs))[:1500]:
            try_tree(xs[i] * S + S / 2, ys[i] * S + S / 2, 260)
    if theme == "apt":   # 길가 가로수
        ys, xs = np.where(ndimage.binary_dilation(roads, iterations=16) & ~ndimage.binary_dilation(roads, iterations=12) & top)
        for i in rng.permutation(len(xs))[:4000]:
            try_tree(xs[i] * S + S / 2, ys[i] * S + S / 2, 170)
    trees.sort(key=lambda q: q[1])

    # 256색으로 줄여 저장
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE) \
        .save(OUT / f"island_{t}.png", optimize=True)

    # ---- 집 앉힐 칸 (land) · 내 집이 다닐 칸 (free) ----
    rows, cols = IH // CELL, IW // CELL
    cy_, cx_ = np.mgrid[0:rows, 0:cols]
    sx, sy = ((cx_ * CELL + CELL / 2) / S).astype(int), ((cy_ * CELL + CELL / 2) / S).astype(int)
    lower = (f <= 0.93) & ~ndimage.binary_dilation(paved, iterations=3) & ~airport_mask(airport, 70) & ~plateau_fp3 \
        & ~ndimage.binary_dilation(used | block_mask, iterations=8)
    if campus:
        lower &= ~ndimage.binary_dilation(L["pitch"] | L["track"] | L["water"] | L["wall"], iterations=3)
    land = lower[sy, sx]
    gx, gy = cx_ * CELL + CELL / 2, cy_ * CELL + CELL / 2
    if not campus:
        tl = layout["towns"][t]["land"]
        tb = np.unpackbits(np.frombuffer(base64.b64decode(tl["bits"]), np.uint8).reshape(tl["rows"], -1), axis=1)[:, :tl["cols"]].astype(bool)
        r0, c0 = PL[1] // CELL, PL[0] // CELL
        land[r0:r0 + tl["rows"], c0:c0 + tl["cols"]] |= tb
    land &= ((gx - gb[0]) / BOARD_R[0]) ** 2 + ((gy - (gb[1] - 75)) / BOARD_R[1]) ** 2 > 1

    free = ((f <= 0.93) & ~airport_mask(airport, 70) & ~block_mask)[sy, sx]
    if not campus:
        hx, hy = gx.astype(int) - PL[0], gy.astype(int) - PL[1]
        inside = (hx >= 0) & (hx < 1536) & (hy >= 0) & (hy < 1024)
        hill = np.zeros_like(free)
        hill[inside] = c_alpha[hy[inside], hx[inside]]
        free |= hill
        for x0, y0, x1, y1 in BUILDINGS[t]:
            free &= ~((hx >= x0) & (hx < x1) & (hy >= y0) & (hy < y1))
    free &= ((gx - gb[0]) / BOARD_R[0]) ** 2 + ((gy - (gb[1] - 75)) / BOARD_R[1]) ** 2 > 1

    result["towns"][t] = {
        "theme": theme, "terrain": f"assets_gen/island_{t}.png", "center": None if campus else f"assets_gen/town_{t}_center.png",
        "plaza": list(plaza_c), "airport": list(airport), "spawn": list(spawn),
        "board": [int(gb[0]), int(gb[1])], "trees": trees, "land": pack(land), "free": pack(free),
        "items": items,
    }
    print(t, theme, "items", len(items), "trees", len(trees), "land", int(land.sum()), "free", int(free.sum()), "spawn", spawn)

(ROOT / "islands.js").write_text(
    "// scripts/build_islands.py 가 만든 파일입니다. 직접 고치지 마세요.\n"
    "// 기숙사 마을(고려대 세종캠퍼스) 지도 데이터: © OpenStreetMap contributors (ODbL)\n"
    "window.BAB_ISLANDS = " + json.dumps(result, ensure_ascii=False) + ";\n", encoding="utf-8")
