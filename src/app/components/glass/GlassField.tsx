import React, { useEffect, useRef } from 'react';

/**
 * Orchard Glass hero background: soft blush / apricot / sage colour field with
 * a warm pool of honey light that leans toward the pointer. Plain WebGL 1 so it
 * runs everywhere; falls back to the CSS blobs underneath if WebGL is missing.
 * Pauses when off-screen or the tab is hidden; stays still for reduced motion.
 */
const FRAG = `
precision mediump float;
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uMouse;
uniform float uDark;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.0-2.0*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.0,a=0.5;mat2 r=mat2(0.8,0.6,-0.6,0.8);
 for(int i=0;i<4;i++){v+=a*noise(p);p=r*p*2.02;a*=0.5;}return v;}
void main(){
 vec2 p=(gl_FragCoord.xy-0.5*uRes)/uRes.y;
 vec2 m=(uMouse-0.5)*uRes/uRes.y;
 float t=uTime;
 vec3 base=mix(vec3(0.957,0.937,0.929),vec3(0.105,0.090,0.105),uDark);
 vec3 blush=mix(vec3(0.949,0.714,0.776),vec3(0.42,0.22,0.30),uDark);
 vec3 apricot=mix(vec3(0.969,0.745,0.541),vec3(0.45,0.28,0.16),uDark);
 vec3 sage=mix(vec3(0.812,0.886,0.690),vec3(0.20,0.30,0.18),uDark);
 vec3 honey=mix(vec3(0.957,0.639,0.231),vec3(0.70,0.42,0.12),uDark);
 vec2 q=p+0.22*vec2(fbm(p*1.3+t*0.04),fbm(p*1.3+5.2-t*0.04))-0.11;
 vec3 col=base;
 vec2 a=vec2(-0.20+0.10*sin(t*0.11),0.40+0.07*cos(t*0.09));
 vec2 b=vec2(0.22+0.06*cos(t*0.08),0.02+0.10*sin(t*0.10));
 vec2 c=vec2(-0.12+0.10*sin(t*0.07+2.0),-0.40+0.07*cos(t*0.12));
 col=mix(col,blush,0.85*exp(-dot(q-a,q-a)/0.06));
 col=mix(col,apricot,0.80*exp(-dot(q-b,q-b)/0.05));
 col=mix(col,sage,0.80*exp(-dot(q-c,q-c)/0.07));
 vec2 home=vec2(0.0,0.2);
 vec2 g=home+(m-home)*0.18;
 vec2 gq=(p-g)/vec2(1.3,1.0);
 float wob=fbm(p*2.6+vec2(t*0.07,-t*0.05));
 float pool=exp(-dot(gq,gq)/0.055);
 col=mix(col,honey,clamp(0.38*pool*(0.75+0.5*wob),0.0,1.0));
 col+=vec3(1.0,0.97,0.9)*(0.10-0.06*uDark)*exp(-dot(gq,gq)/0.014);
 float dap=smoothstep(0.62,0.9,fbm(p*5.0+vec2(t*0.05,t*0.03)));
 col+=vec3(1.0,0.98,0.92)*dap*(0.06-0.03*uDark);
 col+=(hash(gl_FragCoord.xy)-0.5)*0.02;
 gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);
}`;

export function GlassField({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false });
    if (!gl) { canvas.style.display = 'none'; return; }

    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.style.display = 'none'; return; }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uTime = gl.getUniformLocation(prog, 'uTime');
    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uMouse = gl.getUniformLocation(prog, 'uMouse');
    const uDark = gl.getUniformLocation(prog, 'uDark');

    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0, visible = true, last = performance.now(), time = 12;
    let aim = [0.5, 0.5], mouse = [0.5, 0.5], inside = false;

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
      if (inside) aim = [x, 1 - y];
    };
    window.addEventListener('pointermove', onMove);

    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (!calm.matches) time += dt;
      if (!inside && !calm.matches) aim = [0.5 + 0.3 * Math.sin(time * 0.37), 0.5 + 0.24 * Math.sin(time * 0.53 + 1.1)];
      const k = 1 - Math.pow(0.9, dt * 60);
      mouse = [mouse[0] + (aim[0] - mouse[0]) * k, mouse[1] + (aim[1] - mouse[1]) * k];
      const scale = Math.min(window.devicePixelRatio || 1, 1.25) * 0.75;
      const w = Math.max(2, Math.round(canvas.clientWidth * scale)), h = Math.max(2, Math.round(canvas.clientHeight * scale));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.uniform1f(uTime, time);
      gl.uniform2f(uRes, w, h);
      gl.uniform2f(uMouse, mouse[0], mouse[1]);
      gl.uniform1f(uDark, document.documentElement.classList.contains('dark') ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const tick = (now: number) => {
      draw(now);
      raf = visible && !document.hidden && !calm.matches ? requestAnimationFrame(tick) : 0;
    };
    const start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); });
    io.observe(canvas);
    const onVis = () => { if (!document.hidden) start(); };
    document.addEventListener('visibilitychange', onVis);
    const mo = new MutationObserver(() => draw(performance.now()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    draw(performance.now());
    start();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect(); mo.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVis);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  return (
    <div aria-hidden="true" className={className ?? 'absolute inset-0 overflow-hidden'}>
      <GlassBlobs />
      <canvas ref={ref} className="absolute inset-0 w-full h-full block" />
    </div>
  );
}

/** Static blurred colour blobs: the calm background for ordinary screens. */
export function GlassBlobs({ tint = 'default' }: { tint?: 'default' | 'cool' | 'warm' | 'green' }) {
  const sets: Record<string, [string, string, string]> = {
    default: ['var(--blob-1)', 'var(--blob-2)', 'var(--blob-3)'],
    cool: ['var(--blob-4)', 'var(--blob-1)', 'var(--blob-3)'],
    warm: ['var(--blob-2)', 'var(--blob-1)', 'var(--blob-5)'],
    green: ['var(--blob-3)', 'var(--blob-5)', 'var(--blob-2)'],
  };
  const [a, b, c] = sets[tint];
  return (
    <div aria-hidden="true" className="glass-blobs absolute inset-0 overflow-hidden pointer-events-none">
      <div className="glass-blob" style={{ left: '-30%', top: '-12%', width: '110vmin', height: '110vmin', background: a }} />
      <div className="glass-blob" style={{ right: '-35%', top: '30%', width: '100vmin', height: '100vmin', background: b }} />
      <div className="glass-blob" style={{ left: '-20%', bottom: '-20%', width: '105vmin', height: '90vmin', background: c }} />
    </div>
  );
}
