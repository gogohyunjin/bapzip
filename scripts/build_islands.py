"""큰 섬 만들기: 마을 지도를 가운데 '언덕 마을'로 두고, 그 둘레에 넓은 풀밭·절벽·길·나무를 그려
섬 하나를 약 4800×2880 지도 픽셀로 키운다. 결과는 assets_gen/ 의 PNG 와 islands.js.
사용법: python3 scripts/build_islands.py  (babzip_app 폴더에서, build_layout.py 다음에 실행)
필요: Pillow, numpy, scipy

- 원본 에셋(assets/)은 고치지 않는다. 언덕 마을 그림은 원본 지도에서 부지(모래 마름모)만 풀로 덮은 사본이다.
- 바닥 그림은 1/3 해상도로 그리고 화면에서 3배로 늘린다(픽셀아트라 계단이 보여도 자연스럽다).
- land: 집을 앉힐 수 있는 칸(16px) 비트맵. 언덕 위 땅 + 아래 풀밭에서 길·광장·나무·공항·게시판을 뺀 곳.
"""
import base64, json, math
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
A, OUT = ROOT / "assets", ROOT / "assets_gen"
OUT.mkdir(exist_ok=True)
manifest = json.loads((A / "asset-manifest.json").read_text(encoding="utf-8"))
by_id = {a["id"]: a for a in manifest["assets"]}
layout = json.loads((ROOT / "layout.js").read_text(encoding="utf-8").split("=", 1)[1].rstrip().rstrip(";"))

S = 3                                  # 바닥 그림 축소 배율
IW, IH = 4800, 2880                    # 섬 하나의 지도 픽셀 크기
CX, CY, RX, RY = 2400, 1300, 2280, 1140  # 섬 윗면(아이소 둥근 마름모)
CLIFF = 160                            # 절벽 높이
PL = (1632, 128)                       # 언덕 마을(원본 지도 1536×1024) 왼쪽 위. 16의 배수 → land 칸이 맞는다
PLAZA = (2400, 1560, 260, 130)         # 아래 광장 (cx, cy, rx, ry)
AIRPORT = (3700, 1450)                 # 공항 중심 (app.js 의 공항 그림과 같은 아이소 좌표)
SPAWN = (1850, 1720)                   # 처음 온 내 집이 앉는 자리(비워 둔다)
CELL = 16
ROAD_W = 70
rng_master = np.random.default_rng(7)

def iso_route(p, q):
    """p→q 를 아이소 방향 (2,1)·(2,-1) 두 토막으로 잇는다"""
    dx, dy = q[0] - p[0], q[1] - p[1]
    a = (dx / 2 + dy) / 2; b = (dx / 2 - dy) / 2   # p + a*(2,1) + b*(2,-1)
    m = (p[0] + 2 * a, p[1] + a)
    return [p, m, q]

ROADS = [
    iso_route((2640, 1560), (3520, 1470)),          # 광장 → 공항
    [(2160, 1560), (1300, 1130)],                   # 광장 → 서쪽
    [(2400, 1690), (1900, 1940)],                   # 광장 → 남서
    [(2400, 1690), (2900, 1940)],                   # 광장 → 남동
    [(2400, 1430), (2400, 1170)],                   # 광장 → 언덕 아래
]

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
    # 대부분 중간~밝은 풀색, 진한 색은 아주 조금만 (얼룩이 흙처럼 보이지 않게)
    img = np.where((t < 0.25)[..., None], mix(pal["dark"] * 0.5 + pal["mid"] * 0.5, pal["mid"], t / 0.25),
                   mix(pal["mid"], pal["light"], (t - 0.25) / 0.75 * 0.85))
    img = img * (0.98 + 0.04 * rng.random((h, w)))[..., None]       # 잔 얼룩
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
TOWN_TREES = {"dorm": ["round", "round2", "blossom", "pine"], "10min": ["round", "round2", "blossom", "pine"],
              "diet": ["round", "fruit", "round2", "pine"], "workout": ["round", "round2", "pine", "pine"],
              "home": ["round", "blossom", "round2", "blossom"]}

# ---------- 섬 하나 ----------
H3, W3 = IH // S, IW // S
yy, xx = np.mgrid[0:H3, 0:W3]
wx, wy = xx * S + S / 2, yy * S + S / 2
th = np.arctan2((wy - CY) / RY, (wx - CX) / RX)

def shape_value(seed):
    rng = np.random.default_rng(seed)
    noise = np.zeros_like(th)
    for k, amp in [(3, .035), (5, .025), (9, .015), (15, .008)]:
        noise += amp * np.sin(k * th + rng.random() * 6.28)
    f = (np.abs(wx - CX) / RX) ** 1.6 + (np.abs(wy - CY) / RY) ** 1.6
    return f / (1 + noise)

def draw_poly_mask(poly_pts, scale=S):
    from PIL import ImageDraw
    m = Image.new("L", (W3, H3), 0)
    ImageDraw.Draw(m).polygon([(x / scale, y / scale) for x, y in poly_pts], fill=255)
    return np.asarray(m) > 0

def road_mask(width):
    from PIL import ImageDraw
    m = Image.new("L", (W3, H3), 0); d = ImageDraw.Draw(m)
    for pts in ROADS:
        q = [(x / S, y / S) for x, y in pts]
        d.line(q, fill=255, width=int(width / S), joint="curve")
        for x, y in q: d.ellipse([x - width / S / 2, y - width / S / 4, x + width / S / 2, y + width / S / 4], fill=255)
    return np.asarray(m) > 0

def iso_ellipse(cx, cy, rx, ry):
    return ((wx - cx) / rx) ** 2 + ((wy - cy) / ry) ** 2 <= 1

def airport_mask(pad):
    a0, a1, b0, b1 = -110 - pad, 110 + pad, -70 - pad, 70 + pad
    P = lambda a, b: (AIRPORT[0] + a + b, AIRPORT[1] - 0.5 * a + 0.5 * b)
    return draw_poly_mask([P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)])

def center_map(t, seed):
    """원본 지도에서 부지(모래 마름모)를 풀로 덮고, 반투명 안개를 지운 사본"""
    src = Image.open(A / by_id[manifest["towns"][t]["map"]]["path"]).convert("RGBA")
    arr = np.asarray(src).copy()
    pal = palette_from_map(arr)
    r, g, b, al = [arr[..., i].astype(int) for i in range(4)]
    sand = (al > 200) & (r > 215) & (g > 170) & (g < 225) & (b > 120) & (b < 185) & (r - b > 55)
    sand = ndimage.binary_opening(sand, iterations=2)
    lab, n = ndimage.label(sand)
    sizes = ndimage.sum(sand, lab, range(1, n + 1))
    plots = np.isin(lab, np.argsort(sizes)[::-1][:4] + 1)
    plots = ndimage.binary_fill_holes(plots)
    plots = ndimage.binary_dilation(plots, iterations=12)
    tex = grass_texture(arr.shape[0], arr.shape[1], pal, np.random.default_rng(seed))
    arr[plots, :3] = tex[plots].astype(np.uint8)
    # 10분 마을 지도의 흰 안개, 가장자리 반투명 픽셀 정리
    arr[..., 3] = np.where(arr[..., 3] < 200, 0, 255)
    Image.fromarray(arr).save(OUT / f"town_{t}_center.png", optimize=True)
    return arr, pal

def pack(mask):
    return {"cell": CELL, "cols": int(mask.shape[1]), "rows": int(mask.shape[0]),
            "bits": base64.b64encode(np.packbits(mask, axis=1).tobytes()).decode()}

result = {"size": [IW, IH], "scale": S, "plateau": list(PL), "airport": list(AIRPORT), "spawn": list(SPAWN),
          "plaza": list(PLAZA), "tree": {k: {"src": f"assets_gen/tree_{k}.png", "w": 50 * S, "h": 62 * S, "baseY": 57 * S} for k in TREE_KINDS},
          "towns": {}}

for ti, t in enumerate(manifest["towns"]):
    rng = np.random.default_rng(1000 + ti)
    carr, pal = center_map(t, 500 + ti)
    bd = layout["towns"][t]["board"]
    pcol = path_color(np.asarray(Image.open(A / by_id[manifest["towns"][t]["map"]]["path"]).convert("RGBA")), bd)

    f = shape_value(2000 + ti)
    top = f <= 1
    # 절벽: 윗면을 아래로 밀어 내린 띠
    D = CLIFF // S
    cliff = np.zeros_like(top)
    for d in range(1, D + 1):
        cliff[d:] |= top[:-d]
    cliff &= ~top
    # 각 칸이 윗면 경계에서 몇 px 아래인지
    depth = np.full(top.shape, 999)
    acc = top.copy()
    for d in range(1, D + 1):
        sh = np.zeros_like(top); sh[d:] = top[:-d]
        depth[sh & ~top & (depth == 999)] = d
    # 경계의 기울기 → 왼쪽 앞면(밝게) / 오른쪽 앞면(어둡게)
    ybot = np.where(top.any(axis=0), H3 - 1 - np.argmax(top[::-1], axis=0), 0).astype(float)
    slope = np.gradient(ndimage.gaussian_filter1d(ybot, 6))
    left_face = np.broadcast_to(slope > 0, top.shape)

    img = np.zeros((H3, W3, 4), float)
    g = grass_texture(H3, W3, pal, rng)
    img[top, :3] = g[top]; img[top, 3] = 255
    # 풀숲 무늬: 짧은 진한 획
    tuft = top & (rng.random(top.shape) < 0.006)
    for dy, dx in [(0, 0), (-1, -1), (-1, 1)]:
        ty, tx = np.where(tuft)
        ty, tx = np.clip(ty + dy, 0, H3 - 1), np.clip(tx + dx, 0, W3 - 1)
        img[ty, tx, :3] = pal["dark"] * 0.85
    # 꽃 무더기
    fl_zone = value_noise(H3, W3, 50, rng) > 0.72
    flowers = top & fl_zone & (rng.random(top.shape) < 0.05)
    fcols = np.array([(255, 255, 240), (255, 214, 70), (255, 160, 190), (250, 250, 255)], float)
    fy, fx = np.where(flowers)
    img[fy, fx, :3] = fcols[rng.integers(0, 4, len(fy))]

    # 절벽 칠하기
    rock = np.array([[198, 152, 108], [168, 122, 84], [128, 88, 60], [96, 64, 44]], float)
    band = (np.sin((depth + value_noise(H3, W3, 7, rng) * 6) * 0.9) > 0.3).astype(int)
    lvl = np.where(left_face, 0, 1) + band
    crack = (value_noise(H3, W3, 4, rng) > 0.78) & (depth > 4)
    lvl = lvl + crack
    img[cliff, :3] = rock[np.clip(lvl[cliff], 0, 3)]
    img[cliff, 3] = 255
    lip = cliff & (depth <= 2 + (rng.random(top.shape) * 4).astype(int))      # 풀이 늘어진 가장자리
    img[lip, :3] = pal["dark"] * 0.9
    bottom = cliff & ~np.roll(cliff, -1, axis=0)
    img[bottom, :3] = rock[3] * 0.8
    rim = top & ~ndimage.binary_erosion(top)                                   # 윗면 테두리
    img[rim & ~cliff, :3] = pal["dark"] * 0.7
    # 물거품
    land_all = top | cliff
    foam1 = ndimage.binary_dilation(land_all, iterations=2) & ~land_all
    foam2 = ndimage.binary_dilation(land_all, iterations=7) & ~land_all
    img[foam2] = (190, 235, 245, 90)
    sel = foam1 & (rng.random(top.shape) < 0.7)
    img[sel] = (255, 255, 255, 200)

    # 길과 광장
    roads = road_mask(ROAD_W) & top
    plaza = iso_ellipse(*PLAZA) & top
    u, v = wx / 2 + wy, -wx / 2 + wy
    brick = ((np.floor(u / 26) + np.floor(v / 13)) % 2).astype(float)
    pave = pcol * (0.95 + 0.05 * brick[..., None]) * (0.97 + 0.05 * rng.random((H3, W3)))[..., None]
    img[roads, :3] = pave[roads]
    ring = np.sqrt(((wx - PLAZA[0]) / PLAZA[2]) ** 2 + ((wy - PLAZA[1]) / PLAZA[3]) ** 2)
    pz = pcol * (0.93 + 0.07 * ((ring * 7) % 1 > 0.12))[..., None]
    img[plaza, :3] = pz[plaza]
    paved = roads | plaza
    pedge = paved & ~ndimage.binary_erosion(paved)
    img[pedge, :3] = pcol * 0.72

    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(OUT / f"island_{t}.png", optimize=True)

    # 언덕 마을 영역 (불투명 픽셀) — 지도 좌표
    c_alpha = carr[..., 3] > 40
    plateau_fp = np.zeros((IH, IW), bool)
    plateau_fp[PL[1]:PL[1] + 1024, PL[0]:PL[0] + 1536] = c_alpha
    plateau_fp3 = plateau_fp[S // 2::S, S // 2::S][:H3, :W3]
    plateau_fp3 = ndimage.binary_dilation(plateau_fp3, iterations=8)

    # 나무 심기: 섬 가장자리에 빽빽이, 안쪽에 듬성듬성 몇 무더기
    blocked = ndimage.binary_dilation(paved, iterations=12) | airport_mask(60) | plateau_fp3 | iso_ellipse(SPAWN[0], SPAWN[1] - 60, 320, 170)
    trees = []
    kinds = TOWN_TREES[t]
    def try_tree(x, y):
        ix, iy = int(x / S), int(y / S)
        if not (0 <= ix < W3 and 0 <= iy < H3): return False
        if not top[iy, ix] or blocked[iy, ix] or f[iy, ix] > 0.95: return False
        if any((x - a) ** 2 + ((y - b) * 2) ** 2 < 120 ** 2 for a, b, _ in trees): return False
        trees.append((int(x), int(y), kinds[int(rng.integers(0, len(kinds)))]))
        return True
    for _ in range(6000):
        if len(trees) >= 70: break
        a = rng.random() * 2 * math.pi; rr = 0.78 + rng.random() * 0.2
        x = CX + RX * rr * math.copysign(abs(math.cos(a)) ** (2 / 1.6), math.cos(a))
        y = CY + RY * rr * math.copysign(abs(math.sin(a)) ** (2 / 1.6), math.sin(a))
        try_tree(x, y)
    for _ in range(7):   # 안쪽 작은 숲
        cx0, cy0 = CX + (rng.random() - .5) * RX * 1.4, CY + (rng.random() - .3) * RY * 1.2
        for _ in range(40):
            try_tree(cx0 + rng.normal() * 140, cy0 + rng.normal() * 70)
    trees.sort(key=lambda q: q[1])

    # 집 앉힐 칸: 칸 가운데 점 기준
    rows, cols = IH // CELL, IW // CELL
    cy_, cx_ = np.mgrid[0:rows, 0:cols]
    sx, sy = ((cx_ * CELL + CELL / 2) / S).astype(int), ((cy_ * CELL + CELL / 2) / S).astype(int)
    lower = (f <= 0.93) & ~ndimage.binary_dilation(paved, iterations=3) & ~airport_mask(70) & ~plateau_fp3
    tree_block = np.zeros_like(top)
    for x, y, _ in trees:
        tree_block |= iso_ellipse(x, y - 10, 75, 38)
    lower &= ~tree_block
    land = lower[sy, sx]
    # 언덕 위 땅 (build_layout.py 가 원본 지도에서 계산한 비트맵. 부지는 풀로 덮였으니 그대로 땅)
    tl = layout["towns"][t]["land"]
    tb = np.unpackbits(np.frombuffer(base64.b64decode(tl["bits"]), np.uint8).reshape(tl["rows"], -1), axis=1)[:, :tl["cols"]].astype(bool)
    r0, c0 = PL[1] // CELL, PL[0] // CELL
    land[r0:r0 + tl["rows"], c0:c0 + tl["cols"]] |= tb
    # 거대 게시판 자리: 아래 광장 한가운데
    gb = (PLAZA[0], PLAZA[1] + 40)
    gx, gy = cx_ * CELL + CELL / 2, cy_ * CELL + CELL / 2
    land &= ((gx - gb[0]) / 330) ** 2 + ((gy - (gb[1] - 50)) / 170) ** 2 > 1

    result["towns"][t] = {
        "terrain": f"assets_gen/island_{t}.png", "center": f"assets_gen/town_{t}_center.png",
        "board": [int(gb[0]), int(gb[1])], "trees": trees, "land": pack(land),
    }
    print(t, "trees", len(trees), "land cells", int(land.sum()))

(ROOT / "islands.js").write_text(
    "// scripts/build_islands.py 가 만든 파일입니다. 직접 고치지 마세요.\n"
    "window.BAB_ISLANDS = " + json.dumps(result, ensure_ascii=False) + ";\n", encoding="utf-8")
