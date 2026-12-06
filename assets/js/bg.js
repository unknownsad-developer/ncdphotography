/* NCDPC page backdrop: slow silk (navy-and-blue in the dark theme, dawn-mist pearl in the light theme), drawn by one small WebGL shader (no video file to download).
   Sits behind everything (z-index -1) in the dark theme. If WebGL is missing, the CSS gradient in site.css stays.
   Reduced motion: one still frame. Hidden tab or light theme: nothing is drawn. */
(function () {
  var root = document.documentElement;
  var cv = document.createElement('canvas');
  cv.id = 'silk'; cv.setAttribute('aria-hidden', 'true');
  var gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return;

  var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  var FS = [
    'precision mediump float;uniform vec2 r;uniform float t,lt;uniform vec3 pa,pm,ph,ps;',
    'float h(vec2 p){',
    '  p+=.75*vec2(sin(p.y*1.1+t*.30),cos(p.x*.9-t*.24));',
    '  p+=.40*vec2(sin(p.y*2.3-t*.20+1.7),cos(p.x*2.0+t*.26));',
    '  float w=p.x*.85+p.y*.55;',
    '  return sin(w*2.1+sin(p.y*1.2+t*.18)*1.6)+.55*sin(p.x*.6-p.y*1.5+t*.13);',
    '}',
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy/r.y,p=uv*1.7;float e=.01,c=h(p);',
    '  vec2 g=vec2(h(p+vec2(e,0.))-c,h(p+vec2(0.,e))-c)/e;',
    '  vec3 n=normalize(vec3(-g*1.05,1.)),L=normalize(vec3(-.6,.55,.55)),H=normalize(L+vec3(0.,0.,1.));',
    '  float d=clamp(dot(n,L),0.,1.),s=pow(clamp(dot(n,H),0.,1.),22.),rim=pow(1.-n.z,3.);',
    '  vec3 base=mix(pa,pm,smoothstep(mix(.05,.12,lt),mix(.50,.62,lt),d));',
    '  vec3 dk=base+ph*rim*.6+ps*s*.70;',
    '  vec3 lg=mix(mix(base,ph,clamp(rim*.7,0.,1.)),ps,clamp(s*.85,0.,1.));',
    '  vec3 col=mix(dk,lg,lt);',
    '  vec2 q=gl_FragCoord.xy/r-.5;float v=dot(q,q);',
    '  col=mix(col*(1.-v*.4),mix(col,pa,v*.55),lt);',
    '  col=mix(col,vec3(1.,.85,.72),lt*.34*smoothstep(.0,1.,q.x+q.y+.25));',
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
  var uL = gl.getUniformLocation(pr, 'lt'), uA = gl.getUniformLocation(pr, 'pa'), uM = gl.getUniformLocation(pr, 'pm'), uH = gl.getUniformLocation(pr, 'ph'), uS = gl.getUniformLocation(pr, 'ps');
  /* the two palettes: dark = electric blue night; light = the site's dawn mist (periwinkle, pearl white, a little peach) */
  var PAL = { dark: [0, [.02, .07, .24], [.04, .36, 1], [.15, .58, 1], [.45, .75, 1]], light: [1, [.75, .82, .94], [.88, .91, .96], [1, .85, .72], [1, 1, 1]] }, shown = '';
  function palette(light) {
    var k = light ? 'light' : 'dark', p = PAL[k]; if (k === shown) return; shown = k;
    gl.uniform1f(uL, p[0]); gl.uniform3fv(uA, p[1]); gl.uniform3fv(uM, p[2]); gl.uniform3fv(uH, p[3]); gl.uniform3fv(uS, p[4]);
  }

  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, conn = navigator.connection || {};
  /* still frame only: reduced motion, Data Saver, or a phone/PC that reports 2 GB of memory or less */
  var still = reduce || conn.saveData || (navigator.deviceMemory && navigator.deviceMemory <= 2), tStill = still ? 14 : null;
  var scale = .5, MIN = .22, t0 = performance.now(), last = 0, raf = 0, hold = false, ready = false, n = 0, sum = 0;

  function size() {
    /* silk is smooth, so draw small and let the browser scale it up; cap the pixel count on big screens */
    var k = Math.min(scale, 900 / Math.max(innerWidth, 1), Math.sqrt(300000 / Math.max(innerWidth * innerHeight, 1)));
    var w = Math.max(2, Math.round(innerWidth * k)), h = Math.max(2, Math.round(innerHeight * k));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
  }
  function draw(now) {
    raf = 0;
    if (hold || document.hidden) return;
    if (!still) {
      var dt = now - last;
      if (dt < 33) { raf = requestAnimationFrame(draw); return; } /* about 30 frames a second */
      if (last) { /* speed watchdog: if 24 frames average under about 18 fps, draw smaller, then freeze */
        sum += dt;
        if (++n === 24) { var avg = sum / n; n = sum = 0; if (avg > 55) { if (scale > MIN) scale = Math.max(MIN, scale * .7); else still = true; } }
      }
    }
    last = now; size(); palette(root.getAttribute('data-theme') === 'light');
    var t = 14 + (now - t0) / 1000; if (still) { if (tStill == null) tStill = t; t = tStill; }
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
  /* start after the page has loaded, so the silk never delays the first paint */
  function start() { setTimeout(function () { ready = true; go(); }, 200); }
  if (document.readyState === 'complete') start(); else addEventListener('load', start);
})();
