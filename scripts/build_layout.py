"""assets/ 의 이미지에서 배치용 좌표를 계산해 layout.js 와 data-fallback.js 를 만든다.
사용법: python3 scripts/build_layout.py  (babzip_app 폴더에서 실행)"""
import base64, json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
A = ROOT / "assets"
manifest = json.loads((A / "asset-manifest.json").read_text(encoding="utf-8"))
levels = json.loads((A / "levels.json").read_text(encoding="utf-8"))
by_id = {a["id"]: a for a in manifest["assets"]}

def bbox(path, thr=40):
    a = np.asarray(Image.open(A / path).convert("RGBA"))[..., 3]
    ys, xs = np.where(a > thr)
    return [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]

# 1) 단계별 외관: 바닥 접점(불투명 영역의 가장 아래 행)과 가로 범위
exteriors = {}
for l in levels:
    x0, y0, x1, y1 = bbox(l["exterior"])
    exteriors[l["level"]] = {"bbox": [x0, y0, x1, y1], "canvas": 1024}

# 2) 가구: 투명 여백을 뺀 실제 그림 영역
furniture = {a["id"]: bbox(a["path"]) for a in manifest["assets"] if a["group"] == "furniture"}

# 3-1) 집이 앉을 수 있는 땅: 풀·모래 부지·돌길 (물, 절벽, 지붕, 바깥 투명 영역 제외)
#      LAND_CELL px 칸 단위로 줄여서, 행마다 비트로 묶어 base64 로 저장
LAND_CELL = 16
def land_mask(a):
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    water = (b > r + 20) & (b > g - 10)
    grass = (g > b + 35) & (g > r - 20) & (g > 90)
    sand = (r > 190) & (g > 150) & (b > 100) & (r > b + 30)
    stone = (abs(r - g) < 25) & (abs(g - b) < 30) & (r > 150)
    walk = (al > 220) & ~water & (grass | sand | stone)
    h, w = walk.shape
    m = walk.reshape(h // LAND_CELL, LAND_CELL, w // LAND_CELL, LAND_CELL).mean(axis=(1, 3)) > 0.55
    m = ndimage.binary_opening(m, iterations=1)
    lab, n = ndimage.label(m)
    m = lab == (np.argmax(ndimage.sum(m, lab, range(1, n + 1))) + 1)   # 가장 큰 땅 한 덩어리
    m = ndimage.binary_erosion(ndimage.binary_fill_holes(m), iterations=1)  # 가장자리 한 칸 여유
    rows, cols = m.shape
    bits = np.packbits(m, axis=1)  # 행마다 ceil(cols/8) 바이트
    return {"cell": LAND_CELL, "cols": cols, "rows": rows, "bits": base64.b64encode(bits.tobytes()).decode()}

# 3) 마을 지도: 모래색 부지 4개 (픽셀 좌표, 1536x1024 기준)
towns = {}
for key, t in manifest["towns"].items():
    p = by_id[t["map"]]["path"]
    a = np.asarray(Image.open(A / p).convert("RGBA")).astype(int)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    m = (al > 200) & (r > 215) & (g > 170) & (g < 225) & (b > 120) & (b < 185) & (r - b > 55)
    m = ndimage.binary_opening(m, iterations=2)
    lab, n = ndimage.label(m)
    sizes = ndimage.sum(m, lab, range(1, n + 1))
    plots = []
    for i in np.argsort(sizes)[::-1][: t["plots"]]:
        ys, xs = np.where(lab == i + 1)
        plots.append({"cx": round(float(xs.mean()), 1), "cy": round(float(ys.mean()), 1),
                      "x0": int(xs.min()), "x1": int(xs.max()), "y0": int(ys.min()), "y1": int(ys.max())})
    # 앞줄 왼쪽 → 앞줄 오른쪽 → 뒷줄 왼쪽 → 뒷줄 오른쪽
    plots.sort(key=lambda q: (-round(q["cy"] / 100), q["cx"]))
    towns[key] = {"plots": plots, "mapW": 1536, "mapH": 1024, "land": land_mask(a)}

# 4) 게시판 클릭 영역 (지도 픽셀 기준, 눈으로 확인한 값)
boards = {"10min": [760, 456], "diet": [762, 452], "dorm": [756, 466], "home": [763, 447], "workout": [760, 422]}
for k, (x, y) in boards.items():
    towns[k]["board"] = {"cx": x, "cy": y, "w": 170, "h": 150}

layout = {"exteriors": exteriors, "furniture": furniture, "towns": towns}
(ROOT / "layout.js").write_text(
    "// scripts/build_layout.py 가 assets/ 이미지에서 계산해 만든 파일입니다. 직접 고치지 마세요.\n"
    "window.BAB_LAYOUT = " + json.dumps(layout, ensure_ascii=False) + ";\n", encoding="utf-8")
(ROOT / "data-fallback.js").write_text(
    "// file:// 로 열어 fetch 가 막힐 때만 쓰는 사본입니다. 원본은 assets/asset-manifest.json, assets/levels.json 입니다.\n"
    "window.BAB_FALLBACK = " + json.dumps({"manifest": manifest, "levels": levels}, ensure_ascii=False) + ";\n",
    encoding="utf-8")
print("ok", {k: len(v["plots"]) for k, v in towns.items()})
