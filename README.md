# 밥.zip 데모 앱

마을 → 내 집 외관 → 실내 꾸미기 → 게시판 → 쿠폰까지 이어지는 웹 데모입니다. 빌드 도구 없이 HTML, CSS, JS만 씁니다.

## 실행

- **가장 간단한 방법**: `index.html`을 더블클릭하면 브라우저에서 열려요.
- **권장**: 이 폴더에서 `python3 -m http.server`를 실행한 뒤 `http://localhost:8000`을 열어요. VS Code의 Live Server를 써도 돼요. 이렇게 열어야 `assets/asset-manifest.json`과 `assets/levels.json`을 직접 읽어요.
  - 더블클릭으로 열면 브라우저가 JSON 읽기를 막아서, 같은 내용을 담은 사본 `data-fallback.js`를 대신 써요.

## 폴더 구조

| 파일 | 역할 |
|---|---|
| `assets/` | 받은 에셋 패키지를 그대로 넣은 폴더 (PNG 51개, `asset-manifest.json`, `levels.json`, `prompts.txt`, `house-levels.png`) |
| `index.html`, `styles.css`, `app.js` | 앱 본체 |
| `layout.js` | 지도 부지 위치, 외관 바닥 접점, 가구 그림 영역. `scripts/build_layout.py`가 이미지에서 계산해서 만든 파일 |
| `data-fallback.js` | 더블클릭 실행용 JSON 사본 |
| `scripts/build_layout.py` | 에셋을 바꾸면 다시 실행: `python3 scripts/build_layout.py` (Pillow, numpy, scipy 필요) |
| `scripts/build_islands.py` | 큰 섬 생성. `build_layout.py` 다음에 실행. `assets_gen/`(섬 바닥, 부지를 풀로 덮은 언덕 마을, 나무 그림)과 `islands.js`를 만들어요 |
| `assets_gen/`, `islands.js` | 위 스크립트가 만든 파일. 원본 `assets/`는 건드리지 않아요 |

## 에셋 연결 규칙

- **이미지 경로**: 매니페스트의 `path`와 `levels.json`의 `exterior`·`interior`를 그대로 쓰고, 앞에 `ASSET_BASE = "assets/"`만 한 번 붙여요(`app.js` 맨 위). 단계 번호로 파일명을 조합하지 않아요. 그래서 1단계 실내는 `rooms/room_empty.png`가 돼요.
- **지도(군도)**: 마을 다섯 개가 바다 위 큰 섬(각 4800×2880)으로 한 지도에 있어요. 섬 위치는 `app.js`의 `ISLANDS`.
  - 섬 = 생성한 바닥(풀밭·절벽·길·광장) + 가운데 뒤쪽의 **언덕 마을**(원본 마을 지도에서 부지만 풀로 덮은 사본) + 나무.
  - 끌어서 이동, 마우스 휠·두 손가락으로 확대·축소. 오른쪽 아래 버튼: 확대, 축소, 내 집으로, 전체 보기.
  - 위쪽 마을 버튼은 그 섬으로 카메라만 옮겨요(구경). 집이 실제로 옮겨 가는 건 공항뿐이에요.
- **집 배치**: 부지가 없어요. 섬의 땅 아무 곳에나 앉아요. 섬마다 이웃 집 29채 + 내 집(데모용으로 같은 단계 그림을 여러 번 써요).
  - 이웃은 `buildNeighbors()`가 섬마다 같은 씨앗으로 늘 같은 자리에 지어요. 앞 세 명은 게시판 글쓴이(`NEIGHBORS`), 나머지 이름은 `NAME_POOL`.
  - 앉을 수 있는 땅은 `islands.js`의 `land`(16px 칸 비트맵): 언덕 위 땅 + 아래 풀밭에서 길·광장·나무·공항·게시판 자리를 뺀 곳.
  - 집 크기는 `relative_world_width` 비율을 따라요. 10단계 외관 그림 폭이 `REF_W`(400px).
- **내 집 옮기기**: 캐릭터 대신 집이 움직여요. 끌어서 내려놓거나, 포커스를 두고 방향키. 위치는 섬마다 `localStorage`에 저장돼요.
- **확대하면 집 안이 보여요**: 섬 전체가 보이는 배율보다 조금만 크게 확대해도 외관이 걷히고 실내와 가구가 보여요(`cutRange()`). 많이 줄였을 때만 외관이에요. 이웃 이름표는 더 확대했을 때 나와요.
- **거대 게시판**: 섬 앞쪽 광장 한가운데 `board.png`를 크게(`BOARD_W` 480px) 세웠어요. 누르면 그 마을 게시판이 열려요.
- **공항**: 섬 안 오른쪽(`islands.js`의 `airport`, 그림은 SVG). 누르면 출발 안내판이 열리고, 목적지를 고르면 집이 비행기에 실려 날아가 새 섬의 빈자리에 내려앉아요.
- **집 화면**: 집을 누르면 같은 자리에서 외관이 실내로 겹쳐 바뀌고, 실내 위에 가구 레이어가 올라가요.
  - 러그는 항상 가구 아래, 벽 선반·포스터·줄전구는 벽 높이에 놓여요.
  - 가구는 PNG 캔버스(1024px)가 아니라 실제 그림 영역 기준으로 크기를 정해요. 방이 넓은 단계일수록(`planned_grid`) 작게 보여요.
- **10단계 근정전**: 외관과 실내 PNG를 같은 정사각형 상자에 `object-fit: contain`으로 겹쳐 두고, 투명도만 바꿔 한 장씩 보여줘요.
  - 자르기, `cover`, 투명 여백 자동 제거를 하지 않아요. 그래서 아래 접점(982px)이 같은 자리에 있고 처마와 월대가 잘리지 않아요.
  - 가구 레이어도 같은 정사각형 좌표를 써요.
- **저장**: 단계별 가구 배치, 올린 식사, 반응은 브라우저 `localStorage`에 저장돼요.

## 데모용으로 정한 값 (필요하면 `app.js`에서 수정)

- `FURNITURE_SIZE`: 가구별 표시 크기 (1단계 방 기준)
- `NEIGHBORS`, `DEMO_SETS`, `SAMPLE_POSTS`: 섬별 이웃 이름·단계, 이웃 집 예시 가구, 게시판 예시 글
- `ISLANDS`, `NEIGHBOR_COUNT`, `LEVEL_BAG`, `BOARD_W`, `cutRange()`: 섬 배치, 섬마다 이웃 수와 단계 분포, 게시판 크기, 지붕이 열리는 배율
- 섬 모양·길·광장·공항·처음 앉는 자리·나무 수: `scripts/build_islands.py` 맨 위 값
- 게시판 클릭 영역 좌표: `scripts/build_layout.py`의 `boards`
- 쿠폰 금액(1,000~4,000원 랜덤), "재료 B마트에 담기" 버튼: 실제 연동 전 예시
