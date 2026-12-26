/* ═══════════════════════════════════════════════════════════════════════════
   <finea-gradient> — dégradés dynamiques au rendu pellicule 35 mm
   Composant autonome (Web Component + WebGL), zéro dépendance, zéro build.

   <script src="/finea-gradient.js" defer></script>
   <finea-gradient preset="finea">…contenu…</finea-gradient>

   ATTRIBUTS
     preset    un preset, ou plusieurs séparés par des espaces (= enchaînement).
               « all » = les 10 de la référence. Défaut : finea
     colors    4 ou 5 hex séparés par des virgules (clair, médium, profond, noir
               [, accent]) — remplace preset
     variant   card (défaut) : voile lumineux + plis · ambient : fond flou sombre
     progress  0 → 1 : fige le voile à cette valeur (animé au changement).
               Sert de jauge : score 64 ⇒ progress="0.64"
     loop      rejoue le balayage en boucle
     speed     multiplicateur de vitesse (1 = tempo de la référence, 2,4 s)
     grain     0 → 2, intensité du grain (défaut 1)
     paused    fige l'image

   ÉVÉNEMENTS  gradientprogress {progress} · gradientchange {preset, label, index}
   JS          el.seek(secondes) · FineaGradient.presets

   Un seul contexte WebGL est partagé par toutes les instances ; rendu suspendu
   hors écran / onglet caché ; image fixe si « réduire les animations » ;
   repli en dégradé CSS si WebGL est indisponible.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (!('customElements' in window) || customElements.get('finea-gradient')) return;

  /* [clair, médium, profond, noir, accent?] — accent = teinte du faisceau et du liseré */
  var PRESETS = {
    paris:      { label: 'Parisian Dawn',      colors: ['#F8F2EC', '#D6A4A8', '#5E758E', '#171C24'] },
    nordic:     { label: 'Nordic Winter',      colors: ['#EFF4F6', '#9CB8C6', '#335B5E', '#0D171C'] },
    tokyo:      { label: 'Tokyo Midnight',     colors: ['#F4E6D2', '#E59654', '#1F6E6A', '#0A1114'] },
    california: { label: 'California Haze',    colors: ['#FCE3C4', '#E08266', '#6A587B', '#181722'] },
    hongkong:   { label: 'Hong Kong 1962',     colors: ['#F7DFC2', '#B23532', '#265952', '#120A0A'] },
    arrakis:    { label: 'Arrakis Gold',       colors: ['#FAF0DC', '#E2AF6F', '#9E5B34', '#1A130F'] },
    ocean:      { label: 'Ocean Solitude',     colors: ['#EAF3F5', '#78B0BE', '#244A73', '#07111F'] },
    silver:     { label: 'Silver Gelatin',     colors: ['#F4F3EE', '#BAB8B1', '#545558', '#0D0E10'] },
    roman:      { label: 'Roman Afternoon',    colors: ['#FAF1E1', '#D97B54', '#5E6B47', '#1C1612'] },
    seoul:      { label: 'Seoul Afterglow',    colors: ['#F2EDF6', '#D47B9E', '#3A589C', '#0C1020'] },
    /* Tokens de FINEA.html : cream, gold, navy-soft, navy-deep + turquoise */
    finea:      { label: 'FINEA Souveraineté', colors: ['#FAF7F2', '#C9A961', '#142D5E', '#061533', '#2EC4B6'] }
  };
  var REFERENCE = ['paris', 'nordic', 'tokyo', 'california', 'hongkong', 'arrakis', 'ocean', 'silver', 'roman', 'seoul'];

  /* Constantes relevées image par image sur la vidéo de référence (60 i/s) */
  var CYCLE = 2.4, SWEEP = 1.95, FADE = 0.35;
  var BEAM = [[0, 50], [1, 50], [2, 38], [3.25, 2], [4, -20], [5, -28], [6, -15], [7, -5], [9, 5], [10, 11], [11, 30], [12, 50]];

  function sweepAt(t) {
    var x = Math.min(1, Math.max(0, t / SWEEP));
    return 1 - Math.pow(1 - Math.pow(x, 1.4), 3);
  }
  function beamAngle(t) {
    t = ((t % 12) + 12) % 12;
    for (var i = 1; i < BEAM.length; i++) if (t <= BEAM[i][0]) {
      var a = BEAM[i - 1], b = BEAM[i], k = (t - a[0]) / (b[0] - a[0]);
      k = k * k * (3 - 2 * k);
      return (a[1] + (b[1] - a[1]) * k) * Math.PI / 180;
    }
    return 0;
  }
  function rgb(hex) {
    var h = hex.trim().replace('#', '');
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    if (!/^[0-9a-f]{6}$/i.test(h)) return null;
    var n = parseInt(h, 16);
    return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }

  var VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FRAG = [
    'precision highp float;',
    'uniform vec2 uRes;uniform float uT,uP,uAng,uGrain,uSeed,uAmbient,uDpr;',
    'uniform vec3 c0,c1,c2,c3,cA;',
    'const float PI=3.14159265;',
    'float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}',
    'float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);',
    ' return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}',
    'vec3 screen(vec3 a,vec3 b){return 1.-(1.-a)*(1.-clamp(b,0.,1.));}',
    /* Profil en S du voile : amplitude nulle aux deux extrémités du balayage */
    'float wave(float y,float lag){float ph=uT*1.05-lag*.13;',
    ' return .066*cos(PI*y*.96+.07*lag)+.024*sin(PI*(1.05*y+.42)+ph)+.012*sin(PI*2.1*y-ph*.7+1.);}',
    /* Faisceau : arête nette d'un côté, chute douce de l'autre */
    'float beam(vec2 uv,float asp,float soft){vec2 q=(uv-vec2(.6+.07*sin(uT*.31),.5))*vec2(asp,1.);',
    ' float d=q.x*cos(uAng)+q.y*sin(uAng);',
    ' return smoothstep(-.012-soft,.004+soft*.6,d)*exp(-max(d,0.)*(5.5-soft*6.));}',

    'vec3 card(vec2 uv,float asp){float x=uv.x,y=uv.y;',
    /* 1. zone en attente : médium → profond → noir */
    ' vec3 dark=mix(mix(c0,c1,.55),c2,smoothstep(.12,.52,x));',
    ' dark=mix(dark,c2*.78,smoothstep(.45,.62,x));dark=mix(dark,c3*.92,smoothstep(.56,.88,x));',
    ' dark*=.9+.1*sin(y*PI);',
    /* 2. zone révélée : clair → médium, puis retombée dans l'ombre à droite */
    ' vec3 mid=mix(c1,c0,.34*(1.-y)+.06);',
    ' float xs=mix(x*.6/(uP+.07),x,smoothstep(.45,.85,uP));',
    ' vec3 lit=mix(c0*.985,mid,smoothstep(.0,.5,xs+.1*(y-.5)));',
    ' lit=mix(lit,mid*.965,smoothstep(.4,.62,x));',
    ' lit=mix(lit,mix(c1,c2,.5)*.92,smoothstep(.58,.92,x)*.72);',
    ' lit=mix(lit,mix(c2,c3,.5),smoothstep(.72,1.02,x)*.72);',
    /* 3. plis de tissu dans le sillage du front */
    ' float env=sin(PI*clamp(uP,0.,1.));float amp=.16+.92*pow(max(env,0.),.75);',
    ' float front=mix(-.05,1.06,uP)+wave(y,0.)*amp;',
    ' float hold=smoothstep(.86,1.,uP);',
    ' float shade=0.,lines=0.;',
    ' for(int i=1;i<10;i++){float k=float(i);',
    '  float off=.021*k+.0036*k*k;',
    '  float fx=mix(-.05,1.06,uP)-off*mix(1.,1.12,hold)+wave(y,k)*amp*(1.+.05*k)+.006*sin(uT*.8+k*2.1);',
    '  float d=x-fx;float fade=1.-k/10.5;',
    '  lines+=exp(-abs(d)*uRes.x/uDpr*.75)*fade*(.45+.55*sin(k*1.7+y*3.+uT*.5));',
    '  float w=.012+.0045*k;',
    '  shade+=(smoothstep(-w*2.8,0.,d)*smoothstep(2.5*uDpr/uRes.x,0.,d)-.5*smoothstep(0.,2.5*uDpr/uRes.x,d)*exp(-d/w))*fade*(.5+.5*sin(y*PI*.9+k*.8+.4));}',
    ' float near=exp(-max(front-x,0.)*5.);',
    ' lit+=(-.1*shade)*(.5+.5*c1+.15)*mix(1.,.8,hold);',
    ' lit=screen(lit,mix(c0,vec3(1.),.3)*max(lines,0.)*.3*(.4+near));',
    ' lit=mix(lit,mix(c1,c0,.25),near*.22*(1.-hold));',
    /* 4. assemblage : front, liseré, halation */
    ' float px=uDpr/uRes.x;float d=x-front;',
    ' float slope=(wave(y+.01,0.)-wave(y-.01,0.))*amp/.02*asp;float n=1./sqrt(1.+slope*slope);',
    ' float cover=smoothstep(px,-px,d*n);',
    ' float bloom=exp(-pow((y-.68-.24*sin(uT*.9+1.))*2.6,2.));',
    ' dark=screen(dark,mix(c1,c0,.45)*exp(-max(d,0.)*13.)*(.06+.42*bloom)*smoothstep(0.,.12,uP)*(1.-hold));',
    ' vec3 col=mix(dark,lit,cover);',
    ' vec3 rim=mix(mix(c0,vec3(1.),.35),cA,step(.001,cA.r+cA.g+cA.b)*.35);',
    ' float edge=smoothstep(1.7*px,.2*px,abs(d*n));',
    ' col=mix(col,rim,edge*.82*(1.-.4*hold));',
    ' vec3 halo=mix(c1,vec3(1.,.42,.2),.35);',
    ' col=screen(col,halo*exp(-abs(d*n)*70.)*.17*(1.-hold));',
    /* 5. faisceau traversant */
    ' vec3 bc=mix(mix(c0,c2,.35),cA,step(.001,cA.r+cA.g+cA.b)*.72);',
    ' col=screen(col,bc*beam(uv,asp,0.)*mix(.2,.12,cover));',
    /* 6. reflets de tranche, haut-gauche et bas-droite */
    ' float hy=uDpr/uRes.y;',
    ' float gx=.3+.1*sin(uT*.6),bx=.72+.1*sin(uT*.5+2.);',
    ' col=screen(col,c0*.75*exp(-y/hy*.42)*exp(-pow((x-gx)*4.2,2.)));',
    ' col=screen(col,c0*.7*exp(-(1.-y)/hy*.42)*exp(-pow((x-bx)*4.8,2.)));',
    ' return col;}',

    'vec3 ambient(vec2 uv,float asp){float x=uv.x,y=uv.y;',
    ' float w=.06*sin(uT*.42+y*2.6)+.04*sin(uT*.27-y*4.);',
    ' vec3 col=mix(c1*.39,c3*1.15,smoothstep(.12,.62,x+w));',
    ' col=mix(col,c2*.62,smoothstep(.55,1.,x-w)*(.55+.45*sin(y*PI)));',
    ' col+=c1*.13*exp(-pow((x-.32-w)*5.,2.))*(1.-.5*y);',
    ' vec3 bc=mix(mix(c1,c2,.55),cA,step(.001,cA.r+cA.g+cA.b)*.6);',
    ' col=screen(col,bc*beam(uv,asp,.09)*.42*(1.-.75*y));',
    ' col=mix(col,c3*.5,smoothstep(.5,1.02,y)*.86);',
    ' return col;}',

    'void main(){vec2 uv=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uRes;float asp=uRes.x/uRes.y;',
    ' vec3 col=uAmbient>.5?ambient(uv,asp):card(uv,asp);',
    ' vec2 v=(uv-.5)*vec2(1.,.8);col*=1.-(uAmbient>.5?.5:.12)*dot(v,v);',
    /* Grain argentique : deux tailles de cristaux, plus présent dans les médiums */
    ' vec2 g=gl_FragCoord.xy/uDpr;float gr=(vnoise(g*.95+uSeed*91.7)-.5)*.65+(hash(floor(gl_FragCoord.xy)+uSeed*57.3)-.5)*.6;',
    ' float l=dot(col,vec3(.299,.587,.114));',
    ' col+=gr*uGrain*(.016+.056*l*(1.-l)*2.);',
    ' gl_FragColor=vec4(clamp(col,0.,1.),1.);}'
  ].join('\n');

  /* ── Moteur partagé ─────────────────────────────────────────────────────── */
  var engine = null, engineTried = false;
  function getEngine() {
    if (engineTried) return engine;
    engineTried = true;
    try {
      var cv = document.createElement('canvas');
      var gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
      if (!gl) return null;
      var u = {};
      var build = function () {
        var sh = function (type, src) {
          var s = gl.createShader(type);
          gl.shaderSource(s, src); gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
          return s;
        };
        var pr = gl.createProgram();
        gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT));
        gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
        gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
        gl.useProgram(pr);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        var loc = gl.getAttribLocation(pr, 'p');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        ['uRes', 'uT', 'uP', 'uAng', 'uGrain', 'uSeed', 'uAmbient', 'uDpr', 'c0', 'c1', 'c2', 'c3', 'cA']
          .forEach(function (n) { u[n] = gl.getUniformLocation(pr, n); });
      };
      build();
      engine = { lost: false };
      cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); engine.lost = true; });
      cv.addEventListener('webglcontextrestored', function () {
        try { build(); engine.lost = false; live.forEach(function (el) { el._dirty = true; }); wake(); } catch (e) {}
      });
      /* Le canevas ne fait que grandir ; on dessine dans un coin (évite les réallocations) */
      engine.draw = function (ctx, w, h, s, alpha) {
        if (cv.width < w) cv.width = w;
        if (cv.height < h) cv.height = h;
        gl.viewport(0, 0, w, h);
        gl.uniform2f(u.uRes, w, h);
        gl.uniform1f(u.uT, s.t); gl.uniform1f(u.uP, s.p); gl.uniform1f(u.uAng, beamAngle(s.t));
        gl.uniform1f(u.uGrain, s.grain); gl.uniform1f(u.uSeed, s.seed);
        gl.uniform1f(u.uAmbient, s.ambient ? 1 : 0); gl.uniform1f(u.uDpr, s.dpr);
        for (var i = 0; i < 5; i++) gl.uniform3fv(u[i < 4 ? 'c' + i : 'cA'], s.colors[i] || [0, 0, 0]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        ctx.globalAlpha = alpha;
        ctx.drawImage(cv, 0, cv.height - h, w, h, 0, 0, w, h);
        ctx.globalAlpha = 1;
      };
    } catch (e) {
      engine = null;
      if (window.console) console.warn('[finea-gradient] WebGL indisponible, repli CSS :', e.message);
    }
    return engine;
  }

  /* ── Boucle unique ──────────────────────────────────────────────────────── */
  var live = new Set(), raf = 0, last = 0;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  function frame(now) {
    raf = 0;
    var dt = Math.min(0.1, last ? (now - last) / 1000 : 0); last = now;
    var again = false;
    live.forEach(function (el) { if (el._visible && el._tick(dt)) again = true; });
    if (again && !document.hidden) raf = requestAnimationFrame(frame); else last = 0;
  }
  function wake() { if (!raf && !document.hidden) raf = requestAnimationFrame(frame); }
  document.addEventListener('visibilitychange', wake);
  if (reduced.addEventListener) reduced.addEventListener('change', function () {
    live.forEach(function (el) { el._dirty = true; }); wake();
  });

  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { e.target._visible = e.isIntersecting; });
    wake();
  }, { rootMargin: '80px' }) : null;
  var ro = 'ResizeObserver' in window ? new ResizeObserver(function (es) {
    es.forEach(function (e) { e.target._dirty = true; });
    wake();
  }) : null;

  var CSS = ':host{display:block;position:relative;overflow:hidden;isolation:isolate}' +
    ':host([hidden]){display:none}' +
    'canvas{position:absolute;inset:0;width:100%;height:100%;display:block;z-index:-1;pointer-events:none}';

  class FineaGradient extends HTMLElement {
    static get observedAttributes() { return ['preset', 'colors', 'variant', 'progress', 'loop', 'speed', 'grain', 'paused']; }
    constructor() {
      super();
      var root = this.attachShadow({ mode: 'open' });
      root.innerHTML = '<style>' + CSS + '</style><canvas aria-hidden="true"></canvas><slot></slot>';
      this._cv = root.querySelector('canvas');
      this._ctx = this._cv.getContext('2d');
      this._t = 0; this._p = null; this._visible = !io; this._dirty = true;
      this._idx = -1; this._grainT = 0; this._seed = 0.37; this._pSent = -1;
    }
    connectedCallback() {
      this._read(); live.add(this);
      if (io) io.observe(this);
      if (ro) ro.observe(this);
      wake();
    }
    disconnectedCallback() {
      live.delete(this);
      if (io) io.unobserve(this);
      if (ro) ro.unobserve(this);
    }
    attributeChangedCallback() { if (this.isConnected) { this._read(); wake(); } }

    _read() {
      var custom = (this.getAttribute('colors') || '').split(',').map(function (c) { return rgb(c); });
      var list;
      if (custom.length >= 4 && custom.every(Boolean)) {
        list = [{ id: 'custom', label: '', rgb: custom.slice(0, 5) }];
      } else {
        var ids = (this.getAttribute('preset') || 'finea').trim().toLowerCase().split(/\s+/);
        if (ids[0] === 'all') ids = REFERENCE;
        ids = ids.filter(function (n) { return Object.prototype.hasOwnProperty.call(PRESETS, n); });
        if (!ids.length) ids = ['finea'];
        list = ids.map(function (n) { return { id: n, label: PRESETS[n].label, rgb: PRESETS[n].colors.map(rgb) }; });
      }
      var key = list.map(function (l) { return l.id + l.rgb.join(); }).join('|');
      if (key !== this._key) { this._key = key; this._list = list; this._idx = -1; }
      var num = function (v, d) { v = parseFloat(v); return isFinite(v) ? v : d; };
      var pr = this.getAttribute('progress');
      this._target = pr === null ? null : Math.min(1, Math.max(0, num(pr, 0)));
      this._speed = Math.max(0, num(this.getAttribute('speed'), 1));
      this._grain = Math.min(2, Math.max(0, num(this.getAttribute('grain'), 1)));
      this._ambient = this.getAttribute('variant') === 'ambient';
      this._paused = this.hasAttribute('paused');
      this._loop = this.hasAttribute('loop') || list.length > 1;
      /* Repli CSS, visible aussi avant la première image */
      var c = list[0].rgb.map(function (v) { return 'rgb(' + v.map(function (n) { return Math.round(n * 255); }).join() + ')'; });
      this._cv.style.background = this._ambient
        ? 'linear-gradient(100deg,' + c[2] + ',' + c[3] + ')'
        : 'linear-gradient(95deg,' + c[0] + ',' + c[1] + ' 50%,' + c[2] + ' 88%,' + c[3] + ')';
      this._dirty = true;
    }

    /* Affiche l'instant t (secondes) — utile pour un export ou un scrub au scroll */
    seek(t) { this._t = Math.max(0, +t || 0); this._p = this._target; this._dirty = true; wake(); }

    _tick(dt) {
      var still = this._paused || reduced.matches;
      if (still && !this._dirty) return false;
      if (!still) {
        this._t += dt * this._speed;
        this._grainT += dt;
        if (this._grainT > 1 / 24) { this._grainT = 0; this._seed = Math.random(); } /* 24 i/s */
      }
      var i = 0, local = this._t, p, prev = -1;
      if (this._loop && this._target === null && !(reduced.matches)) {
        var n = Math.floor(this._t / CYCLE);
        i = n % this._list.length; local = this._t - n * CYCLE;
        if (n > 0 && local < FADE) prev = (n - 1) % this._list.length;
      }
      if (this._target !== null) {
        if (this._p === null) this._p = still ? this._target : 0;
        this._p = still ? this._target : this._p + (this._target - this._p) * (1 - Math.exp(-dt * 3.2));
        if (Math.abs(this._target - this._p) < 0.0005) this._p = this._target;
        p = this._p;
      } else p = reduced.matches ? 1 : sweepAt(local);

      if (i !== this._idx) {
        this._idx = i;
        this._emit('gradientchange', { preset: this._list[i].id, label: this._list[i].label, index: i });
      }
      if (Math.round(p * 100) !== this._pSent) {
        this._pSent = Math.round(p * 100);
        this._emit('gradientprogress', { progress: p });
      }
      if (this._paint(i, p, prev, local)) this._dirty = false;
      return !still;
    }
    _emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail: detail })); }

    _paint(i, p, prev, local) {
      var eng = getEngine();
      if (!eng || eng.lost) return !eng;
      var cw = this.clientWidth, ch = this.clientHeight;
      if (!cw || !ch) return true;
      /* Le fond ambient est flou : résolution réduite. Plafond ~2,2 Mpx. */
      var dpr = Math.min(window.devicePixelRatio || 1, this._ambient ? 1 : 2);
      dpr = Math.min(dpr, Math.sqrt(2.2e6 / (cw * ch)));
      var w = Math.max(1, Math.round(cw * dpr)), h = Math.max(1, Math.round(ch * dpr));
      if (this._cv.width !== w || this._cv.height !== h) { this._cv.width = w; this._cv.height = h; }
      var s = { t: this._t, p: p, grain: this._grain, seed: this._seed, ambient: this._ambient, dpr: dpr, colors: this._list[i].rgb };
      if (prev >= 0) {
        var a = local / FADE; a = a * a * (3 - 2 * a);
        eng.draw(this._ctx, w, h, Object.assign({}, s, { p: 1, colors: this._list[prev].rgb }), 1);
        eng.draw(this._ctx, w, h, s, a);
      } else eng.draw(this._ctx, w, h, s, 1);
      return true;
    }
  }
  FineaGradient.presets = PRESETS;
  FineaGradient.reference = REFERENCE;
  window.FineaGradient = FineaGradient;
  customElements.define('finea-gradient', FineaGradient);
})();
