/* NCDPC page backdrop: slow navy-and-blue silk, drawn by one small WebGL shader (no video file to download).
   Sits behind everything (z-index -1) in the dark theme. If WebGL is missing, the CSS gradient in site.css stays.
   Reduced motion: one still frame. Hidden tab or light theme: nothing is drawn. */
(function () {
  var root = document.documentElement;
  var cv = document.createElement('canvas');
  cv.id = 'silk'; cv.setAttribute('aria-hidden', 'true');
  var gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return;

  /* phones often compute in half precision, which turns this shader into noisy streaks: use full precision, or a still frame when it is missing */
  var pf = gl.getShaderPrecisionFormat && gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT), HIGH = !!(pf && pf.precision > 0);
  var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  var FS = [
    (HIGH ? 'precision highp float;' : 'precision mediump float;') + 'uniform vec2 r;uniform float t;',
    'float h(vec2 p){',
    '  p+=.75*vec2(sin(p.y*1.1+t*.30),cos(p.x*.9-t*.24));',
    '  p+=.40*vec2(sin(p.y*2.3-t*.20+1.7),cos(p.x*2.0+t*.26));',
    '  float w=p.x*.85+p.y*.55;',
    '  return sin(w*2.1+sin(p.y*1.2+t*.18)*1.6)+.55*sin(p.x*.6-p.y*1.5+t*.13);',
    '}',
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy/r.y,p=uv*1.7;float e=.012,c=h(p);',
    '  vec2 g=vec2(h(p+vec2(e,0.))-c,h(p+vec2(0.,e))-c)/e;',
    '  vec3 n=normalize(vec3(-g*1.05,1.)),L=normalize(vec3(-.6,.55,.55)),H=normalize(L+vec3(0.,0.,1.));',
    '  float d=clamp(dot(n,L),0.,1.),s=pow(clamp(dot(n,H),0.,1.),22.),rim=pow(1.-n.z,3.);',
    '  vec3 abyss=vec3(.02,.07,.24),mid=vec3(.04,.36,1.0),hi=vec3(.15,.58,1.);',
    '  vec3 col=mix(abyss,mid,smoothstep(.05,.50,d));',
    '  col+=hi*rim*.6+vec3(.45,.75,1.)*s*.70;',
    '  vec2 q=gl_FragCoord.xy/r-.5;col*=1.-dot(q,q)*.4;',
    '  gl_FragColor=vec4(col,1.);',
    '}'
  ].join('\n');

  function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; }
  var vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return;
  var pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  var uR = gl.getUniformLocation(pr, 'r'), uT = gl.getUniformLocation(pr, 't');

  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, conn = navigator.connection || {}, mem = navigator.deviceMemory, cores = navigator.hardwareConcurrency;
  /* a phone, or anything with 4 GB / 4 cores or less, gets a lighter silk: smaller picture, about 20 frames a second, frozen while scrolling */
  var phone = matchMedia('(pointer: coarse)').matches || (mem && mem <= 4) || (cores && cores <= 4);
  var FRAME = phone ? 48 : 33, PIXELS = phone ? 140000 : 300000, IDLE = 90000;
  function mem_(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) {} return null; }
  var saved = mem_('ncd-silk'); /* what an earlier page of this visit learned about this device: 'still' or a smaller scale */
  /* still frame only: reduced motion, Data Saver, no full-precision shaders, 2 GB or less, or an earlier page found it too slow */
  var still = reduce || !HIGH || conn.saveData || (mem && mem <= 2) || saved === 'still', tStill = still ? 14 : null;
  var scale = phone ? .35 : .5, MIN = .2; if (saved && saved !== 'still') scale = Math.min(scale, parseFloat(saved) || scale);
  var anim = 14, last = 0, raf = 0, hold = false, ready = false, scrolling = false, idle = false, n = 0, sum = 0;

  function size() {
    /* silk is smooth, so draw small and let the browser scale it up; cap the pixel count */
    var k = Math.min(scale, 900 / Math.max(innerWidth, 1), Math.sqrt(PIXELS / Math.max(innerWidth * innerHeight, 1)));
    var w = Math.max(2, Math.round(innerWidth * k)), h = Math.max(2, Math.round(innerHeight * k));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
  }
  function draw(now) {
    raf = 0;
    if (hold || scrolling || idle || document.hidden || root.getAttribute('data-theme') === 'light') return;
    var dt = last ? now - last : 0;
    if (!still) {
      if (dt && dt < FRAME) { raf = requestAnimationFrame(draw); return; }
      if (dt) { /* speed watchdog: if 24 frames average slower than about 12 fps, draw smaller, then freeze; later pages remember it */
        sum += dt;
        if (++n === 24) { var avg = sum / n; n = sum = 0; if (avg > FRAME * 1.7) { if (scale > MIN) { scale = Math.max(MIN, scale * .7); mem_('ncd-silk', scale.toFixed(2)); } else { still = true; mem_('ncd-silk', 'still'); } } }
      }
      anim += Math.min(dt, 60) / 1000; /* animation time only moves while drawing, so it never jumps after a pause */
    }
    last = now; size();
    var t = anim; if (still) { if (tStill == null) tStill = anim; t = tStill; }
    gl.uniform2f(uR, cv.width, cv.height); gl.uniform1f(uT, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    cv.dataset.q = still ? 'still' : scale.toFixed(2);
    if (!still) raf = requestAnimationFrame(draw);
  }
  function go() { if (ready && !raf) { last = 0; n = sum = 0; raf = requestAnimationFrame(draw); } }

  /* a lost graphics context: hide the canvas and let the CSS gradient show */
  cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); hold = true; cv.style.display = 'none'; root.classList.remove('has-silk'); });

  document.body.appendChild(cv); root.classList.add('has-silk');
  document.addEventListener('visibilitychange', go);
  addEventListener('resize', function () { if (ready) { size(); go(); } });
  new MutationObserver(go).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  /* home page: while the photo hero covers the whole screen the silk is invisible, so do not draw it */
  var hero = document.querySelector('.hero');
  if (hero && 'IntersectionObserver' in window) new IntersectionObserver(function (e) { hold = e[0].intersectionRatio >= .98; if (!hold) go(); }, { threshold: [0, .98, 1] }).observe(hero);
  /* phones: freeze the silk while the page is scrolling, so scrolling stays smooth */
  var st = 0;
  if (phone) addEventListener('scroll', function () { scrolling = true; clearTimeout(st); st = setTimeout(function () { scrolling = false; go(); }, 140); }, { passive: true });
  /* nobody touching the page for 90 seconds: freeze it to save battery; any touch, key or scroll wakes it */
  var it = 0, lw = 0;
  function wake() {
    var now = Date.now(); if (now - lw < 1000 && !idle) return; lw = now;
    if (idle) { idle = false; go(); }
    clearTimeout(it); it = setTimeout(function () { idle = true; }, IDLE);
  }
  ['pointerdown', 'pointermove', 'touchstart', 'keydown', 'wheel', 'scroll'].forEach(function (ev) { addEventListener(ev, wake, { passive: true }); });
  wake();
  /* start after the page has loaded, so the silk never delays the first paint */
  function start() { setTimeout(function () { ready = true; go(); }, 200); }
  if (document.readyState === 'complete') start(); else addEventListener('load', start);
})();
