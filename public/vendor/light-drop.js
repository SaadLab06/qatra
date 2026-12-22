/* =============================================================================================
   Light Drop  ·  light-drop.js  ·  by DivveFlow (@divwitholly)
   ---------------------------------------------------------------------------------------------
   A glowing liquid drop that follows the pointer: a wobbling head, a tail that stretches and
   curves behind it when you move fast, and an outline that's cool on one side and warm on the
   other. One file, no libraries. Works with plain HTML, React, Vue, Next.js or any site builder
   that lets you add custom code.

   HOW IT WORKS
   The drop is a handful of soft blobs (4 for the head, 8 for the tail) added together. Where their
   sum crosses a threshold is the edge, and the shader draws only that edge, at a constant width.
   The head follows the pointer on a spring; each tail blob follows the one in front of it, which
   is what makes the tail swing and curve. It's drawn on a small WebGL canvas that moves with the
   drop, so it costs very little.

   USE IT
     <script src="light-drop.js"></script>
     <script>
       const drop = LightDrop.create({ clickBurst: true });
       // LightDrop.create({ area: '#hero', clickBurst: true });
     </script>

   OPTIONS (all optional)
     area        null      an element or selector; the drop only appears while the pointer is inside it
     size        12        head size in px
     tail        3         tail length (times the head size)
     follow      27        how fast it catches up (lower = more liquid, laggier)
     wobble      0.5       how much the head wobbles
     turn        20        how fast it turns to face the way it's moving
     line        2.6       outline thickness
     halo        0.2       soft glow inside the outline
     brightness  0.8
     colors      { cool: '#6b9efa', warm: '#edb370', glint: '#f2f7ff' }
     hideCursor  true      hide the normal cursor while the drop is showing (text fields keep theirs)
     clickBurst  false     briefly scatter and rejoin the metaballs on a click

   THE RETURNED OBJECT
     drop.set({ size: 18 })   change options live
     drop.destroy()           remove it

   Touchscreens: the drop follows your finger while it's on the screen. With "reduce motion" switched
   on, the drop isn't shown and the normal cursor stays.
   ============================================================================================= */
(() => {
  'use strict';
  if (typeof window === 'undefined') return; // server-side rendering: nothing to do until the browser

  const NH = 4, NT = 8, NB = NH + NT; // head blobs + tail blobs
  const TAU = 2 * Math.PI;
  const BURST_ATTACK = 0.11, BURST_RETURN = 0.37;
  const DEFAULTS = {
    area: null, size: 12, tail: 3, follow: 27, wobble: 0.5, turn: 20, line: 2.6, halo: 0.2, brightness: 0.8,
    colors: { cool: '#6b9efa', warm: '#edb370', glint: '#f2f7ff' }, hideCursor: true, clickBurst: false,
  };

  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `precision highp float;
uniform vec2 uRes,uOrigin;uniform vec3 uB[${NB}];uniform vec3 uT[${NB}];
uniform float uDpr,uAlpha,uLine,uHalo;uniform vec3 uCool,uWarm,uGlint;
vec3 drop(vec2 c){
  /* sum of soft blobs, each squashed along its own axis (uT = axis, stretch). The f = 0.5 line is the
     edge, drawn at a constant width using the distance estimate (f - 0.5) / |gradient of f| */
  float f=0.;vec2 g=vec2(0.);
  for(int i=0;i<${NB};i++){
    vec3 b=uB[i];
    if(b.z<.5)continue;
    vec2 d=c-b.xy,ax=uT[i].xy;float k=1.-1./uT[i].z;
    vec2 q=d-ax*dot(d,ax)*k;
    float r2=b.z*b.z,e=exp(-dot(q,q)/r2);
    f+=e;g-=2.*e/r2*(q-ax*dot(q,ax)*k);
  }
  float gl=max(length(g),1e-5);
  float dist=(f-.5)/gl;
  float lw=uLine*uLine;
  float line=exp(-dist*dist/lw)+.45*exp(-dist*dist/(lw*4.6));
  float halo=uHalo*exp(-dist*dist/60.)*step(dist,0.);
  vec2 n=-g/gl;
  float w=smoothstep(.2,.8,dot(n,vec2(.7071))*.5+.5);     /* cool facing up-left, warm facing down-right */
  vec3 col=mix(uCool,uWarm,w)*(line+halo);
  col+=uGlint*pow(max(dot(n,vec2(-.6,-.8)),0.),12.)*line*.7;   /* a glint toward the light */
  return uAlpha*col;
}
void main(){
  vec2 c=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uDpr+uOrigin;   /* page px (the canvas moves with the drop) */
  vec3 col=drop(c);
  float a=max(col.r,max(col.g,col.b));
  gl_FragColor=vec4(min(col,vec3(a)),a);
}`;

  const hex = (h) => {
    const m = String(h).replace('#', '');
    const v = m.length === 3 ? m.split('').map((x) => x + x).join('') : m;
    return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  };

  const create = (options = {}) => {
    const S = { ...DEFAULTS, ...options, colors: { ...DEFAULTS.colors, ...(options.colors || {}) } };
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const stub = { supported: false, set() {}, destroy() {} };
    if (reduce.matches) return stub;

    const area = typeof S.area === 'string' ? document.querySelector(S.area) : S.area;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.className = 'light-drop-canvas';
    Object.assign(canvas.style, { position: 'fixed', left: '0', top: '0', pointerEvents: 'none', zIndex: '2147483000', willChange: 'transform' });
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) return stub;

    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {};
    ['uRes', 'uOrigin', 'uB', 'uT', 'uDpr', 'uAlpha', 'uLine', 'uHalo', 'uCool', 'uWarm', 'uGlint'].forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));
    gl.enable(gl.SCISSOR_TEST);

    // Hide the normal cursor while the drop is showing (text fields keep theirs).
    const style = document.createElement('style');
    style.textContent = '.ld-no-cursor,.ld-no-cursor *{cursor:none!important}.ld-no-cursor :is(input,textarea,select,[contenteditable="true"]){cursor:auto!important}';
    document.head.append(style);
    const cursorHost = area || document.documentElement;
    document.body.append(canvas);

    let FW = 0, dpr = 1, SC = 1;
    const sizeCanvas = (need) => {
      dpr = Math.min(window.devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.25 : 1.5);
      const w = Math.max(240, Math.min(900, Math.ceil(need / 40) * 40));
      if (w === FW && canvas.width === Math.round(w * dpr)) return;
      FW = w;
      canvas.width = canvas.height = Math.round(FW * dpr);
      canvas.style.width = canvas.style.height = FW + 'px';
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U.uRes, canvas.width, canvas.height);
      gl.uniform1f(U.uDpr, dpr);
    };
    const params = () => {
      gl.uniform1f(U.uLine, S.line);
      gl.uniform1f(U.uHalo, S.halo);
      const b = S.brightness;
      gl.uniform3fv(U.uCool, hex(S.colors.cool).map((v) => v * b));
      gl.uniform3fv(U.uWarm, hex(S.colors.warm).map((v) => v * b));
      gl.uniform3fv(U.uGlint, hex(S.colors.glint).map((v) => v * b));
    };
    const scale = () => (SC = Math.max(0.6, Math.min(1.25, Math.min(innerWidth, innerHeight) / 760)));
    scale();
    sizeCanvas(S.size * SC * (2 * S.tail + 6) * 1.7 + 80);
    params();

    // smooth random noise for the head's wobble
    const seed = Math.random() * 1000;
    const hash = (n) => { const x = Math.sin(n * 127.1 + seed) * 43758.5453; return x - Math.floor(x); };
    const noise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };
    const sn = (x, k) => noise(x + k * 31.7) * 2 - 1;

    const BL = new Float32Array(NB * 3), TA = new Float32Array(NB * 3);
    const qx = new Float32Array(NT), qy = new Float32Array(NT);
    let px = innerWidth / 2, py = innerHeight / 2, vx = 0, vy = 0, ang = 0, stS = 0, t = 0;
    let target = null, active = false, alpha = 0, raf = 0, last = 0, cleared = true;
    let burst = null;

    const inArea = (x, y) => {
      if (!area) return true;
      const b = area.getBoundingClientRect();
      return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
    };
    const setActive = (on) => {
      if (on && alpha < 0.02) {
        // appearing from nothing: start at the pointer instead of flying in from far away
        px = target.x; py = target.y; vx = vy = 0;
        qx.fill(px); qy.fill(py);
        burst = null;
      }
      active = on;
      cursorHost.classList.toggle('ld-no-cursor', on && S.hideCursor && target?.mouse);
      kick();
    };
    const onMove = (e) => {
      const mouse = e.pointerType === 'mouse';
      if (!mouse && e.type === 'pointermove' && e.buttons === 0) return; // touch: only while the finger is down
      target = { x: e.clientX, y: e.clientY, mouse };
      const on = inArea(e.clientX, e.clientY);
      if (on !== active) setActive(on);
    };
    const onUp = (e) => { if (e.pointerType !== 'mouse') setActive(false); };
    const onLeave = () => setActive(false);
    const onClick = (event) => {
      if (!S.clickBurst || reduce.matches || !active || event.detail === 0 || event.pointerType === 'touch') return;
      if (event.target.closest?.('a,button,input,textarea,select,[role="button"],[contenteditable="true"]')) return;
      const spread = burst?.spread ?? 0;
      burst = { age: 0, start: spread, spread, rotation: burst?.rotation ?? Math.random() * TAU };
      kick();
    };
    cursorHost.addEventListener('click', onClick);
    addEventListener('pointermove', onMove, { passive: true });
    addEventListener('pointerdown', onMove, { passive: true });
    addEventListener('pointerup', onUp, { passive: true });
    addEventListener('pointercancel', onUp, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    const onScroll = () => { if (target && area) { const on = inArea(target.x, target.y); if (on !== active) setActive(on); } };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', scale, { passive: true });

    const disperse = (dt, radius) => {
      burst.age += dt;
      if (burst.age >= BURST_ATTACK + BURST_RETURN) {
        burst = null;
        return;
      }
      const out = Math.min(1, burst.age / BURST_ATTACK);
      const back = Math.max(0, (burst.age - BURST_ATTACK) / BURST_RETURN);
      const spread = burst.spread = (1 - (1 - burst.start) * (1 - out) ** 3) * (1 - back * back * (3 - 2 * back));
      const reach = Math.min(1.55 * radius, 38) * spread;

      for (let i = 0; i < NB; i++) {
        const k = i * 3;
        const head = i < NH;
        const phase = head ? i / NH : (i - NH + 0.5) / NT;
        const direction = burst.rotation + phase * TAU + (head ? -0.12 : 0.14) * spread;
        const distance = reach * (head ? 0.71 : 0.89 + (i % 2) * 0.11);

        // The base positions keep tracking the pointer. Pull the tail in close during the burst.
        if (head) {
          BL[k + 2] *= 1 - 0.28 * spread;
        } else {
          BL[k] += (px - BL[k]) * 0.72 * spread;
          BL[k + 1] += (py - BL[k + 1]) * 0.72 * spread;
          BL[k + 2] = Math.max(BL[k + 2], radius * (0.24 + (i % 2) * 0.04) * spread);
        }
        BL[k] += Math.cos(direction) * distance;
        BL[k + 1] += Math.sin(direction) * distance;
        TA[k + 2] += (1 - TA[k + 2]) * spread;
      }
    };

    const frame = (dt) => {
      // 1. Head: a critically damped spring that glides behind the pointer.
      if (target) {
        const k = S.follow, decay = Math.exp(-k * dt);
        const dx = px - target.x, dy = py - target.y, sx = vx + k * dx, sy = vy + k * dy;
        px = target.x + (dx + sx * dt) * decay; py = target.y + (dy + sy * dt) * decay;
        vx = (vx - k * sx * dt) * decay; vy = (vy - k * sy * dt) * decay;
      }
      alpha += ((active ? 1 : 0) - alpha) * (1 - Math.exp(-(active ? 6 : 10) * dt));
      const e = 1 - Math.pow(1 - Math.min(1, alpha), 3);
      const R = S.size * SC * (0.55 + 0.45 * e);
      const sp = Math.hypot(vx, vy), st = Math.min(1, sp / 900);
      const ease = (rate) => 1 - Math.exp(-rate * dt);
      // The squash direction turns toward the motion (never snaps), and the squash eases in and out.
      if (sp > 30) { let da = Math.atan2(vy, vx) - ang; da = Math.atan2(Math.sin(da), Math.cos(da)); ang += da * ease(S.turn); }
      stS += (st - stS) * ease(6);
      const ux = Math.cos(ang), uy = Math.sin(ang);
      for (let i = 0; i < NH; i++) {
        const w = t * (0.55 + i * 0.13), wb = S.wobble * (1 - 0.4 * stS);
        BL[i * 3] = px + R * 0.95 * wb * sn(w, 10 + i * 2) + ux * R * 0.18 * stS;
        BL[i * 3 + 1] = py + R * 0.8 * wb * sn(w * 1.07, 11 + i * 2) + uy * R * 0.18 * stS;
        BL[i * 3 + 2] = R * (0.58 + 0.2 * sn(w * 1.3, 20 + i)) * (1 - 0.2 * stS);
        TA[i * 3] = ux; TA[i * 3 + 1] = uy; TA[i * 3 + 2] = 1 + 0.35 * stS;
      }
      // 2. Tail: each link follows the one ahead, held within a maximum gap, so it stretches on fast
      //    moves, curves with the path and folds back in when you stop.
      const seg = (R * S.tail) / NT;
      let lx = px, ly = py, len = 0;
      for (let j = 0; j < NT; j++) {
        const f = ease(30 - j * 1.6);
        qx[j] += (lx - qx[j]) * f; qy[j] += (ly - qy[j]) * f;
        let dx = qx[j] - lx, dy = qy[j] - ly, l = Math.hypot(dx, dy);
        if (l > seg) { qx[j] = lx + (dx / l) * seg; qy[j] = ly + (dy / l) * seg; dx = qx[j] - lx; dy = qy[j] - ly; l = seg; }
        len += l;
        const k = NH + j;
        BL[k * 3] = qx[j]; BL[k * 3 + 1] = qy[j];
        TA[k * 3] = l > 0.5 ? -dx / l : ux; TA[k * 3 + 1] = l > 0.5 ? -dy / l : uy; TA[k * 3 + 2] = 1.6;
        lx = qx[j]; ly = qy[j];
      }
      const grow = Math.min(1, len / (R * 0.6));
      for (let j = 0; j < NT; j++) {
        const u = (j + 1) / NT;
        BL[(NH + j) * 3 + 2] = grow > 0.03 ? R * (0.52 - 0.38 * Math.pow(u, 0.85)) * grow : 0;
      }
      if (burst) disperse(dt, R);

      // 3. Draw only the drop's bounding box, on a small canvas centred on it.
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let i = 0; i < NB; i++) {
        const r = BL[i * 3 + 2];
        if (r < 0.5) continue;
        const m = r * 2.6 * (i < NH ? 1 + 0.35 * stS : 1.6) + 14;
        x0 = Math.min(x0, BL[i * 3] - m); x1 = Math.max(x1, BL[i * 3] + m);
        y0 = Math.min(y0, BL[i * 3 + 1] - m); y1 = Math.max(y1, BL[i * 3 + 1] + m);
      }
      if (alpha < 0.01 || x1 < x0) {
        if (!cleared) { gl.clearColor(0, 0, 0, 0); gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); cleared = true; }
        return;
      }
      const need = Math.max(x1 - x0, y1 - y0) + 40;
      if (need > FW || need < FW * 0.45) sizeCanvas(need * 1.25);
      const ox = Math.round((x0 + x1) / 2 - FW / 2), oy = Math.round((y0 + y1) / 2 - FW / 2);
      canvas.style.transform = `translate3d(${ox}px,${oy}px,0)`;
      gl.uniform2f(U.uOrigin, ox, oy);
      gl.uniform3fv(U.uB, BL);
      gl.uniform3fv(U.uT, TA);
      gl.uniform1f(U.uAlpha, e);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST);
      const sx = Math.max(0, Math.floor((x0 - ox) * dpr)), sy = Math.max(0, Math.floor((FW - (y1 - oy)) * dpr));
      const sw = Math.min(canvas.width, Math.ceil((x1 - ox) * dpr)) - sx, shh = Math.min(canvas.height, Math.ceil((FW - (y0 - oy)) * dpr)) - sy;
      if (sw > 0 && shh > 0) { gl.scissor(sx, sy, sw, shh); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      cleared = false;
    };

    const tick = (now) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      t += dt;
      frame(dt);
      // Keep going while it's showing or fading out; stop completely once it's gone.
      raf = (active || alpha > 0.01) && !document.hidden ? requestAnimationFrame(tick) : 0;
      if (!raf) last = 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
    document.addEventListener('visibilitychange', kick);

    return {
      supported: true,
      canvas,
      set(next) {
        Object.assign(S, next, next.colors ? { colors: { ...S.colors, ...next.colors } } : {});
        params();
        if (next.hideCursor === false) cursorHost.classList.remove('ld-no-cursor');
        kick();
      },
      destroy() {
        cancelAnimationFrame(raf);
        cursorHost.removeEventListener('click', onClick);
        removeEventListener('pointermove', onMove);
        removeEventListener('pointerdown', onMove);
        removeEventListener('pointerup', onUp);
        removeEventListener('pointercancel', onUp);
        removeEventListener('resize', scale);
        removeEventListener('scroll', onScroll);
        document.documentElement.removeEventListener('pointerleave', onLeave);
        document.removeEventListener('visibilitychange', kick);
        cursorHost.classList.remove('ld-no-cursor');
        canvas.remove();
        style.remove();
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      },
    };
  };

  window.LightDrop = { create };
})();
