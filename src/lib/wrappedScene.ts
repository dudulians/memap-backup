// The moving picture under the Wrapped: every answered day is a small light, and the lights fly into a new picture on
// each card (a ring round her planet, the year as a calendar, months, a path, weekdays, a link). One canvas, no blend
// modes: the aurora is a few cached glow sprites, so an older phone keeps up. Tried first as a live page (Dec 24 2026).
import type { Wrap } from "@/lib/wrapped";

export type WrapCard = "intro" | "total" | "month" | "streak" | "weekday" | "link" | "note" | "end";
type RGB = [number, number, number];
interface Light { x: number; y: number; r: number; a: number; c: RGB; glow?: number; back?: boolean }
export interface SceneArt { planet: string; boat: string; islands: string[]; picture?: string; noteArt: string }
export interface SceneWords { months: string[]; weekdays: string[] }

const TAU = Math.PI * 2;
const cl = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const WHITE: RGB = [255, 255, 255], PINK: RGB = [255, 132, 216], MINT: RGB = [150, 240, 214], LILAC: RGB = [214, 190, 255], GOLD: RGB = [255, 226, 170];
const FONT = "'MeMap Sans', system-ui, sans-serif";

const sprites = new Map<string, HTMLCanvasElement>();
/** a soft round glow; colours in steps of 12, so lights changing colour share a few sprites */
const glowOf = (c: RGB): HTMLCanvasElement => {
  const k = c.map((v) => Math.min(255, Math.round(v / 12) * 12)).join();
  let s = sprites.get(k);
  if (!s) {
    s = document.createElement("canvas"); s.width = s.height = 64;
    const q = s.getContext("2d")!, r = q.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, `rgba(${k},.75)`); r.addColorStop(0.3, `rgba(${k},.28)`); r.addColorStop(1, `rgba(${k},0)`);
    q.fillStyle = r; q.fillRect(0, 0, 64, 64);
    sprites.set(k, s);
  }
  return s;
};
const load = (src: string) => { const im = new Image(); im.src = src; return im; };

/** The planet, turned by a tiny shader; without WebGL a plain soft ball stands in. */
const makePlanet = (src: string) => {
  const c = document.createElement("canvas"); c.width = c.height = 640;
  const gl = c.getContext("webgl", { premultipliedAlpha: true, preserveDrawingBuffer: true });
  let ready = false, uR: WebGLUniformLocation | null = null;
  if (gl) {
    const sh = (type: number, text: string) => { const o = gl.createShader(type)!; gl.shaderSource(o, text); gl.compileShader(o); return o; };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, "attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a,0,1);}"));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, "precision highp float;varying vec2 v;uniform sampler2D t;uniform float r;void main(){float d=dot(v,v);if(d>1.){gl_FragColor=vec4(0);return;}float z=sqrt(1.-d);float ti=.32;vec3 n=vec3(v.x,v.y*cos(ti)+z*sin(ti),-v.y*sin(ti)+z*cos(ti));vec2 u=vec2(fract((atan(n.x,n.z)+r)/6.2831853+.5),.5-asin(clamp(n.y,-1.,1.))/3.1415927);vec3 c=texture2D(t,u).rgb;float l=.78+.34*max(0.,dot(vec3(v,z),normalize(vec3(-.4,.6,.7))));float rim=pow(1.-z,2.6);c=mix(c*l,vec3(.96,.93,1.),rim*.75);float a=smoothstep(1.,.985,sqrt(d));gl_FragColor=vec4(c*a,a);}"));
    gl.linkProgram(p);
    if (gl.getProgramParameter(p, gl.LINK_STATUS)) {
      gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      uR = gl.getUniformLocation(p, "r");
      const im = new Image();
      im.onload = () => {
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        ready = true;
      };
      im.src = src;
    }
  }
  return {
    turn: (r: number): HTMLCanvasElement | null => {
      if (!gl || !ready || gl.isContextLost()) return null;
      gl.viewport(0, 0, 640, 640); gl.uniform1f(uR, -r); gl.drawArrays(gl.TRIANGLES, 0, 3);
      return c;
    },
    // a phone keeps only a few WebGL pictures at a time: give this one back
    free: () => gl?.getExtension("WEBGL_lose_context")?.loseContext(),
  };
};

type Room = [top: number, bottom: number] | null;
export interface Scene { size: () => void; go: (card: WrapCard) => void; still: (canvas: HTMLCanvasElement, w: number, h: number, scale: number, room: Room) => void; /** the free place on the last card, for a month's calendar */ room: (r: Room) => void; /** where the words of the total card end: its calendar starts below them */ under: (y: number) => void; stop: () => void }

export const createScene = (canvas: HTMLCanvasElement, wrap: Wrap, pics: SceneArt, words: SceneWords, calm: boolean): Scene => {
  const main = canvas.getContext("2d")!;
  let g = main, W = 390, H = 844;
  const { days, polarity } = wrap, N = days.length;
  const HIT = polarity === "good" ? MINT : polarity === "neutral" ? GOLD : PINK;
  const REST = polarity === "bad" ? MINT : LILAC;
  // a short history has few lights: bigger ones
  const big = N < 60 ? 1.7 : N < 150 ? 1.3 : 1;

  const mStack: number[] = [], wStack: number[] = [], mN = Array<number>(12).fill(0), wN = Array<number>(7).fill(0);
  days.forEach((d, k) => { mStack[k] = mN[d.m]; wStack[k] = wN[d.w]; if (d.yes) { mN[d.m]++; wN[d.w]++; } });
  const run = wrap.streak ?? { from: 0, n: 0 };
  const seen = new Set(days.map((d) => `${d.m}.${d.d}`));
  const lastMonth = days.length ? days[N - 1].m : 0;

  const planet = makePlanet(pics.planet), BOAT = load(pics.boat), PIC = pics.picture ? load(pics.picture) : null, NOTE = load(pics.noteArt);
  const isl = pics.islands.map((s, k) => ({ im: load(s), lon: (k * TAU) / Math.max(1, pics.islands.length) + 0.25, lat: k % 2 ? -0.22 : 0.34 }));

  const star = (k: number, t: number, a = 0.32): Light => ({ x: rnd(k) * W, y: rnd(k + 900) * H, r: 0.8 + rnd(k + 50) * 1.1, a: a * (0.55 + 0.45 * Math.sin(t * 1.4 + k)), c: WHITE });
  const ring = (k: number, t: number, x: number, y: number, R: number): Light => {
    const u = (k / N) * TAU + t * 0.16, rr = R * (1.28 + (rnd(k + 7) - 0.5) * 0.2), X = Math.cos(u) * rr, Y = Math.sin(u) * rr * 0.3, yes = days[k].yes, q = -0.3;
    return { x: x + X * Math.cos(q) - Y * Math.sin(q), y: y + X * Math.sin(q) + Y * Math.cos(q), r: (yes ? 2.9 : 1.8) * big, a: (yes ? 1 : 0.85) * (Math.sin(u) < 0 ? 0.55 : 1), glow: yes ? 1 : 0, c: yes ? HIT : REST, back: Math.sin(u) < 0 };
  };
  // the path of the longest run: lights at even distances along a curve
  let wayKey = "", way: [number, number][] = [];
  const wayAt = (j: number): [number, number] => {
    if (wayKey !== `${W}x${H}`) {
      wayKey = `${W}x${H}`;
      const p: [number, number][] = [], L = [0];
      for (let i = 0; i <= 400; i++) {
        const u = i / 400;
        p.push([W * (0.5 + 0.33 * Math.sin(u * TAU * 1.2 + 0.2)), H * (0.85 - 0.25 * u)]);
        if (i) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      }
      let i = 0;
      way = Array.from({ length: Math.max(1, run.n) }, (_, q) => { while (i < 400 && L[i] < (L[400] * q) / Math.max(1, run.n - 1)) i++; return p[i]; });
    }
    return way[Math.min(j, way.length - 1)];
  };
  const wd = wrap.weekday?.w ?? 0;
  const wdPos = (w: number): [number, number] => (w === wd ? [W / 2, H * 0.55] : [W * (0.5 + ((w > wd ? w - 1 : w) - 2.5) * 0.155), H * 0.775]);
  let words1 = 0;
  const cal = () => { const y0 = Math.max(H * 0.5, words1 + 26), s = Math.min((W - 58) / 30, 17), step = Math.min(H * 0.028, s * 1.95, (H * 0.84 - y0) / 11); return { s, x0: W / 2 - 15 * s + 7, y0, step }; };
  // a history of up to about three months: big weeks instead of a year that is mostly empty
  const noon = (iso: string) => new Date(`${iso}T12:00:00`).getTime() / 864e5;
  const first = N ? noon(days[0].date) - days[0].w : 0, weekOf = days.map((d) => Math.floor((Math.round(noon(d.date) - first)) / 7));
  const weeks = N ? weekOf[N - 1] + 1 : 1, short = weeks <= 14;
  const wk = () => { const s = Math.min((W - 72) / 7, (H * 0.36) / weeks, 46, (H * 0.88 - words1 - 34) / weeks); return { s, x0: W / 2 - 3 * s, y0: Math.max(H * 0.5, words1 + 34 + s * 0.5) }; };
  // a month keeps its calendar on the last card and on the picture to share, under the numbers, when there is place
  let room: Room = null;
  const endCal = () => {
    if (wrap.period.length === 4 || !room) return null;
    const s = Math.min((W - 72) / 7, (room[1] - room[0] - 24) / weeks, 38);
    return s < 18 ? null : { s, x0: W / 2 - 3 * s, y0: (room[0] + room[1] + 24 - (weeks - 1) * s) / 2 };
  };
  const linkN = Math.min(N, wrap.link?.n ?? 0), linkK = wrap.link ? Math.round((wrap.link.k / Math.max(1, wrap.link.n)) * linkN) : 0;
  const mTop = Math.max(1, wrap.month?.n ?? 1);

  const place: Record<WrapCard, (k: number, t: number) => Light> = {
    intro: (k, t) => ring(k, t, W / 2, H * 0.52, Math.min(W * 0.33, H * 0.19)),
    total: (k) => {
      const d = days[k];
      if (short) { const { s, x0, y0 } = wk(); return { x: x0 + d.w * s, y: y0 + weekOf[k] * s, r: s * (d.yes ? 0.36 : 0.24), a: d.yes ? 1 : 0.62, c: d.yes ? HIT : REST, glow: d.yes ? 0.6 : 0 }; }
      const { s, x0, y0, step } = cal(); return { x: x0 + (d.d - 1) * s, y: y0 + d.m * step, r: d.yes ? s * 0.42 : s * 0.27, a: d.yes ? 1 : 0.62, c: d.yes ? HIT : REST, glow: d.yes ? 1 : 0 };
    },
    month: (k, t) => {
      const d = days[k]; if (!d.yes) return star(k, t);
      const s = Math.min((W - 44) / 12, (H * 0.4) / mTop), on = d.m === wrap.month?.m;
      return { x: W / 2 + (d.m - 5.5) * ((W - 44) / 12), y: H * 0.83 - mStack[k] * s, r: Math.min(s * 0.42, W * 0.03), a: on ? 1 : 0.6, c: on ? HIT : LILAC, glow: on ? 1 : 0 };
    },
    streak: (k, t) => {
      const j = k - run.from; if (j < 0 || j >= run.n) return star(k, t);
      const q = wayAt(j), r = Math.min(W * 0.024, H * 0.012, (W * 1.1) / run.n * 0.42 + 2);
      return { x: q[0], y: q[1], r: r * (1 + 0.12 * Math.sin(t * 2.2 - j * 0.5)), a: 1, c: MINT, glow: 1.6 };
    },
    weekday: (k, t) => {
      const d = days[k]; if (!d.yes) return star(k, t);
      const j = wStack[k], on = d.w === wd, cap = (on ? 0.23 : 0.066) * W, s = Math.min(W * (on ? 0.056 : 0.02), cap / Math.sqrt(Math.max(1, wN[d.w])));
      const a = j * 2.39996 + t * (on ? 0.12 : 0.08), q = wdPos(d.w), R = s * Math.sqrt(j + (on ? 0.15 : 0.4));
      return { x: q[0] + Math.cos(a) * R, y: q[1] + Math.sin(a) * R, r: s * (on ? 0.6 : 0.7), a: on ? 1 : 0.75, c: on ? HIT : LILAC, glow: on ? 1 : 0 };
    },
    // as many lights as the link's days, the bright ones are the days it held
    link: (k, t) => {
      if (k >= linkN) return star(k, t, 0.25);
      const R0 = Math.min(W * 0.27, H * 0.125), R1 = Math.min(W * 0.45, H * 0.2), rows = linkN <= 24 ? 1 : linkN <= 80 ? 2 : 4, per = Math.ceil(linkN / rows), row = Math.floor(k / per), inRow = Math.min(per, linkN - row * per);
      const R = rows === 1 ? (R0 + R1) / 2 : mix(R0, R1, row / (rows - 1)), a = ((k % per) / inRow) * TAU + t * (row % 2 ? -0.07 : 0.07), on = k % linkN < linkK;
      return { x: W / 2 + Math.cos(a) * R, y: H * 0.7 + Math.sin(a) * R, r: (on ? 3.6 : 2.6) * (linkN < 40 ? 1.5 : 1), a: on ? 1 : 0.55, c: on ? HIT : WHITE, glow: on ? 1 : 0 };
    },
    note: (k, t) => (days[k].date === wrap.note?.date ? { x: W / 2, y: H * 0.6 + Math.sin(t * 1.2) * 5, r: Math.min(W * 0.03, H * 0.015), a: 1, c: HIT, glow: 2.5 } : star(k, t, 0.75)),
    end: (k, t) => {
      const q = endCal(), d = days[k];
      if (q) return { x: q.x0 + d.w * q.s, y: q.y0 + weekOf[k] * q.s, r: q.s * (d.yes ? 0.36 : 0.24), a: d.yes ? 1 : 0.62, c: d.yes ? HIT : REST, glow: d.yes ? 0.6 : 0 };
      return ring(k, t, W / 2, H * 0.185, Math.min(W * 0.17, H * 0.08));
    },
  };
  type Ball = { x: number; y: number; R: number; a: number };
  const ballOf = (c: WrapCard): Ball | null =>
    c === "intro" ? { x: 0.5, y: 0.52, R: Math.min(W * 0.33, H * 0.19), a: 1 } : c === "end" ? { x: 0.5, y: 0.185, R: Math.min(W * 0.17, H * 0.08), a: 1 } : null;

  const drawBall = (x: number, y: number, R: number, t: number, al: number) => {
    if (al < 0.01 || R < 2) return;
    g.save(); g.globalAlpha = al;
    const h = g.createRadialGradient(x, y, R * 0.9, x, y, R * 1.45);
    h.addColorStop(0, "rgba(255,232,250,.6)"); h.addColorStop(1, "rgba(255,232,250,0)");
    g.fillStyle = h; g.fillRect(x - R * 1.5, y - R * 1.5, R * 3, R * 3);
    const r = t * 0.11, pic = planet.turn(r);
    if (pic) g.drawImage(pic, x - R, y - R, R * 2, R * 2);
    else { const b = g.createRadialGradient(x - R * 0.3, y - R * 0.4, 0, x, y, R); b.addColorStop(0, "#D5DDFF"); b.addColorStop(1, "#86B6EE"); g.fillStyle = b; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill(); }
    const at = isl.map((o) => {
      const L = o.lon + r, cy = Math.cos(o.lat), X = Math.sin(L) * cy, z = Math.cos(L) * cy, y0 = Math.sin(o.lat);
      return { im: o.im, X, Y: y0 * Math.cos(0.32) - z * Math.sin(0.32), Z: y0 * Math.sin(0.32) + z * Math.cos(0.32) };
    }).sort((a, b) => a.Z - b.Z);
    for (const o of at) {
      if (o.Z < 0.3 || !o.im.width) continue;
      const w = R * 0.62 * (0.45 + 0.55 * o.Z), hh = (w * o.im.height) / o.im.width;
      g.globalAlpha = al * cl((o.Z - 0.3) / 0.25);
      g.save(); g.translate(x + o.X * R, y - o.Y * R); g.rotate(o.X * 0.35); g.drawImage(o.im, -w / 2, -hh * 0.72, w, hh); g.restore();
    }
    g.restore();
  };
  const dot = (p: Light) => {
    if (p.a < 0.01 || p.r < 0.1) return;
    if (p.glow) { const R = p.r * (3 + p.glow * 0.6); g.globalAlpha = p.a * 0.85; g.drawImage(glowOf(p.c), p.x - R, p.y - R, R * 2, R * 2); }
    g.globalAlpha = p.a; g.fillStyle = `rgb(${p.c.map(Math.round).join()})`;
    g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fill();
  };
  const halo = (x: number, y: number, R: number, c: string) => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(${c},.55)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - R, y - R, 2 * R, 2 * R); };
  const picture = (im: HTMLImageElement | null, x: number, y: number, box: number, t: number, al: number, c: string) => {
    if (!im?.width || al < 0.01) return;
    const k = Math.min(box / im.width, box / im.height), w = im.width * k, h = im.height * k;
    g.save(); g.globalAlpha = al; halo(x, y, box * 0.85, c); g.drawImage(im, x - w / 2, y - h / 2 + Math.sin(t * 1.2) * 2 + (1 - al) * 24, w, h); g.restore();
  };
  const aurora = (t: number) => {
    const m = calm ? 0 : 1;
    const bands: [RGB, number, number, number, number, number][] = [[[92, 232, 205], 0.42, 0.3, -0.3, 0.36, 0.23], [[255, 120, 205], 0.62, 0.52, 0.25, 0.44, 0.19], [[120, 150, 255], 0.4, 0.76, -0.14, 0.6, 0.15]];
    bands.forEach(([c, x, y, r, a, v], j) => {
      g.save(); g.translate(W * (x + m * 0.22 * Math.sin(t * v + j * 2)), H * (y + m * 0.06 * Math.sin(t * v * 1.3 + j)));
      g.rotate(r * Math.cos(t * v * 0.7 * m + j)); g.scale(1.5 + m * 0.25 * Math.sin(t * v * 1.1), 0.42 + m * 0.12 * Math.sin(t * v * 1.7 + j));
      g.globalAlpha = a; const R = W * 0.75; g.drawImage(glowOf(c), -R, -R, 2 * R, 2 * R); g.restore();
    });
    g.globalAlpha = 1;
  };
  const letters = (c: WrapCard, a: number) => {
    if (a < 0.01) return;
    g.globalAlpha = a; g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
    if (c === "total" && short) {
      const { s, x0, y0 } = wk();
      g.font = `700 14px ${FONT}`; const tight = words.weekdays.some((m) => g.measureText(m).width > s - 5); words.weekdays.forEach((m, j) => g.fillText(tight ? m[0] : m, x0 + j * s, y0 - s * 0.5 - 14));
    }
    const q = c === "end" && endCal();
    if (q) { g.font = `700 14px ${FONT}`; const tight = words.weekdays.some((m) => g.measureText(m).width > q.s - 5); words.weekdays.forEach((m, j) => g.fillText(tight ? m[0] : m, q.x0 + j * q.s, q.y0 - q.s * 0.5 - 12)); }
    if (c === "total" && !short) {
      const { s, x0, y0, step } = cal();
      g.font = `700 13px ${FONT}`; words.months.forEach((m, j) => g.fillText(m[0], x0 - 16, y0 + j * step));
      // days without an answer: a faint speck, neither a yes nor a no
      g.globalAlpha = a * 0.22;
      for (let m = 0; m <= lastMonth; m++) for (let d = 1, n = new Date(+wrap.period.slice(0, 4), m + 1, 0).getDate(); d <= n; d++) if (!seen.has(`${m}.${d}`) && (m < lastMonth || d <= days[N - 1].d)) { g.beginPath(); g.arc(x0 + (d - 1) * s, y0 + m * step, 1.2, 0, TAU); g.fill(); }
    }
    if (c === "month") words.months.forEach((m, j) => { const on = j === wrap.month?.m; g.globalAlpha = a * (on ? 1 : 0.8); g.font = `${on ? 800 : 600} 17px ${FONT}`; g.fillText(m[0], W / 2 + (j - 5.5) * ((W - 44) / 12), H * 0.87); });
    if (c === "weekday") words.weekdays.forEach((m, j) => { const on = j === wd, q = wdPos(j); g.globalAlpha = a * (on ? 1 : 0.85); g.font = `${on ? 800 : 600} ${on ? 22 : 16}px ${FONT}`; g.fillText(m, q[0], q[1] + (on ? W * 0.27 + 12 : H * 0.05)); });
  };

  let cur: WrapCard = "intro", at = 0, stopped = false, last = 0, raf = 0;
  let now: Light[] = days.map(() => ({ x: W / 2, y: H / 2, r: 0, a: 0, c: WHITE })), from = now;
  let ball: Ball = { x: 0.5, y: 0.52, R: 0, a: 0 }, ballFrom = ball;
  const shown: Partial<Record<WrapCard, number>> = {};
  const DUR = calm ? 0.2 : 1.5;

  const paint = (t: number, dt: number) => {
    const e = (t - at) / DUR, E = ease(cl(e)), tb = ballOf(cur);
    ball = tb ? { x: mix(ballFrom.x, tb.x, E), y: mix(ballFrom.y, tb.y, E), R: mix(ballFrom.R, tb.R, E), a: mix(ballFrom.a, 1, E) } : { ...ballFrom, R: ballFrom.R * (1 - 0.4 * E), a: ballFrom.a * (1 - cl(e * 1.6)) };
    (["total", "month", "streak", "weekday", "link", "note", "end"] as WrapCard[]).forEach((c) => { shown[c] = cl((shown[c] ?? 0) + (c === cur && e > 0.55 ? dt * 2.2 : -dt * 5)); });
    now = days.map((_, k) => {
      const T = place[cur](k, calm ? 0 : t), f = from[k], u = ease(cl((e - rnd(k + 33) * 0.35) / 0.65)), b = Math.sin(u * Math.PI) * (rnd(k + 5) - 0.5) * 90;
      const dx = T.x - f.x, dy = T.y - f.y, L = Math.hypot(dx, dy) || 1, m = cl(L / 160);
      return { x: mix(f.x, T.x, u) - (dy / L) * b * m, y: mix(f.y, T.y, u) + (dx / L) * b * m, r: mix(f.r, T.r, u), a: mix(f.a, T.a, u), c: f.c.map((v, z) => mix(v, T.c[z], u)) as RGB, glow: u > 0.3 ? T.glow : f.glow, back: T.back };
    });
    draw(calm ? 0 : t);
  };
  const draw = (t: number) => {
    aurora(t);
    for (const p of now) if (p.back) dot(p);
    g.globalAlpha = 1; drawBall(ball.x * W, ball.y * H, ball.R, t, ball.a);
    picture(PIC, W / 2, H * 0.7, Math.min(W * 0.4, H * 0.19), t, ease(shown.link ?? 0), "255,214,240");
    picture(NOTE, W / 2, H * 0.7, Math.min(W * 0.5, H * 0.25), t, ease(shown.note ?? 0), "170,190,255");
    for (const p of now) if (!p.back) dot(p);
    const s = shown.streak ?? 0;
    if (s > 0.01 && BOAT.width) {
      const q = wayAt(Math.max(0, run.n - 1)), w = Math.min(W * 0.2, H * 0.1), h = (w * BOAT.height) / BOAT.width, x = q[0] + (q[0] > W / 2 ? -1 : 1) * W * 0.17;
      g.save(); g.globalAlpha = s; halo(x, q[1] - h * 0.4, w * 0.95, "255,200,240"); g.translate(x, q[1] - H * 0.012 + Math.sin(t * 1.6) * 3); g.rotate(Math.sin(t * 1.1) * 0.035); g.drawImage(BOAT, -w / 2, -h, w, h); g.restore();
    }
    (["total", "month", "weekday", "end"] as WrapCard[]).forEach((c) => letters(c, shown[c] ?? 0));
    g.globalAlpha = 1;
  };
  const frame = (ms: number) => {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    const t = ms / 1000, dt = Math.min(0.05, t - last); last = t;
    main.clearRect(0, 0, W, H);
    paint(t, dt);
  };
  const size = () => {
    const r = canvas.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width || 390; H = r.height || 844;
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); main.setTransform(d, 0, 0, d, 0, 0);
  };
  size();
  at = performance.now() / 1000;
  raf = requestAnimationFrame(frame);

  return {
    size,
    go: (card) => {
      if (card === cur && performance.now() / 1000 - at > 0.05) return;
      from = now.map((p) => ({ ...p })); ballFrom = { ...ball }; at = performance.now() / 1000; cur = card;
    },
    // the last card as a picture to share
    room: (r) => { room = r; },
    under: (y) => { words1 = y; },
    still: (c, w, h, scale, free) => {
      const keep = { g, W, H, room, now, ball, shown: { ...shown } }, t = performance.now() / 1000;
      const q = c.getContext("2d")!;
      g = q; W = w; H = h; room = free; q.save(); q.scale(scale, scale);
      for (const k of Object.keys(shown) as WrapCard[]) shown[k] = 0;
      shown.end = 1;
      now = days.map((_, k) => place.end(k, t)); ball = ballOf("end")!;
      draw(t); q.restore();
      ({ g, W, H, room, now, ball } = keep); Object.assign(shown, keep.shown); wayKey = "";
    },
    stop: () => { stopped = true; cancelAnimationFrame(raf); planet.free(); },
  };
};
