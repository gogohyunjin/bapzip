/* 마을 구역 랜드마크 · 기구 그림 (SVG)
 * scripts/build_islands.py 의 DISTRICTS 가 자리(x, y)와 크기(ha, hb, h)를 정하고, 여기서는 모양만 그린다.
 * 좌표: 공항·상점 그림과 같은 아이소메트릭. a = 오른쪽 위, b = 오른쪽 아래, z = 위.
 *   보이는 옆면은 a 가 작은 면(왼쪽 앞)과 b 가 큰 면(오른쪽 앞).
 * 사용: BAB_LANDMARK(item) → { w, h, ox, oy, svg }  (ox, oy = 그림 안 바닥 가운데)
 */
(function () {
  const INK = "#5A3A22";
  const f1 = (v) => +v.toFixed(1);

  function kit(ox, oy) {
    const P = (a, b, z = 0) => [ox + a + b, oy - 0.5 * a + 0.5 * b - z];
    const pts = (ps) => ps.map((p) => p.map(f1).join(",")).join(" ");
    const poly = (ps, fill, sw = 2, extra = "") =>
      `<polygon points="${pts(ps)}" fill="${fill}" stroke="${sw ? INK : "none"}" stroke-width="${sw}" stroke-linejoin="round" ${extra}/>`;
    const fA = (a, b0, b1, z0, z1, fill, sw = 2) => poly([P(a, b0, z0), P(a, b1, z0), P(a, b1, z1), P(a, b0, z1)], fill, sw);
    const fB = (b, a0, a1, z0, z1, fill, sw = 2) => poly([P(a0, b, z0), P(a1, b, z0), P(a1, b, z1), P(a0, b, z1)], fill, sw);
    const top = (a0, a1, b0, b1, z, fill, sw = 2) => poly([P(a0, b0, z), P(a1, b0, z), P(a1, b1, z), P(a0, b1, z)], fill, sw);
    const box = (a0, a1, b0, b1, z0, h, cT, cL, cR, sw = 2) =>
      fA(a0, b0, b1, z0, z0 + h, cL, sw) + fB(b1, a0, a1, z0, z0 + h, cR, sw) + top(a0, a1, b0, b1, z0 + h, cT, sw);
    const ln = (p, q, w, col = INK) =>
      `<line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
    // 테두리 있는 막대 (진한 선 위에 색 선)
    const bar = (p, q, w, col) => ln(p, q, w + 3) + ln(p, q, w, col);
    // 면 위에 붙인 그림: b 가 일정한 면(오른쪽 앞) / a 가 일정한 면(왼쪽 앞). 안쪽 좌표 (u = 가로, v = 아래)
    const onB = (b, a, z, inner, cls = "") => { const [x, y] = P(a, b, z); return `<g ${cls} transform="matrix(1,-.5,0,1,${f1(x)},${f1(y)})">${inner}</g>`; };
    const onA = (a, b, z, inner, cls = "") => { const [x, y] = P(a, b, z); return `<g ${cls} transform="matrix(1,.5,0,1,${f1(x)},${f1(y)})">${inner}</g>`; };
    const text = (s, size, fill, extra = "") =>
      `<text x="0" y="0" text-anchor="middle" font-size="${size}" font-weight="900" fill="${fill}" font-family="Pretendard, 'Apple SD Gothic Neo', sans-serif" ${extra}>${s}</text>`;
    const shadow = (ha, hb, pad = 14) => top(-ha - pad, ha + pad, -hb - pad, hb + pad, 0, "rgba(42,33,27,.16)", 0);
    // 세운 원통 (반지름 아래 r0 · 위 r1, 높이 z0~z1): 땅의 원은 화면에서 가로 r√2, 세로 r√2/2 타원
    const cyl = (r0, r1, z0, z1, side, topFill, sw = 2) => {
      const [cx, yb] = P(0, 0, z0), yt = P(0, 0, z1)[1], k = Math.SQRT2;
      const rb = r0 * k, rt = r1 * k;
      return `<path d="M${f1(cx - rt)} ${f1(yt)} L${f1(cx - rb)} ${f1(yb)} A${f1(rb)} ${f1(rb / 2)} 0 0 0 ${f1(cx + rb)} ${f1(yb)} L${f1(cx + rt)} ${f1(yt)} Z" fill="${side}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>` +
        (topFill ? `<ellipse cx="${f1(cx)}" cy="${f1(yt)}" rx="${f1(rt)}" ry="${f1(rt / 2)}" fill="${topFill}" stroke="${INK}" stroke-width="${sw}"/>` : "");
    };
    return { P, poly, fA, fB, top, box, ln, bar, onB, onA, text, shadow, cyl };
  }

  const shade = (hex, k) => {
    const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(Math.min(255, v * k)));
    return `rgb(${c.join(",")})`;
  };
  const GLASS = "#9FD7F2", METAL = "#9AA3AD", DARK = "#2E333B", DARK2 = "#3D434C";

  // kind → [기본 ha, hb, 위로 솟는 높이, 그리기]
  const KINDS = {
    /* ----- 운동장 ----- */
    bleacher: [380, 40, 60, (k, it) => {
      const { ha } = it; let s = "";
      for (let i = 2; i >= 0; i--) {
        const b0 = 40 - (i + 1) * 27, b1 = 40 - i * 27, h = 16 * (i + 1);
        s += k.box(-ha, ha, b0, b1, 0, h, i % 2 ? "#F2F2F2" : "#4C8DF6", "#C9CDD3", i % 2 ? "#D6DADF" : "#3B72C9", 1.5);
      }
      return s;
    }],
    goal: [40, 70, 60, (k, it) => {
      const d = 36 * (it.dir || 1), H = 48, W = 64;
      const net = k.poly([k.P(0, -W, H), k.P(0, W, H), k.P(d, W, 0), k.P(d, -W, 0)], "rgba(255,255,255,.35)", 1) +
        k.poly([k.P(0, -W, H), k.P(0, -W, 0), k.P(d, -W, 0)], "rgba(255,255,255,.3)", 1) +
        k.poly([k.P(0, W, H), k.P(0, W, 0), k.P(d, W, 0)], "rgba(255,255,255,.3)", 1);
      let grid = "";
      for (let b = -W + 16; b < W; b += 16) grid += k.ln(k.P(0, b, H), k.P(d, b, 0), 1, "rgba(90,58,34,.45)");
      const frame = k.bar(k.P(0, -W, 0), k.P(0, -W, H), 4, "#fff") + k.bar(k.P(0, W, 0), k.P(0, W, H), 4, "#fff") + k.bar(k.P(0, -W, H), k.P(0, W, H), 4, "#fff");
      return d > 0 ? net + grid + frame : frame + net + grid;
    }],
    pullup: [20, 110, 80, (k) => {
      let s = "";
      const posts = [-100, -34, 32, 98], hs = [52, 64, 76];
      for (let i = 0; i < 3; i++) s += k.bar(k.P(0, posts[i], hs[i]), k.P(0, posts[i + 1], hs[i]), 3, METAL);
      posts.forEach((b, i) => { s += k.bar(k.P(0, b, 0), k.P(0, b, Math.max(hs[Math.max(i - 1, 0)], hs[Math.min(i, 2)])), 4, "#E8533A"); });
      return s;
    }],
    flag: [30, 80, 180, (k) =>
      k.bar(k.P(0, 0, 0), k.P(0, 0, 170), 3, "#D6DCE0") +
      k.poly([k.P(0, 0, 166), k.P(0, 70, 158), k.P(0, 70, 120), k.P(0, 0, 128)], "#2B5D8A", 2) +
      k.onA(0, 35, 136, `<circle cx="0" cy="0" r="10" fill="#FFD86B" stroke="${INK}" stroke-width="1.5"/>`)],

    /* ----- 10분 광장 ----- */
    microwave: [300, 200, 420, (k, it) => {
      const { ha, hb, h } = it;
      let s = k.shadow(ha, hb, 20);
      for (const [a, b] of [[-ha + 20, -hb + 20], [ha - 40, -hb + 20], [-ha + 20, hb - 40], [ha - 40, hb - 40]]) s += k.box(a, a + 20, b, b + 20, 0, 18, DARK, DARK2, DARK);
      s += k.box(-ha, ha, -hb, hb, 18, h - 18, "#F6F7F9", "#DADEE3", "#ECEEF1");
      for (let b = -hb + 40; b < hb - 30; b += 26) s += k.fA(-ha, b, b + 12, h - 120, h - 40, "#B9C0C8", 1);   // 옆 통풍구
      // 문 + 창 (빛나는 안쪽)
      s += k.fB(hb, -ha + 22, 112, 40, h - 22, "#3A4350", 2.5);
      s += k.fB(hb, -ha + 48, 86, 70, h - 52, "#FFB84D", 1.5);
      s += k.fB(hb, -ha + 48, 86, 70, h - 52, "url(#mwGlow)", 0);
      // 안의 그릇 + 김
      const bw = k.P(-90, hb, 110);
      s += `<ellipse cx="${f1(bw[0])}" cy="${f1(bw[1] + 18)}" rx="96" ry="22" fill="#E59B3C" opacity=".7"/>`;
      s += `<path d="M${f1(bw[0] - 60)} ${f1(bw[1] - 30)} Q${f1(bw[0])} ${f1(bw[1] + 40)} ${f1(bw[0] + 60)} ${f1(bw[1] - 30)} Z" fill="#FFF7EA" stroke="${INK}" stroke-width="2"/>`;
      s += `<ellipse cx="${f1(bw[0])}" cy="${f1(bw[1] - 30)}" rx="60" ry="14" fill="#F2C14E" stroke="${INK}" stroke-width="2"/>`;
      s += `<g class="steam">` + [-24, 0, 24].map((dx) => `<path d="M${f1(bw[0] + dx)} ${f1(bw[1] - 44)} q-10 -16 0 -32 q10 -16 0 -32" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"/>`).join("") + `</g>`;
      // 유리 반사
      s += k.poly([k.P(-ha + 70, hb, h - 56), k.P(-ha + 120, hb, h - 56), k.P(-ha + 30 + 140, hb, 74), k.P(-ha + 30 + 90, hb, 74)], "rgba(255,255,255,.28)", 0);
      // 손잡이
      s += k.box(92, 106, hb, hb + 16, 110, 170, "#C9CED4", "#B2B8BF", "#DDE1E5", 1.5);
      // 조작판: 시간 표시 · 버튼 · 시작
      s += k.fB(hb, 134, 280, 286, 344, "#1C2620", 2);
      s += k.onB(hb, 207, 300, k.text("10:00", 42, "#7CFF9B", 'class="lm-clock" font-family="ui-monospace, Menlo, monospace"'));
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
        const a = 146 + c * 44, z = 236 - r * 40;
        s += k.fB(hb, a, a + 32, z, z + 26, "#D5D9DE", 1.2);
      }
      s += k.fB(hb, 146, 266, 56, 104, "#2FA36B", 2);
      s += k.onB(hb, 206, 70, k.text("시작", 26, "#fff"));
      return `<defs><linearGradient id="mwGlow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7A0" stop-opacity=".9"/><stop offset="1" stop-color="#FF8A3D" stop-opacity=".2"/></linearGradient></defs>` + s;
    }],
    timer: [150, 90, 420, (k) => {
      const R = 170, Z = 230;
      let s = k.shadow(110, 70, 10);
      s += k.box(-90, 90, -56, 56, 0, 34, "#8C5B36", "#B07A4C", "#9A6A40");
      s += k.box(-24, 24, -16, 16, 34, 30, DARK2, DARK, DARK2, 1.5);
      // 두께: 뒤에서 앞으로 겹친 원판
      for (let b = -30; b < 0; b += 3) s += k.onB(b, 0, Z, `<circle r="${R}" fill="#B8402B"/>`);
      s += k.onB(-30, 0, Z, `<circle r="${R}" fill="none" stroke="${INK}" stroke-width="2"/>`);
      let face = `<circle r="${R}" fill="#E8533A" stroke="${INK}" stroke-width="3"/>` +
        `<circle r="${R - 26}" fill="#FFFBF2" stroke="${INK}" stroke-width="2.5"/>` +
        `<path class="lm-wedge" d="" fill="#FF8A5B" opacity=".85"/>`;
      for (let m = 0; m < 60; m++) {
        const t = (m * 6 * Math.PI) / 180, r0 = R - 30, r1 = r0 - (m % 5 ? 10 : 20);
        face += `<line x1="${f1(Math.sin(t) * r0)}" y1="${f1(-Math.cos(t) * r0)}" x2="${f1(Math.sin(t) * r1)}" y2="${f1(-Math.cos(t) * r1)}" stroke="${INK}" stroke-width="${m % 5 ? 1.5 : 3}"/>`;
        if (m % 10 === 0) face += `<text x="${f1(Math.sin(t) * (r0 - 42))}" y="${f1(-Math.cos(t) * (r0 - 42) + 9)}" text-anchor="middle" font-size="${m === 10 ? 30 : 24}" font-weight="900" fill="${m === 10 ? "#E8533A" : INK}" font-family="Pretendard, sans-serif">${m}</text>`;
      }
      face += `<circle r="30" fill="#E8533A" stroke="${INK}" stroke-width="2.5"/><rect x="-6" y="-26" width="12" height="52" rx="5" fill="#FFFBF2" stroke="${INK}" stroke-width="1.5"/>`;
      face += `<path d="M-12 ${-R - 6} L12 ${-R - 6} L0 ${-R + 18} Z" fill="${INK}"/>`;   // 위 바늘(고정)
      face += `<text x="0" y="${R - 46}" text-anchor="middle" font-size="22" font-weight="900" fill="${INK}" font-family="Pretendard, sans-serif">10분 타이머</text>`;
      s += k.onB(0, 0, Z, face);
      // 위 종
      const bt = k.P(0, -14, Z + R + 4);
      s += `<path d="M${f1(bt[0] - 26)} ${f1(bt[1] + 6)} Q${f1(bt[0])} ${f1(bt[1] - 40)} ${f1(bt[0] + 26)} ${f1(bt[1] + 6)} Z" fill="#F2C14E" stroke="${INK}" stroke-width="2"/>`;
      return s;
    }],
    cupnoodle: [100, 100, 260, (k) => {
      let s = k.shadow(80, 80, 12);
      s += k.cyl(70, 92, 0, 190, "#FBF7EF", null);
      // 빨간 띠
      const r = (z) => 70 + (22 * z) / 190;
      const [cx] = k.P(0, 0, 0), yb = k.P(0, 0, 70)[1], yt = k.P(0, 0, 124)[1], K = Math.SQRT2;
      s += `<path d="M${f1(cx - r(124) * K)} ${f1(yt)} L${f1(cx - r(70) * K)} ${f1(yb)} A${f1(r(70) * K)} ${f1(r(70) * K / 2)} 0 0 0 ${f1(cx + r(70) * K)} ${f1(yb)} L${f1(cx + r(124) * K)} ${f1(yt)} A${f1(r(124) * K)} ${f1(r(124) * K / 2)} 0 0 1 ${f1(cx - r(124) * K)} ${f1(yt)} Z" fill="#E8533A" stroke="${INK}" stroke-width="2"/>`;
      s += `<text x="${f1(cx)}" y="${f1(yb + 6)}" text-anchor="middle" font-size="40" font-weight="900" fill="#fff" font-family="Pretendard, sans-serif">라면</text>`;
      // 윗면: 면 + 반쯤 열린 뚜껑
      const [tx, ty] = k.P(0, 0, 190), rt = 92 * K;
      s += `<ellipse cx="${f1(tx)}" cy="${f1(ty)}" rx="${f1(rt)}" ry="${f1(rt / 2)}" fill="#F7E2A8" stroke="${INK}" stroke-width="2"/>`;
      s += `<ellipse cx="${f1(tx)}" cy="${f1(ty + 4)}" rx="${f1(rt - 14)}" ry="${f1(rt / 2 - 9)}" fill="#F2C14E" stroke="#C99A2E" stroke-width="2" stroke-dasharray="10 8"/>`;
      s += `<path d="M${f1(tx - rt + 8)} ${f1(ty - 6)} Q${f1(tx - 40)} ${f1(ty - 120)} ${f1(tx + 70)} ${f1(ty - 70)} Q${f1(tx + 30)} ${f1(ty - 30)} ${f1(tx + 20)} ${f1(ty - 20)} Z" fill="#D9DDE2" stroke="${INK}" stroke-width="2"/>`;
      s += k.bar([tx + 10, ty + 10], [tx + 90, ty - 140], 5, "#C98F5A") + k.bar([tx + 30, ty + 12], [tx + 118, ty - 124], 5, "#C98F5A");
      s += `<g class="steam">` + [-40, 0, 40].map((dx) => `<path d="M${f1(tx + dx)} ${f1(ty - 30)} q-10 -18 0 -36 q10 -18 0 -36" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".8"/>`).join("") + `</g>`;
      return s;
    }],

    /* ----- 야외 헬스장 (지나갈 수 있음) ----- */
    treadmill: [80, 40, 110, (k) => {
      let s = k.shadow(76, 32, 6);
      s += k.box(-76, 76, -30, 30, 0, 14, DARK, DARK2, DARK);
      s += k.top(-70, 62, -22, 22, 14, "#1B1E23", 1);
      s += k.box(58, 66, -32, -24, 14, 70, METAL, "#B6BDC5", METAL, 1.5) + k.box(58, 66, 24, 32, 14, 70, METAL, "#B6BDC5", METAL, 1.5);
      s += k.box(50, 72, -36, 36, 84, 14, "#4C5560", "#5A6470", "#46505B");
      s += k.fA(50, -22, 22, 87, 96, "#7FE0A8", 1);
      s += k.bar(k.P(20, -32, 76), k.P(60, -32, 84), 3, "#E8533A") + k.bar(k.P(20, 32, 76), k.P(60, 32, 84), 3, "#E8533A");
      return s;
    }],
    bike: [60, 30, 90, (k) => {
      let s = k.shadow(50, 18, 6);
      s += k.box(-44, 44, -10, 10, 0, 8, DARK, DARK2, DARK, 1.5);
      s += k.onB(0, 26, 34, `<circle r="26" fill="${DARK2}" stroke="${INK}" stroke-width="2"/><circle r="9" fill="${METAL}"/>`);
      s += k.bar(k.P(-22, 0, 8), k.P(-22, 0, 58), 5, "#E8533A") + k.bar(k.P(-22, 0, 30), k.P(26, 0, 34), 5, "#E8533A") + k.bar(k.P(26, 0, 34), k.P(34, 0, 74), 5, "#E8533A");
      s += k.box(-34, -10, -9, 9, 58, 7, DARK, DARK2, DARK, 1.5);
      s += k.bar(k.P(34, -18, 74), k.P(34, 18, 74), 4, DARK2);
      return s;
    }],
    bench: [60, 90, 80, (k) => {
      let s = k.shadow(56, 30, 8);
      const plate = (b) => k.onB(b, -44, 58, `<circle r="25" fill="#2E333B" stroke="${INK}" stroke-width="2"/><circle r="6" fill="${METAL}"/>`);
      s += k.bar(k.P(-44, -34, 0), k.P(-44, -34, 64), 4, DARK2);
      s += plate(-70) + plate(-62);
      s += k.bar(k.P(-44, -84, 58), k.P(-44, 84, 58), 4, "#C9CED4");
      s += k.bar(k.P(-44, 34, 0), k.P(-44, 34, 64), 4, DARK2);
      s += k.bar(k.P(-20, 0, 0), k.P(-20, 0, 22), 4, DARK2) + k.bar(k.P(30, 0, 0), k.P(30, 0, 22), 4, DARK2);
      s += k.box(-54, 36, -13, 13, 22, 9, "#C8452E", "#A83A26", "#B8402B", 1.5);
      s += plate(62) + plate(70);
      return s;
    }],
    squat: [60, 90, 150, (k) => {
      let s = k.shadow(48, 48, 6);
      const post = (a, b) => k.bar(k.P(a, b, 0), k.P(a, b, 132), 5, DARK2);
      const plate = (b) => k.onB(b, 0, 92, `<circle r="30" fill="#C8452E" stroke="${INK}" stroke-width="2"/><circle r="7" fill="${METAL}"/>`);
      s += post(40, -40) + post(-40, -40) + post(40, 40);
      s += k.bar(k.P(40, -40, 132), k.P(-40, -40, 132), 4, DARK2) + k.bar(k.P(40, -40, 132), k.P(40, 40, 132), 4, DARK2);
      s += plate(-72) + plate(-64);
      s += k.bar(k.P(0, -90, 92), k.P(0, 90, 92), 4, "#C9CED4");
      s += post(-40, 40);
      s += k.bar(k.P(-40, 40, 132), k.P(-40, -40, 132), 4, DARK2) + k.bar(k.P(-40, 40, 132), k.P(40, 40, 132), 4, DARK2);
      s += plate(64) + plate(72);
      return s;
    }],
    bag: [40, 40, 170, (k) => {
      let s = k.shadow(30, 30, 6);
      s += k.box(10, 50, -20, 20, 0, 8, DARK, DARK2, DARK, 1.5);
      s += k.bar(k.P(30, 0, 8), k.P(30, 0, 160), 5, DARK2) + k.bar(k.P(30, 0, 160), k.P(-14, 0, 160), 5, DARK2);
      s += k.ln(k.P(-14, 0, 160), k.P(-14, 0, 134), 2, DARK2);
      const g = kit(k.P(-14, 0, 0)[0], k.P(-14, 0, 0)[1]);
      s += g.cyl(18, 18, 52, 134, "#C8452E", "#A83A26");
      s += g.cyl(18.5, 18.5, 84, 96, "#2E333B", null, 1);
      return s;
    }],
    dumbbells: [110, 30, 70, (k) => {
      let s = k.shadow(100, 24, 6);
      s += k.bar(k.P(-96, 0, 0), k.P(-96, 0, 50), 4, DARK2) + k.bar(k.P(96, 0, 0), k.P(96, 0, 50), 4, DARK2);
      s += k.box(-100, 100, -22, -8, 44, 5, METAL, "#B6BDC5", METAL, 1.5) + k.box(-100, 100, 4, 18, 20, 5, METAL, "#B6BDC5", METAL, 1.5);
      const db = (a, b, z, r, c) => k.bar(k.P(a, b - 10, z), k.P(a, b + 10, z), 3, METAL) +
        k.onB(b - 10, a, z, `<circle r="${r}" fill="${c}" stroke="${INK}" stroke-width="1.5"/>`) + k.onB(b + 10, a, z, `<circle r="${r}" fill="${c}" stroke="${INK}" stroke-width="1.5"/>`);
      for (let i = 0; i < 6; i++) s += db(-80 + i * 32, -15, 56, 6 + i * .6, DARK);
      for (let i = 0; i < 5; i++) s += db(-72 + i * 36, 11, 32, 8 + i * .8, i % 2 ? "#C8452E" : DARK);
      return s;
    }],
    kettlebells: [70, 30, 50, (k) => {
      let s = "";
      [["#2E333B", -54], ["#E8533A", -18], ["#4C8DF6", 18], ["#F2C14E", 54]].forEach(([c, a]) => {
        const [x, y] = k.P(a, 0, 14);
        s += `<path d="M${x - 9} ${y - 10} Q${x} ${y - 30} ${x + 9} ${y - 10}" fill="none" stroke="${INK}" stroke-width="6"/>`;
        s += `<path d="M${x - 9} ${y - 10} Q${x} ${y - 30} ${x + 9} ${y - 10}" fill="none" stroke="${c}" stroke-width="3"/>`;
        s += `<circle cx="${x}" cy="${y}" r="15" fill="${c}" stroke="${INK}" stroke-width="2"/>`;
      });
      return s;
    }],
    mat: [70, 30, 10, (k, it) => k.box(-64, 64, -24, 24, 0, 3, it.c || "#7CC4E8", shade(it.c || "#7CC4E8", .8), shade(it.c || "#7CC4E8", .88), 1.5)],
    cones: [180, 20, 40, (k) => {
      let s = "";
      for (let a = -160; a <= 160; a += 80) {
        const [x, y] = k.P(a, 0, 0);
        s += `<path d="M${x - 12} ${y} L${x} ${y - 30} L${x + 12} ${y} Z" fill="#FF8A3D" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M${x - 7} ${y - 12} L${x + 7} ${y - 12}" stroke="#fff" stroke-width="4"/>`;
      }
      return s;
    }],

    /* ----- 편의점 (지나갈 수 있음) ----- */
    shelf: [220, 40, 110, (k) => {
      const ha = 220, hb = 36, H = 96;
      let s = k.shadow(ha, hb, 8);
      s += k.box(-ha, ha, -hb, hb, 0, H, "#E9ECEF", "#D3D8DD", "#F4F6F8");
      const C = ["#E8533A", "#F2C14E", "#4C8DF6", "#2FA36B", "#F49AC1", "#FF8A3D", "#8E6CC8", "#5BC0BE"];
      for (const [i, z] of [[0, 10], [1, 40], [2, 70]].map(([i, z]) => [i, z])) {
        s += k.fB(hb, -ha + 6, ha - 6, z - 2, z, "#AEB6BE", 0);                         // 선반 판
        for (let a = -ha + 10, j = i * 3; a + 22 <= ha - 8; a += 26, j++) s += k.fB(hb, a, a + 20, z, z + 20 + (j % 3) * 2, C[j % C.length], 1);
        for (let b = -hb + 6, j = i; b + 14 <= hb - 4; b += 18, j++) s += k.fA(-ha, b, b + 12, z, z + 18, C[(j + 3) % C.length], 1);
      }
      s += k.fB(hb, -ha + 6, ha - 6, H - 14, H - 4, "#F2C14E", 1);                         // 가격표 띠
      return s;
    }],
    fridge: [100, 45, 190, (k) => {
      const ha = 100, hb = 42, H = 180;
      let s = k.shadow(ha, hb, 8);
      s += k.box(-ha, ha, -hb, hb, 0, H, "#DDE3E8", "#C4CCD3", "#E7ECF0");
      s += k.fB(hb, -ha + 8, ha - 8, 10, H - 26, "#2C3A47", 2);
      const C = ["#E8533A", "#4C8DF6", "#F2C14E", "#2FA36B", "#F49AC1", "#FFFFFF"];
      for (let r = 0; r < 4; r++) for (let a = -ha + 14, j = r; a + 10 <= ha - 12; a += 14, j++) {
        const z = 18 + r * 36; s += k.fB(hb, a, a + 9, z, z + 26, C[j % C.length], .8);
      }
      s += k.fB(hb, -ha + 8, ha - 8, 10, H - 26, "rgba(170,220,255,.25)", 0);
      s += k.fB(hb, -ha + 8, ha - 8, H - 22, H - 4, "#4C8DF6", 1.5);
      s += k.onB(hb, 0, H - 8, k.text("음료", 15, "#fff"));
      return s;
    }],
    freezer: [110, 55, 80, (k) => {
      const ha = 110, hb = 52, H = 62;
      let s = k.shadow(ha, hb, 8);
      s += k.box(-ha, ha, -hb, hb, 0, H, "#BFE6F7", "#E9EDF0", "#F7F9FA");
      const C = ["#F49AC1", "#FFE7A0", "#8B5A3C", "#7CC4E8", "#A8D672", "#FFFFFF"];
      for (let a = -ha + 14, j = 0; a < ha - 14; a += 24) for (let b = -hb + 10; b < hb - 10; b += 22, j++)
        s += k.top(a, a + 18, b, b + 14, H - 6, C[j % C.length], .8);
      s += k.top(-ha + 4, ha - 4, -hb + 4, hb - 4, H, "rgba(190,230,250,.35)", 1.5);
      s += k.fB(hb, -60, 60, 18, 42, "#4C8DF6", 1);
      s += k.onB(hb, 0, 26, k.text("아이스크림", 13, "#fff"));
      return s;
    }],
    counter: [200, 60, 120, (k) => {
      const ha = 200, hb = 56, H = 70;
      let s = k.shadow(ha, hb, 10);
      s += k.box(-ha, ha, -hb, hb, 0, H, "#F4E9D6", "#C98F5A", "#B07A4C");
      s += k.fB(hb, -ha + 10, ha - 10, 20, 50, "#2FA36B", 1.5);
      s += k.onB(hb, 0, 28, k.text("계산대", 22, "#fff"));
      s += k.box(-60, -10, -30, 10, H, 8, DARK2, DARK, DARK2, 1.5) + k.box(-50, -20, -20, -10, H + 8, 40, DARK2, DARK, DARK2, 1.5);
      s += k.fA(-50, -20, -10, H + 18, H + 44, "#7FE0A8", 1);                                // 계산 화면
      s += k.box(60, 90, -20, 10, H, 14, DARK, DARK2, DARK, 1.5);                              // 카드 단말기
      s += k.box(120, 180, -40, 30, H, 26, "#E8533A", "#C8452E", "#B8402B", 1.5);             // 진열 바구니
      return s;
    }],
    coffee: [40, 40, 130, (k) => {
      let s = k.shadow(36, 36, 6);
      s += k.box(-36, 36, -32, 32, 0, 110, "#3A3F47", "#2E333B", "#454B54");
      s += k.fB(32, -26, 26, 60, 96, "#C98F5A", 1.5);
      s += k.onB(32, 0, 72, k.text("COFFEE", 12, "#fff"));
      s += k.box(-10, 10, 26, 40, 20, 16, "#FFF7EA", "#E9DCC3", "#F4E9D6", 1);
      return s;
    }],
    hotbar: [60, 45, 110, (k) => {
      let s = k.shadow(56, 42, 6);
      s += k.box(-56, 56, -40, 40, 0, 64, "#C9CED4", "#B2B8BF", "#DDE1E5");
      s += k.top(-50, 50, -34, 34, 64, "#E9A15A", 1.5);
      for (let a = -36; a <= 36; a += 18) s += k.bar(k.P(a, 0, 64), k.P(a + 4, 0, 100), 2, "#C98F5A") + k.bar(k.P(a + 2, 0, 74), k.P(a + 3, 0, 92), 5, "#E8C07A");
      s += k.fB(40, -46, 46, 22, 46, "#E8533A", 1.5);
      s += k.onB(40, 0, 30, k.text("어묵 · 핫바", 13, "#fff"));
      s += `<g class="steam">` + [-20, 20].map((dx) => { const [x, y] = k.P(dx, 0, 104); return `<path d="M${x} ${y} q-6 -10 0 -20 q6 -10 0 -20" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/>`; }).join("") + `</g>`;
      return s;
    }],

    /* ----- 아파트 단지 ----- */
    apartment: [200, 80, 560, (k, it) => {
      const { ha, hb, h } = it;
      let s = k.shadow(ha, hb, 18);
      s += k.box(-ha, ha, -hb, hb, 0, h, "#CFC7BA", "#F1E8D9", "#FBF6EC");
      s += k.fB(hb, -ha, ha, 0, 40, "#D8CDBD", 2) + k.fA(-ha, -hb, hb, 0, 40, "#D0C4B2", 2);   // 1층 필로티
      for (let z = 44; z + 30 <= h - 16; z += 34) {
        for (let a = -ha + 14; a + 44 <= ha - 8; a += 56) s += k.fB(hb, a, a + 44, z + 6, z + 26, GLASS, 1);
        s += k.fB(hb, -ha, ha, z, z + 3, "#E2D6C2", 0);
        s += k.fA(-ha, hb - 34, hb - 14, z + 6, z + 26, GLASS, 1);
      }
      s += k.fA(-ha, -hb + 12, -hb + 30, 40, h - 8, "#2FA36B", 1.5);                          // 옆벽 색 띠
      s += k.onA(-ha, 12, h - 70, k.text(it.label || "101", 64, "#4F6170"));
      s += k.onA(-ha, 12, h - 108, k.text("동", 30, "#4F6170"));
      // 현관 차양
      s += k.box(-30, 30, hb, hb + 26, 36, 6, "#2FA36B", "#25875A", "#1E7049", 1.5) + k.fB(hb, -20, 20, 0, 34, "#6B4A2E", 1.5);
      // 옥상 기계실 + 이름
      s += k.box(-70, 70, -40, 40, h, 44, "#E8DFD0", "#DCCFBC", "#EFE6D6");
      s += k.onB(40, 0, h + 14, k.text("밥.zip", 24, "#2FA36B"));
      return s;
    }],
    slide: [60, 140, 120, (k) => {
      let s = k.shadow(30, 30, 6);
      for (const [a, b] of [[24, -24], [-24, -24], [24, 24]]) s += k.bar(k.P(a, b, 0), k.P(a, b, 62), 4, "#F2C14E");
      s += k.box(-26, 26, -26, 26, 58, 6, "#4C8DF6", "#3B72C9", "#3566B6", 1.5);
      s += k.poly([k.P(-26, 26, 64), k.P(26, 26, 64), k.P(0, 0, 104)], "#E8533A", 2) + k.poly([k.P(-26, -26, 64), k.P(-26, 26, 64), k.P(0, 0, 104)], "#C8452E", 2);
      s += k.bar(k.P(-24, 24, 0), k.P(-24, 24, 62), 4, "#F2C14E");
      for (let z = 12; z < 58; z += 12) s += k.bar(k.P(-34, -16, z), k.P(-34, 16, z), 2.5, "#F2C14E");   // 사다리
      s += k.bar(k.P(-34, -16, 0), k.P(-34, -16, 60), 3, "#F2C14E") + k.bar(k.P(-34, 16, 0), k.P(-34, 16, 60), 3, "#F2C14E");
      s += k.poly([k.P(-16, 26, 60), k.P(16, 26, 60), k.P(16, 130, 4), k.P(-16, 130, 4)], "#2FA36B", 2);
      s += k.bar(k.P(16, 26, 66), k.P(16, 130, 10), 3, "#25875A");
      return s;
    }],
    swings: [90, 40, 110, (k) => {
      let s = "";
      const leg = (a) => k.bar(k.P(a, -34, 0), k.P(a, 0, 96), 4, "#E8533A") + k.bar(k.P(a, 34, 0), k.P(a, 0, 96), 4, "#E8533A");
      s += leg(80);
      s += k.bar(k.P(-80, 0, 96), k.P(80, 0, 96), 4, "#E8533A");
      for (const [a, c] of [[38, "#4C8DF6"], [-30, "#F2C14E"]]) {
        s += k.ln(k.P(a - 12, 0, 96), k.P(a - 12, 6, 30), 1.5) + k.ln(k.P(a + 12, 0, 96), k.P(a + 12, 6, 30), 1.5);
        s += k.box(a - 14, a + 14, 0, 12, 27, 4, c, shade(c, .8), shade(c, .9), 1.5);
      }
      s += leg(-80);
      return s;
    }],
    jungle: [70, 70, 110, (k) => {
      let s = "", G = [-60, -20, 20, 60], Z = [0, 40, 80];
      const col = (i) => (i % 2 ? "#2FA36B" : "#F2C14E");
      // 뒤에서 앞으로
      for (const z of Z) for (const b of G) s += k.bar(k.P(-60, b, z), k.P(60, b, z), 2.5, col(Z.indexOf(z)));
      for (const z of Z) for (const a of G) s += k.bar(k.P(a, -60, z), k.P(a, 60, z), 2.5, col(Z.indexOf(z) + 1));
      for (const a of G) for (const b of G) s += k.bar(k.P(a, b, 0), k.P(a, b, 80), 2.5, "#4C8DF6");
      return s;
    }],
    seesaw: [100, 30, 60, (k) => {
      let s = k.poly([k.P(0, -14, 0), k.P(0, 14, 0), k.P(0, 0, 24)], "#4C8DF6", 2);
      s += k.poly([k.P(-90, -10, 4), k.P(90, -10, 44), k.P(90, 10, 44), k.P(-90, 10, 4)], "#F2C14E", 2);
      for (const [a, z] of [[-74, 8], [74, 40]]) s += k.bar(k.P(a, -10, z), k.P(a, -10, z + 16), 3, "#E8533A") + k.bar(k.P(a, 10, z), k.P(a, 10, z + 16), 3, "#E8533A") + k.bar(k.P(a, -10, z + 16), k.P(a, 10, z + 16), 3, "#E8533A");
      return s;
    }],
    car: [70, 40, 70, (k, it) => {
      const c = it.c || "#E8533A";
      let s = k.shadow(58, 30, 6);
      s += k.box(-60, 60, -28, 28, 10, 24, c, shade(c, .82), shade(c, .92));
      s += k.box(-32, 28, -24, 24, 34, 22, shade(c, 1.05), GLASS, "#86C3E2", 1.5);
      s += k.top(-32, 28, -24, 24, 56, c, 1.5);
      for (const [a, b] of [[-36, 28], [38, 28]]) { const [x, y] = k.P(a, b, 10); s += `<ellipse cx="${x}" cy="${y}" rx="11" ry="9" fill="${DARK}" stroke="${INK}" stroke-width="1.5"/>`; }
      s += k.fA(-60, -18, -6, 18, 26, "#FFE7A0", 1) + k.fA(-60, 6, 18, 18, 26, "#FFE7A0", 1);
      return s;
    }],
    lamp: [16, 16, 130, (k) => {
      const [x, y] = k.P(0, 0, 118);
      return k.shadow(10, 10, 4) + k.bar(k.P(0, 0, 0), k.P(0, 0, 112), 4, "#4F5B66") +
        `<circle cx="${x}" cy="${y}" r="13" fill="#FFE7A0" stroke="${INK}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="26" fill="#FFE7A0" opacity=".25"/>`;
    }],
  };

  // 캠퍼스 건물: 실제 바닥 모양(poly, 섬 px)을 세워 올린다. 보이는 벽(화면 아래쪽을 보는 면)만 뒤에서 앞으로
  const BLD = {
    brick: { roof: "#7C8288", wall: [196, 102, 72], win: "#A9D8F0", band: "#EAD9C0" },
    stone: { roof: "#6E7378", wall: [214, 206, 192], win: "#9CCBE6", band: "#BDB3A2" },
    cream: { roof: "#8A6E5A", wall: [238, 222, 196], win: "#A9D8F0", band: "#C46B4A" },
    amph: { roof: "#CFC6B4", wall: [190, 180, 162], win: null, band: null },
  };
  function drawBuilding(it, ox, oy) {
    const st = BLD[it.c] || BLD.brick, H = it.h, lv = it.lv || 1;
    const pts = it.poly.map(([x, y]) => [ox + x, oy + y]);
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; area += x1 * y2 - x2 * y1; }
    const sgn = area > 0 ? 1 : -1;
    const P = (p, z) => `${f1(p[0])},${f1(p[1] - z)}`;
    const walls = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length], ex = q[0] - p[0], ey = q[1] - p[1], len = Math.hypot(ex, ey);
      if (len < 1) continue;
      const nx = (sgn * ey) / len, ny = (-sgn * ex) / len;     // 바깥쪽 법선 (화면 좌표)
      if (ny <= 0.02) continue;                                 // 뒤쪽 벽은 안 보인다
      walls.push({ p, q, nx, ny, len, d: Math.max(p[1], q[1]) });
    }
    walls.sort((a, b) => a.d - b.d);
    let s = `<polygon points="${pts.map((p) => `${f1(p[0] + 10)},${f1(p[1] + 6)}`).join(" ")}" fill="rgba(42,33,27,.18)"/>`;
    for (const w of walls) {
      const k = 0.78 + 0.22 * Math.max(0, -w.nx) + 0.06 * w.ny;   // 왼쪽을 보는 벽이 밝다
      const col = `rgb(${st.wall.map((v) => Math.round(Math.min(255, v * k))).join(",")})`;
      s += `<polygon points="${P(w.p, 0)} ${P(w.q, 0)} ${P(w.q, H)} ${P(w.p, H)}" fill="${col}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`;
      if (st.win && w.len > 18) {
        const fl = H / lv, dash = Math.max(6, Math.min(14, w.len / 6));
        for (let L = 0; L < lv; L++) {
          const z = L * fl + fl * 0.55, t0 = Math.min(0.12, 8 / w.len), a = [w.p[0] + (w.q[0] - w.p[0]) * t0, w.p[1] + (w.q[1] - w.p[1]) * t0], b = [w.q[0] - (w.q[0] - w.p[0]) * t0, w.q[1] - (w.q[1] - w.p[1]) * t0];
          s += `<line x1="${f1(a[0])}" y1="${f1(a[1] - z)}" x2="${f1(b[0])}" y2="${f1(b[1] - z)}" stroke="${st.win}" stroke-width="${f1(fl * 0.42)}" stroke-dasharray="${f1(dash)} ${f1(dash * 0.55)}"/>`;
        }
        if (lv > 1) s += `<line x1="${f1(w.p[0])}" y1="${f1(w.p[1] - fl * 0.12)}" x2="${f1(w.q[0])}" y2="${f1(w.q[1] - fl * 0.12)}" stroke="${st.band}" stroke-width="3"/>`;
      }
    }
    s += `<polygon points="${pts.map((p) => P(p, H)).join(" ")}" fill="${st.roof}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
    if (it.c === "amph") {        // 노천극장: 둥근 계단 객석
      const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length - H;
      for (const r of [0.75, 0.5, 0.28]) s += `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(70 * r)}" ry="${f1(35 * r)}" fill="none" stroke="#A89C86" stroke-width="5"/>`;
    }
    if (it.tower) {              // 학술정보원 지붕 위 네 면 시계탑
      const k = kit(ox, oy - H), T = 26;
      let tw = k.box(-T, T, -T, T, 0, 90, "#C4643F", "#D27454", "#B05535", 1.8);
      tw += k.onA(-T, 0, 62, `<circle r="15" fill="#FFFBF2" stroke="${INK}" stroke-width="2"/><path d="M0 0 L0 -10 M0 0 L7 3" stroke="${INK}" stroke-width="2"/>`);
      tw += k.onB(T, 0, 62, `<circle r="15" fill="#FFFBF2" stroke="${INK}" stroke-width="2"/><path d="M0 0 L0 -10 M0 0 L7 3" stroke="${INK}" stroke-width="2"/>`);
      tw += k.poly([k.P(-T - 4, -T - 4, 90), k.P(T + 4, -T - 4, 90), k.P(T + 4, T + 4, 90), k.P(-T - 4, T + 4, 90)], "#5E6B73", 1.5);
      tw += k.poly([k.P(-T - 4, T + 4, 90), k.P(T + 4, T + 4, 90), k.P(0, 0, 130)], "#4F5B63", 1.5) + k.poly([k.P(-T - 4, -T - 4, 90), k.P(-T - 4, T + 4, 90), k.P(0, 0, 130)], "#66737B", 1.5);
      s += tw;
    }
    return s;
  }

  // 작은 기구는 집 크기에 맞춰 키워 그린다 (지나갈 수 있는 것들이라 자리 계산에는 영향 없음)
  const SCALE = { treadmill: 1.7, bike: 1.7, bench: 1.7, squat: 1.7, bag: 1.7, kettlebells: 1.7, mat: 1.7, dumbbells: 1.7, cones: 1.5,
    slide: 1.6, swings: 1.6, jungle: 1.6, seesaw: 1.6, car: 1.4, lamp: 1.4, goal: 1.3, pullup: 1.5, flag: 1.3 };
  window.BAB_LANDMARK = function (it) {
    if (it.poly) {                // 바닥 모양이 있는 건물
      const xs = it.poly.map((p) => p[0]), ys = it.poly.map((p) => p[1]), pad = 40, up = it.h + (it.tower ? 150 : 0);
      const ox = -Math.min(...xs) + pad, oy = -Math.min(...ys) + up + pad;
      const w = Math.ceil(ox + Math.max(...xs) + pad), h = Math.ceil(oy + Math.max(...ys) + pad);
      return { w, h, ox, oy, svg: `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${drawBuilding(it, ox, oy)}</svg>` };
    }
    const def = KINDS[it.k];
    if (!def) return null;
    const [ha0, hb0, up0, draw] = def, sc = SCALE[it.k] || 1;
    const o = { ...it, ha: it.ha || ha0, hb: it.hb || hb0 };
    if (it.h) o.h = it.h;
    const pad = 40, half = ((o.ha + o.hb) / 2) * sc, up = up0 * sc;
    const w = Math.ceil(2 * (o.ha + o.hb) * sc + 2 * pad), oy = Math.ceil(up + half + pad), h = Math.ceil(oy + half + pad);
    const ox = w / 2;
    const body = draw(kit(ox, oy), o);
    const g = sc === 1 ? body : `<g transform="translate(${ox} ${oy}) scale(${sc}) translate(${-ox} ${-oy})">${body}</g>`;
    return { w, h, ox, oy, svg: `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${g}</svg>` };
  };
  // 전자레인지 · 타이머: 10분에서 거꾸로 센다 (모든 섬이 같은 시계)
  window.BAB_LANDMARK_TICK = function (root) {
    const left = 600 - (Math.floor(Date.now() / 1000) % 600);
    const txt = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
    root.querySelectorAll(".lm-clock").forEach((el) => { el.textContent = txt; });
    const R = 140, th = ((left / 60) * 6 * Math.PI) / 180;
    const d = left <= 0 ? "" : `M0 0 L0 ${-R} A${R} ${R} 0 ${th > Math.PI ? 1 : 0} 1 ${f1(Math.sin(th) * R)} ${f1(-Math.cos(th) * R)} Z`;
    root.querySelectorAll(".lm-wedge").forEach((el) => el.setAttribute("d", d));
  };
})();
