/* Old Blade Society — the World Tree.
   Replaces the long vertical list on the tree page with a living, branching tree you can pan and zoom.
   Tales grow chronologically from the roots to the crown: each great limb carries a run of tales,
   each tale sits at the end of its own twig, and its later parts bud off it (lit when told, sealed when not).
   The old list stays one tap away ("List") and is used automatically when JS layout fails. */
(() => {
"use strict";
const REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LS = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); }catch{ return d; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch{} }
};
const SS = {
  get(k, d){ try{ const v = sessionStorage.getItem(k); return v == null ? d : JSON.parse(v); }catch{ return d; } },
  set(k, v){ try{ sessionStorage.setItem(k, JSON.stringify(v)); }catch{} }
};
const $ = (s, r = document) => r.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed){ let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/* ======================= geometry ======================= */
const bez = (p0, p1, p2, p3, t) => { const u = 1 - t;
  return [u*u*u*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t*t*t*p3[0], u*u*u*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t*t*t*p3[1]]; };
const bezD = (p0, p1, p2, p3, t) => { const u = 1 - t;
  const x = 3*u*u*(p1[0]-p0[0]) + 6*u*t*(p2[0]-p1[0]) + 3*t*t*(p3[0]-p2[0]);
  const y = 3*u*u*(p1[1]-p0[1]) + 6*u*t*(p2[1]-p1[1]) + 3*t*t*(p3[1]-p2[1]);
  const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const quad = (a, c, b, t) => { const u = 1 - t; return [u*u*a[0] + 2*u*t*c[0] + t*t*b[0], u*u*a[1] + 2*u*t*c[1] + t*t*b[1]]; };
/* a tapered limb: offset a sampled centre-line by its normals, widths w0 -> w1 */
function taper(pts, w0, w1){
  const L = [], R = [], n = pts.length;
  for (let i = 0; i < n; i++){
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const w = lerp(w0, w1, Math.pow(i / (n - 1), .85)) / 2;
    L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]); R.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
  }
  const f = p => p[0].toFixed(1) + " " + p[1].toFixed(1);
  const tip = pts[n - 1];
  return "M" + L.map(f).join("L") + "Q" + f(tip) + " " + f(R[n - 1]) + "L" + R.reverse().map(f).join("L") + "Z";
}
const line = pts => "M" + pts.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L");

/* ======================= layout ======================= */
function build(){
  const order = shown().map(n => BY[n]).filter(Boolean);                 /* oldest first: roots -> crown */
  const N = order.length;
  const R = rng(1873);
  const G = 6, K = Math.max(1, Math.ceil(N / G));
  const trunkH = 520 + K * 260;
  const tx = y => 46 * Math.sin(y / 760) + 18 * Math.sin(y / 230);      /* trunk sway, y measured upward */
  const limbs = [], nodes = [], obstacles = [];
  const trunkPts = []; for (let i = 0; i <= 40; i++){ const y = trunkH * 1.06 * i / 40; trunkPts.push([tx(y), -y]); }
  trunkPts.forEach(p => obstacles.push({ x: p[0], y: p[1], r: 70 }));

  for (let k = 0; k < K; k++){
    const group = order.slice(k * G, k * G + G); if (!group.length) continue;
    const f = K === 1 ? 1 : k / (K - 1);
    const crown = k === K - 1;
    const side = crown ? (R() < .5 ? -1 : 1) * .25 : (k % 2 ? 1 : -1);
    const ay = crown ? trunkH * 1.02 : lerp(300, trunkH - 160, f);
    const th = (crown ? 8 : lerp(76, 30, f)) * Math.PI / 180 * Math.sign(side || 1) * (crown ? .6 : 1);
    const Lk = crown ? 1000 : lerp(1500, 1120, f) * (.92 + R() * .16);
    const d = [Math.sin(th), -Math.cos(th)];
    const p0 = [tx(ay), -ay];
    const p1 = [p0[0] + d[0] * Lk * .34, p0[1] + d[1] * Lk * .34 + 30];
    const p2 = [p0[0] + d[0] * Lk * .72, p0[1] + d[1] * Lk * .72 - Lk * .10];
    const p3 = [p0[0] + d[0] * Lk, p0[1] + d[1] * Lk - Lk * .30];
    const pts = []; for (let i = 0; i <= 28; i++) pts.push(bez(p0, p1, p2, p3, i / 28));
    const limb = { k, pts, w0: lerp(110, 70, f) * (crown ? .9 : 1), w1: 16, P: [p0, p1, p2, p3] };
    limbs.push(limb);
    pts.forEach((p, i) => { if (i > 2) obstacles.push({ x: p[0], y: p[1], r: lerp(36, 16, i / 28) }); });

    const g = group.length;
    group.forEach((e, j) => {
      const tip = j === g - 1;
      const t = tip ? 1 : .26 + .70 * (j + .5) / (g - .5);
      const B = bez(p0, p1, p2, p3, t), D = bezD(p0, p1, p2, p3, t);
      let nx = -D[1], ny = D[0]; if (ny > 0){ nx = -nx; ny = -ny; }          /* normal pointing upward */
      const sg = tip ? 0 : (j % 2 ? -1 : 1) * (crown && j % 2 ? 1 : 1);
      const len = 250 + R() * 90;
      let target;
      if (tip) target = [B[0] + D[0] * 230, B[1] + D[1] * 230 - 60];
      else target = [B[0] + nx * sg * len + D[0] * 40, B[1] + ny * sg * len - (sg < 0 ? -40 : 70)];
      const open = isOpen(e.n);
      const node = { kind: open ? "tale" : "sealed", e, n: e.n, x: target[0], y: target[1], tx: target[0], ty: target[1],
        r: open ? 250 : 190, dy: 45, m: open ? .55 : .6, anchor: B, limb: k, kids: [] };
      nodes.push(node);
      if (!open) return;
      const ch = chaptersOf(e).map(([id, title, blurb]) => ({ id, title, blurb, rel: releasedAs(e.n, id) }));
      const out = (() => { const vx = target[0] - B[0], vy = target[1] - B[1]; const l = Math.hypot(vx, vy) || 1; return [vx / l, vy / l]; })();
      const spread = ch.length > 1 ? Math.min(1.25, .55 * (ch.length - 1)) : 0;
      ch.forEach((c, i) => {
        const a = ch.length > 1 ? lerp(-spread, spread, i / (ch.length - 1)) : 0;
        const ca = Math.cos(a), sa = Math.sin(a);
        const v = [out[0] * ca - out[1] * sa, out[0] * sa + out[1] * ca];
        const dist = c.rel ? 250 : 200;
        const kid = { kind: c.rel ? "seq" : "bud", c, parent: node, ox: v[0] * dist, oy: v[1] * dist - 20,
          x: target[0] + v[0] * dist, y: target[1] + v[1] * dist - 20, r: c.rel ? 205 : 100, dy: c.rel ? 40 : 0, m: c.rel ? .8 : 1, part: i + 2 };
        kid.tx = kid.x; kid.ty = kid.y;
        node.kids.push(kid); nodes.push(kid);
      });
    });
  }

  /* relax: no medallion or bud overlaps another, or sits on a limb */
  for (let it = 0; it < 420; it++){
    const cool = 1 - it / 470;
    for (let i = 0; i < nodes.length; i++){
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++){
        const b = nodes[j]; let dx = b.x - a.x, dy = (b.y + (b.dy || 0)) - (a.y + (a.dy || 0)); const min = (a.r + b.r) * .5 * 1.06;
        const d2 = dx*dx + dy*dy; if (d2 >= min*min) continue;
        let d = Math.sqrt(d2); if (d < .01){ dx = R() - .5; dy = R() - .5; d = Math.hypot(dx, dy); }
        const push = (min - d) / d * .5 * cool, wa = a.m / (a.m + b.m), wb = b.m / (a.m + b.m);
        a.x -= dx * push * wa * 2; a.y -= dy * push * wa * 2; b.x += dx * push * wb * 2; b.y += dy * push * wb * 2;
      }
      for (const o of obstacles){
        const dx = a.x - o.x, dy = a.y - o.y, min = a.r * .5 + o.r; const d2 = dx*dx + dy*dy;
        if (d2 >= min*min) continue; const d = Math.sqrt(d2) || .01, push = (min - d) / d * .6 * cool;
        a.x += dx * push; a.y += dy * push;
      }
    }
    for (const a of nodes){
      const tx0 = a.parent ? a.parent.x + a.ox : a.tx, ty0 = a.parent ? a.parent.y + a.oy : a.ty;
      a.x += (tx0 - a.x) * .035; a.y += (ty0 - a.y) * .035;
    }
  }

  /* bounds -> world size (room above for the crest, below for the roots) */
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const grow = (x, y, r = 0) => { minX = Math.min(minX, x - r); maxX = Math.max(maxX, x + r); minY = Math.min(minY, y - r); maxY = Math.max(maxY, y + r); };
  nodes.forEach(n => grow(n.x, n.y, n.r * .5 + 70));
  limbs.forEach(l => l.pts.forEach(p => grow(p[0], p[1], 40)));
  grow(-520, 0); grow(520, 0);
  const PAD = 120, TOP = 140, BOT = 330;
  const ox = -minX + PAD, oy = -minY + TOP;
  const W = Math.ceil(maxX - minX + PAD * 2), H = Math.ceil(maxY - minY + TOP + BOT);
  const sh = p => [p[0] + ox, p[1] + oy];
  nodes.forEach(n => { n.x += ox; n.y += oy; if (n.anchor) n.anchor = sh(n.anchor); });
  limbs.forEach(l => { l.pts = l.pts.map(sh); });
  const trunk = trunkPts.map(sh);
  return { W, H, nodes, limbs, trunk, base: sh([0, 0]), R };
}

/* ======================= drawing ======================= */
const LEAF = "M0 0C6-7 17-8 26 0C17 8 6 7 0 0Z";
const LEAF_COL = ["#2f3a1a", "#3e4d21", "#4d5a24", "#5c5622", "#26301a", "#6b5a26", "#3a3418"];
function svgFor(L){
  const { W, H, nodes, limbs, trunk, base } = L;
  const R = rng(911);
  const parts = [];
  const accs = [...new Set(nodes.filter(n => n.e).map(n => ACC[n.e.n] || "#c9a14a"))];
  const gid = c => "wg" + c.replace("#", "");
  const defs = `<defs>
    <linearGradient id="wtBark" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1f150c"/><stop offset=".45" stop-color="#5a4129"/><stop offset=".62" stop-color="#3f2d1c"/><stop offset="1" stop-color="#170f08"/></linearGradient>
    <linearGradient id="wtLimb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b432b"/><stop offset="1" stop-color="#241810"/></linearGradient>
    <radialGradient id="wtMist" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#3a2a1c" stop-opacity=".55"/><stop offset="1" stop-color="#3a2a1c" stop-opacity="0"/></radialGradient>
    <radialGradient id="wtCrown" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#c9a14a" stop-opacity=".16"/><stop offset=".6" stop-color="#7d1f1a" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
    ${accs.map(c => `<radialGradient id="${gid(c)}"><stop offset="0" stop-color="${c}" stop-opacity=".30"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join("")}
  </defs>`;
  /* glows behind the crown and each tale */
  const cx = W / 2; let cy = H; nodes.forEach(n => { cy = Math.min(cy, n.y); });
  parts.push(`<ellipse cx="${cx}" cy="${(cy + H * .45) / 2}" rx="${W * .55}" ry="${H * .42}" fill="url(#wtCrown)"/>`);
  nodes.filter(n => n.kind === "tale").forEach(n => parts.push(`<circle cx="${n.x.toFixed(0)}" cy="${n.y.toFixed(0)}" r="380" fill="url(#${gid(ACC[n.e.n] || "#c9a14a")})"/>`));
  /* ground mist + roots */
  parts.push(`<ellipse cx="${base[0]}" cy="${base[1] + 40}" rx="760" ry="150" fill="url(#wtMist)"/>`);
  const roots = [];
  for (let i = 0; i < 9; i++){
    const s = i < 4 ? -1 : i > 4 ? 1 : 0, spread = (i - 4) / 4;
    const len = 300 + R() * 260, dx = spread * len * 1.5, dy = 40 + R() * 150 - Math.abs(spread) * 60;
    const a = [base[0] + spread * 40, base[1] - 30], c = [base[0] + dx * .35, base[1] + dy * .2 + 30], b = [base[0] + dx, base[1] + dy];
    const pts = []; for (let t = 0; t <= 16; t++) pts.push(quad(a, c, b, t / 16));
    roots.push(`<path d="${taper(pts, 70 - Math.abs(spread) * 26, 4)}" fill="url(#wtLimb)" opacity="${s ? .95 : .9}"/>`);
  }
  parts.push(`<g class="wt-roots">${roots.join("")}</g>`);
  /* trunk */
  const tk = trunk.slice(); tk.unshift([base[0], base[1] + 10]);
  parts.push(`<path class="wt-trunk" d="${taper(tk, 330, 80)}" fill="url(#wtBark)"/>`);
  for (let s = -1; s <= 1; s += 2){                                     /* bark grooves */
    const g = tk.map((p, i) => [p[0] + s * lerp(70, 16, i / tk.length) + Math.sin(i * 1.7) * 6, p[1]]);
    parts.push(`<path d="${line(g)}" fill="none" stroke="#120b06" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/>`);
  }
  /* limbs, twigs, chapter stems */
  const leaves = [];
  const leafAlong = (pts, from, dens, scale) => {
    for (let i = Math.floor(pts.length * from); i < pts.length - 1; i++){
      if (R() > dens) continue;
      const a = pts[i], b = pts[i + 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
      for (const sd of [-1, 1]){
        if (R() < .35) continue;
        const rot = ang + sd * (40 + R() * 50), sc = scale * (.7 + R() * .8);
        const gold = R() < .14, col = gold ? "#c9a14a" : LEAF_COL[Math.floor(R() * LEAF_COL.length)];
        leaves.push(`<path d="${LEAF}" transform="translate(${a[0].toFixed(0)} ${a[1].toFixed(0)}) rotate(${rot.toFixed(0)}) scale(${sc.toFixed(2)})" fill="${col}" opacity="${(gold ? .55 : .8).toFixed(2)}"/>`);
      }
    }
  };
  limbs.forEach(l => {
    parts.push(`<path d="${taper(l.pts, l.w0, l.w1)}" fill="url(#wtLimb)"/>`);
    parts.push(`<path d="${line(l.pts.map((p, i) => [p[0], p[1] - lerp(l.w0, l.w1, i / l.pts.length) * .22]))}" fill="none" stroke="#7a5a37" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/>`);
    leafAlong(l.pts, .3, 1, 2.1);
  });
  const stems = [];
  nodes.forEach(n => {
    if ((n.kind === "tale" || n.kind === "sealed") && n.anchor){
      const a = n.anchor, b = [n.x, n.y], c = [(a[0] + b[0]) / 2 + (b[1] - a[1]) * .12, (a[1] + b[1]) / 2 - 40];
      const pts = []; for (let t = 0; t <= 14; t++) pts.push(quad(a, c, b, t / 14));
      parts.push(`<path d="${taper(pts, 30, 10)}" fill="url(#wtLimb)"/>`);
      leafAlong(pts, .15, 1, 1.7);
    }
    if (n.parent){
      const a = [n.parent.x, n.parent.y], b = [n.x, n.y], c = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * .18, (a[1] + b[1]) / 2 - 26];
      const d = `M${a[0].toFixed(0)} ${a[1].toFixed(0)}Q${c[0].toFixed(0)} ${c[1].toFixed(0)} ${b[0].toFixed(0)} ${b[1].toFixed(0)}`;
      if (n.kind === "seq") stems.push(`<path d="${d}" fill="none" stroke="#f0d58a" stroke-opacity=".22" stroke-width="12" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#e2bd62" stroke-width="3.2" stroke-linecap="round"/>`);
      else stems.push(`<path d="${d}" fill="none" stroke="#7a5f3a" stroke-width="2.6" stroke-dasharray="3 9" stroke-linecap="round" opacity=".85"/>`);
    }
  });
  /* a crown of foliage around every tale, so from afar the tree reads as a full canopy lit by its tales */
  const clumps = [];
  nodes.forEach(n => {
    if (n.kind === "bud") return;
    const cnt = n.kind === "seq" ? 16 : 30, acc = n.e ? ACC[n.e.n] : n.parent ? ACC[n.parent.e.n] : "#c9a14a";
    for (let i = 0; i < cnt; i++){
      const a = R() * Math.PI * 2, rr = (n.kind === "seq" ? 90 : 120) + R() * (n.kind === "seq" ? 120 : 210);
      const x = n.x + Math.cos(a) * rr, y = n.y + Math.sin(a) * rr * .85;
      const rot = a * 180 / Math.PI + (R() - .5) * 70, sc = 2 + R() * 2.6;
      const tint = R() < .12, col = tint ? acc : LEAF_COL[Math.floor(R() * LEAF_COL.length)];
      clumps.push(`<path d="${LEAF}" transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${rot.toFixed(0)}) scale(${sc.toFixed(2)})" fill="${col}" opacity="${(tint ? .28 : .38 + R() * .3).toFixed(2)}"/>`);
    }
  });
  parts.push(`<g class="wt-leaves">${clumps.join("")}${leaves.join("")}</g>`);
  parts.push(`<g class="wt-stems">${stems.join("")}</g>`);
  /* fireflies */
  const flies = [];
  for (let i = 0; i < 70; i++){
    const n = nodes[Math.floor(R() * nodes.length)]; if (!n) break;
    const x = n.x + (R() - .5) * 420, y = n.y + (R() - .5) * 360;
    flies.push(`<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(2 + R() * 3.4).toFixed(1)}" style="animation-delay:${(-R() * 6).toFixed(2)}s;animation-duration:${(3.5 + R() * 4).toFixed(2)}s"/>`);
  }
  parts.push(`<g class="wt-flies">${flies.join("")}</g>`);
  return `<svg class="wt-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${defs}${parts.join("")}</svg>`;
}

const SEAL_USE = `<svg class="seal" aria-hidden="true"><use href="#seal"/></svg>`;
function nodesHTML(L){
  return L.nodes.map((n, i) => {
    const pos = `left:${n.x.toFixed(0)}px;top:${n.y.toFixed(0)}px`;
    const ord = `--o:${(i % 40)}`;
    if (n.kind === "tale"){
      const e = n.e;
      return `<div class="node wt-node wt-tale" data-n="${e.n}" style="${pos};--acc:${ACC[e.n]};${ord}">
        <a class="med" href="#ep-${e.n}" aria-label="Tale ${dn(e.n)}: ${esc(e.t)}"><img src="${img(e.n, 0)}" alt="" loading="lazy" decoding="async"><span class="num">${roman(dn(e.n))}</span></a>
        <a class="plaque" href="#ep-${e.n}" tabindex="-1">${esc(e.t)}</a></div>`;
    }
    if (n.kind === "sealed"){
      return `<div class="node wt-node wt-tale sealed" style="${pos};--acc:${ACC[n.e.n]};${ord}">
        <div class="med" role="img" aria-label="Tale ${dn(n.e.n)}, sealed"><img src="${img(n.e.n, 0)}" alt="" loading="lazy" decoding="async">${SEAL_USE}<span class="num">${roman(dn(n.e.n))}</span></div>
        <div class="plaque">Sealed</div></div>`;
    }
    const pe = n.parent.e, acc = ACC[pe.n];
    if (n.kind === "seq"){
      const r = n.c.rel;
      return `<div class="node wt-node wt-seq" data-n="${r}" style="${pos};--acc:${ACC[r] || acc};${ord}">
        <a class="med" href="#ep-${r}" aria-label="Part ${roman(n.part)} of ${esc(pe.t)}: ${esc(n.c.title)}"><img src="${img(r, 0)}" alt="" loading="lazy" decoding="async"><span class="num">Part ${roman(n.part)}</span></a>
        <a class="plaque" href="#ep-${r}" tabindex="-1">${esc(n.c.title)}</a></div>`;
    }
    return `<div class="wt-bud" style="${pos};--acc:${acc};${ord}" title="Part ${roman(n.part)} of ${esc(pe.t)}: ${esc(n.c.title)} (still to come)">
      <span class="wt-wax"><svg viewBox="0 0 100 100" aria-hidden="true"><use href="#seal-blank"/><text x="50" y="52" text-anchor="middle" dominant-baseline="central">${roman(n.part)}</text></svg></span>
      <span class="wt-bud-t">${esc(n.c.title)}</span></div>`;
  }).join("");
}

/* ======================= view: pan / zoom ======================= */
const V = { x: 0, y: 0, s: .3, min: .05, max: 1.5, fitS: .3, L: null, world: null, stage: null, anim: 0, moved: false, lod: "" };
function apply(){
  if (!V.world) return;
  V.world.style.transform = `translate3d(${V.x.toFixed(1)}px,${V.y.toFixed(1)}px,0) scale(${V.s.toFixed(4)})`;
  const lod = V.s < .26 ? "far" : V.s < .6 ? "mid" : "near";
  if (lod !== V.lod){ V.stage.classList.remove("lod-far", "lod-mid", "lod-near"); V.stage.classList.add("lod-" + lod); V.lod = lod; }
  const sky = $(".wt-sky", V.stage); if (sky) sky.style.transform = `translate3d(${(V.x * .04).toFixed(1)}px,${(V.y * .04).toFixed(1)}px,0)`;
  SS.set("obs_wt_view", { x: V.x, y: V.y, s: V.s, w: innerWidth, h: innerHeight });
}
function fitView(){
  const vw = V.stage.clientWidth, vh = V.stage.clientHeight;
  const wide = vw >= 980;
  const top = wide ? 24 : ($(".wt-crest", V.stage)?.offsetHeight || 0) + 4, bot = ($(".wt-ctrl", V.stage)?.offsetHeight || 0) + 26;
  const s = Math.min(vw / V.L.W, (vh - top - bot) / V.L.H);
  V.fitS = s; V.min = s * .8;
  return { s, x: (vw - V.L.W * s) / 2, y: top + (vh - top - bot - V.L.H * s) / 2 };
}
const easeIO = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2;
function flyTo(tgt, dur = 750){
  cancelAnimationFrame(V.anim);
  if (REDUCE || dur <= 0){ Object.assign(V, { x: tgt.x, y: tgt.y, s: tgt.s }); apply(); return; }
  const a = { x: V.x, y: V.y, s: V.s }, t0 = performance.now();
  /* fly around the world point that ends up centred, in log-scale for a natural zoom */
  const vw = V.stage.clientWidth, vh = V.stage.clientHeight;
  const ca = [(vw / 2 - a.x) / a.s, (vh / 2 - a.y) / a.s], cb = [(vw / 2 - tgt.x) / tgt.s, (vh / 2 - tgt.y) / tgt.s];
  const step = now => {
    const k = easeIO(clamp((now - t0) / dur, 0, 1));
    const s = Math.exp(lerp(Math.log(a.s), Math.log(tgt.s), k));
    const c = [lerp(ca[0], cb[0], k), lerp(ca[1], cb[1], k)];
    V.s = s; V.x = vw / 2 - c[0] * s; V.y = vh / 2 - c[1] * s; apply();
    if (k < 1) V.anim = requestAnimationFrame(step);
  };
  V.anim = requestAnimationFrame(step);
}
const centreOn = (x, y, s) => ({ s, x: V.stage.clientWidth / 2 - x * s, y: V.stage.clientHeight * .46 - y * s });
function zoomAt(px, py, f){
  const s = clamp(V.s * f, V.min, V.max); const k = s / V.s;
  V.x = px - (px - V.x) * k; V.y = py - (py - V.y) * k; V.s = s; bound(); apply();
}
function bound(){                                                      /* keep some of the tree on screen */
  const vw = V.stage.clientWidth, vh = V.stage.clientHeight, w = V.L.W * V.s, h = V.L.H * V.s, m = .25;
  V.x = clamp(V.x, Math.min(vw * m - w, (vw - w) / 2), Math.max(vw * (1 - m), (vw - w) / 2));
  V.y = clamp(V.y, Math.min(vh * m - h, (vh - h) / 2), Math.max(vh * (1 - m), (vh - h) / 2));
}
function wakeUI(){ V.stage?.classList.add("touched"); }

function wire(stage){
  const P = new Map(); let last = null, pinch = null, vel = [0, 0], tLast = 0, down = null, inert = 0;
  stage.addEventListener("pointerdown", ev => {
    if (ev.button > 0) return;
    cancelAnimationFrame(V.anim); cancelAnimationFrame(inert);
    P.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (P.size === 1){ down = [ev.clientX, ev.clientY]; V.moved = false; last = [ev.clientX, ev.clientY]; vel = [0, 0]; tLast = performance.now(); }
    if (P.size === 2){ const [a, b] = [...P.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: V.s }; }
  });
  stage.addEventListener("pointermove", ev => {
    if (!P.has(ev.pointerId)) return;
    P.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (P.size === 2 && pinch){
      const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const r = stage.getBoundingClientRect(), mx = (a[0] + b[0]) / 2 - r.left, my = (a[1] + b[1]) / 2 - r.top;
      zoomAt(mx, my, pinch.s * d / pinch.d / V.s); V.moved = true; wakeUI(); return;
    }
    if (P.size !== 1 || !last) return;
    const dx = ev.clientX - last[0], dy = ev.clientY - last[1];
    if (!V.moved && Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) < 7) return;
    if (!V.moved){ V.moved = true; stage.setPointerCapture?.(ev.pointerId); stage.classList.add("dragging"); wakeUI(); }
    const now = performance.now(), dt = Math.max(1, now - tLast);
    vel = [dx / dt, dy / dt]; tLast = now;
    V.x += dx; V.y += dy; bound(); apply(); last = [ev.clientX, ev.clientY];
  });
  const up = ev => {
    P.delete(ev.pointerId);
    if (P.size < 2) pinch = null;
    if (P.size === 1){ last = [...P.values()][0]; return; }
    stage.classList.remove("dragging");
    if (V.moved && !REDUCE && Math.hypot(vel[0], vel[1]) > .15 && performance.now() - tLast < 80){
      let v = [vel[0] * 16, vel[1] * 16];
      const glide = () => { v = [v[0] * .92, v[1] * .92]; V.x += v[0]; V.y += v[1]; bound(); apply(); if (Math.hypot(v[0], v[1]) > .4) inert = requestAnimationFrame(glide); };
      inert = requestAnimationFrame(glide);
    }
    last = null;
  };
  stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
  stage.addEventListener("wheel", ev => {
    ev.preventDefault(); cancelAnimationFrame(V.anim); wakeUI();
    const r = stage.getBoundingClientRect();
    const px = ev.clientX - r.left, py = ev.clientY - r.top;
    const mouse = ev.deltaMode !== 0 || (ev.deltaX === 0 && Number.isInteger(ev.deltaY) && Math.abs(ev.deltaY) >= 50);
    if (ev.ctrlKey) zoomAt(px, py, Math.exp(-ev.deltaY * .012));                  /* trackpad pinch */
    else if (mouse) zoomAt(px, py, Math.exp(-clamp(ev.deltaY * (ev.deltaMode ? 33 : 1), -120, 120) * .0028));  /* mouse wheel */
    else { V.x -= ev.deltaX; V.y -= ev.deltaY; bound(); apply(); }                 /* two-finger trackpad scroll pans */
  }, { passive: false });
  stage.addEventListener("dblclick", ev => {
    if (ev.target.closest("a")) return;
    const r = stage.getBoundingClientRect(); const s = clamp(V.s * 2, V.min, V.max);
    const wx = (ev.clientX - r.left - V.x) / V.s, wy = (ev.clientY - r.top - V.y) / V.s;
    flyTo(centreOn(wx, wy, s), 450); wakeUI();
  });
}

/* a tap on a far-away medallion flies to it; a tap on a near one opens the tale (handled by the page's own transition) */
window.addEventListener("click", ev => {
  if (!V.stage || !document.body.classList.contains("wt-on")) return;
  if (!ev.target.closest(".wt-stage")) return;
  if (V.moved){ ev.preventDefault(); ev.stopImmediatePropagation(); V.moved = false; return; }
  if (ev.target.closest(".wt-ui, .wt-crest")) return;
  const a = ev.target.closest(".wt-world a.med, .wt-world a.plaque");
  const bud = ev.target.closest(".wt-bud");
  if (bud){
    ev.preventDefault(); ev.stopImmediatePropagation(); wakeUI();
    flyTo(centreOn(parseFloat(bud.style.left), parseFloat(bud.style.top), Math.max(V.s, .9)), 650);
    bud.classList.add("peek"); setTimeout(() => bud.classList.remove("peek"), 3000);
    return;
  }
  const node = a?.closest(".wt-node");
  if (!node){ if (ev.target.closest(".wt-world, .wt-stage")) select(-1); return; }
  const i = NAV.indexOf(node);
  const big = node.querySelector(".med").getBoundingClientRect().width;
  if (i === SEL && big >= 90) return;                                              /* second tap on the chosen tale opens it */
  ev.preventDefault(); ev.stopImmediatePropagation(); wakeUI();
  select(i);
}, true);

/* ======================= choosing a tale: the card ======================= */
let NAV = [], SEL = -1;
function select(i, fly = true){
  if (!V.stage) return;
  NAV[SEL]?.classList.remove("sel");
  SEL = i;
  const card = $(".wt-card", V.stage);
  if (i < 0 || !NAV[i]){ SEL = -1; card.hidden = true; V.stage.classList.remove("has-sel"); return; }
  const el = NAV[i]; el.classList.add("sel");
  const n = +el.dataset.n, e = BY[n], parent = SEQ[n];
  const main = $(".wt-card-main", card);
  main.href = "#ep-" + n; main.style.setProperty("--acc", ACC[n] || "#c9a14a");
  $("img", main).src = img(n, 0);
  $(".k", main).textContent = parent ? `Tale ${roman(dn(parent))} · continued` : `Tale ${roman(dn(n))}`;
  $(".t", main).textContent = e.t;
  $(".h", main).textContent = e.hook;
  $("[data-wt=prev]", card).disabled = i === 0;
  $("[data-wt=next]", card).disabled = i === NAV.length - 1;
  $(".wt-pos", card).textContent = `${i + 1} of ${NAV.length}`;
  card.hidden = false; V.stage.classList.add("has-sel");
  if (fly){
    const vh = V.stage.clientHeight, cardH = card.offsetHeight + ($(".wt-ctrl", V.stage)?.offsetHeight || 0) + 40;
    const s = clamp(Math.max(V.s, .72), .72, 1.1), x = parseFloat(el.style.left), y = parseFloat(el.style.top);
    const room = vh - cardH;                                                     /* centre the medallion in the space above the card */
    flyTo({ s, x: V.stage.clientWidth / 2 - x * s, y: Math.max(80, room * .5) - y * s }, 750);
  }
}
function openSel(){
  const el = NAV[SEL]; if (!el) return;
  const n = +el.dataset.n, med = $(".med", el);
  if (typeof playTransition === "function") playTransition(n, med); else location.hash = "#ep-" + n;
}

/* keyboard: arrows pan, +/- zoom, 0 fits; tabbing to a medallion brings it into view */
window.addEventListener("keydown", ev => {
  if (!V.stage || !document.body.classList.contains("wt-on") || ev.target.closest?.("input,textarea")) return;
  const vw = V.stage.clientWidth, vh = V.stage.clientHeight, k = ev.key;
  if (k === "+" || k === "=") zoomAt(vw / 2, vh / 2, 1.3);
  else if (k === "-" || k === "_") zoomAt(vw / 2, vh / 2, 1 / 1.3);
  else if (k === "0") flyTo(fitView(), 600);
  else if (SEL >= 0 && (k === "ArrowLeft" || k === "ArrowRight")) select(clamp(SEL + (k === "ArrowRight" ? 1 : -1), 0, NAV.length - 1));
  else if (SEL >= 0 && k === "Enter" && !ev.target.closest?.("a,button")) openSel();
  else if (k === "Escape") select(-1);
  else if (k.startsWith("Arrow")){ const d = 90; V.x += k === "ArrowLeft" ? d : k === "ArrowRight" ? -d : 0; V.y += k === "ArrowUp" ? d : k === "ArrowDown" ? -d : 0; bound(); apply(); }
  else return;
  ev.preventDefault(); wakeUI();
});
document.addEventListener("focusin", ev => {
  if (!V.stage || !document.body.classList.contains("wt-on")) return;
  const node = ev.target.closest?.(".wt-node"); if (!node) return;
  const r = node.querySelector(".med").getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
  if (r.left < 40 || r.right > vw - 40 || r.top < 80 || r.bottom > vh - 90 || r.width < 60)
    flyTo(centreOn(parseFloat(node.style.left), parseFloat(node.style.top), Math.max(V.s, .8)), 450);
});

/* ======================= render ======================= */
const listMode = () => LS.get("obs_tree_view", "world") === "list";
let L = null, lastTale = 0;
function paintWalked(stage){
  const mine = LS.get("obs_picks", {});
  stage.querySelectorAll(".wt-node[data-n]").forEach(el => {
    const n = +el.dataset.n, i = mine[n];
    el.classList.toggle("walked", i !== undefined && !!BY[n]);
    el.querySelector(".your-pick")?.remove();
    if (i !== undefined && BY[n] && BY[n].o){ const t = document.createElement("div"); t.className = "your-pick"; t.textContent = "✦ " + BY[n].o[i]; el.appendChild(t); }
  });
}
function renderWorld(){
  const tree = $("#app .tree"); if (!tree) return false;
  try { L = build(); } catch (err) { console.error("world tree", err); return false; }
  document.body.classList.add("wt-on");
  const crest = $("#app .crest");
  const stage = document.createElement("div");
  stage.className = "wt-stage";
  stage.innerHTML = `<div class="wt-sky" aria-hidden="true"></div>
    <div class="wt-world tree" style="width:${L.W}px;height:${L.H}px">${svgFor(L)}${nodesHTML(L)}
      <div class="wt-rootlabel" style="left:${L.base[0]}px;top:${L.base[1] + 120}px">The Roots<small>where the first tale was told</small></div></div>`;
  /* the crest floats over the sky; the old list and roots are hidden */
  tree.replaceWith(stage);
  $("#app .roots")?.remove(); $("#app .root-label")?.remove();
  if (crest){ crest.classList.add("wt-crest"); stage.appendChild(crest); }
  const ui = document.createElement("div");
  ui.className = "wt-ui";
  ui.innerHTML = `<div class="wt-start"><button type="button" class="wt-walk" data-wt="walk">✦ Walk the tree from the roots</button>
      <div class="wt-hint">or tap any glowing medallion · drag to wander · pinch to zoom</div></div>
    <div class="wt-card" hidden>
      <button type="button" class="wt-step" data-wt="prev" aria-label="Previous tale">‹</button>
      <a class="wt-card-main" href="#ep-0"><img src="" alt=""><span class="wt-card-tx"><span class="k"></span><span class="t"></span><span class="h"></span><span class="go">Open the tale →</span></span></a>
      <button type="button" class="wt-step" data-wt="next" aria-label="Next tale">›</button>
      <button type="button" class="wt-x" data-wt="close" aria-label="Close">×</button>
      <span class="wt-pos" aria-hidden="true"></span>
    </div>
    <div class="wt-ctrl" role="toolbar" aria-label="Tree view">
      <button type="button" data-wt="out" aria-label="Zoom out">−</button>
      <button type="button" data-wt="fit" aria-label="See the whole tree">✦ Whole tree</button>
      <button type="button" data-wt="in" aria-label="Zoom in">+</button>
      <button type="button" data-wt="newest" aria-label="Go to the newest tale">Newest</button>
      <button type="button" data-wt="list" aria-label="Show the tales as a list">List</button>
    </div>`;
  stage.appendChild(ui);
  V.stage = stage; V.world = $(".wt-world", stage); V.L = L; V.lod = "";
  NAV = [...stage.querySelectorAll(".wt-world .wt-node[data-n]")]; SEL = -1;
  wire(stage);
  paintWalked(stage);

  /* where to look first: back from a tale -> that tale; same session -> where you were; first visit -> the whole tree, growing */
  const fit = fitView();
  const saved = SS.get("obs_wt_view", null);
  const back = lastTale && stage.querySelector(`.wt-node[data-n="${lastTale}"]`);
  const firstTime = !SS.get("obs_wt_seen", false);
  if (back){ Object.assign(V, centreOn(parseFloat(back.style.left), parseFloat(back.style.top), Math.max(.9, saved?.s || 0))); stage.classList.add("touched"); requestAnimationFrame(() => requestAnimationFrame(() => select(NAV.indexOf(back), false))); }
  else if (saved && saved.w === innerWidth && saved.h === innerHeight && !firstTime){ Object.assign(V, { x: saved.x, y: saved.y, s: clamp(saved.s, V.min, V.max) }); if (Math.abs(saved.s - fit.s) > .02) stage.classList.add("touched"); }
  else Object.assign(V, fit);
  apply();
  if (firstTime && !REDUCE && !back){ stage.classList.add("wt-grow"); setTimeout(() => stage.classList.remove("wt-grow"), 3400); }
  SS.set("obs_wt_seen", true);
  lastTale = 0;
  return true;
}
document.addEventListener("click", ev => {
  const b = ev.target.closest("[data-wt]"); if (!b || !V.stage) return;
  const vw = V.stage.clientWidth, vh = V.stage.clientHeight, w = b.dataset.wt;
  if (w === "in") zoomAt(vw / 2, vh / 2, 1.45), wakeUI();
  else if (w === "out") zoomAt(vw / 2, vh / 2, 1 / 1.45), wakeUI();
  else if (w === "fit"){ flyTo(fitView(), 800); V.stage.classList.remove("touched"); }
  else if (w === "newest"){
    const n = POSTED[POSTED.length - 1], i = NAV.findIndex(el => +el.dataset.n === n);
    if (i >= 0){ select(i); wakeUI(); }
  }
  else if (w === "walk"){ select(0); wakeUI(); }
  else if (w === "prev" && SEL > 0) select(SEL - 1);
  else if (w === "next" && SEL < NAV.length - 1) select(SEL + 1);
  else if (w === "close") select(-1);
  else if (w === "list"){ LS.set("obs_tree_view", "list"); renderTree(); window.scrollTo(0, 0); }
});
document.addEventListener("click", ev => {
  const m = ev.target.closest(".wt-card-main"); if (!m || ev.metaKey || ev.ctrlKey) return;
  ev.preventDefault(); openSel();
});
document.addEventListener("click", ev => {
  if (!ev.target.closest("[data-wt-world]")) return;
  LS.set("obs_tree_view", "world"); renderTree();
});
addEventListener("resize", () => {
  if (!V.stage || !document.body.classList.contains("wt-on")) return;
  const was = V.s <= V.fitS * 1.02; const f = fitView();
  if (was) Object.assign(V, f); bound(); apply();
});

/* wrap the page's renderers (after features.js has wrapped them) */
const _tree = renderTree, _ep = renderEp, _route = route;
window.renderTree = renderTree = function(){
  _tree();
  document.body.classList.remove("wt-on");
  if (listMode() || !renderWorld()){
    const crest = $("#app .crest");
    if (crest && !crest.querySelector("[data-wt-world]")){
      const b = document.createElement("button"); b.type = "button"; b.className = "wt-back"; b.dataset.wtWorld = "";
      b.textContent = "✦ See it as a living tree"; crest.appendChild(b);
    }
  }
};
window.renderEp = renderEp = function(n){ document.body.classList.remove("wt-on"); lastTale = n; _ep(n); };
window.route = route = function(){ if (!/^(#(tree)?)?$/.test(location.hash) && !/^#ep-/.test(location.hash)) document.body.classList.remove("wt-on"); _route(); };
window.removeEventListener("hashchange", _route);
addEventListener("hashchange", route);
/* the page already rendered once before this script loaded; redo it as a world tree */
if (/^(#(tree)?)?$/.test(location.hash)) renderTree();
})();
