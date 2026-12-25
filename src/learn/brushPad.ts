// The brush: trace one character stroke by stroke, in stroke order, on washi.
// The model shows every stroke faintly, the current one in red with its starting point. Each accepted stroke is
// inked cleanly (the model path, drawn as a brush line) and graded: perfect strokes chain into a combo.
// After three misses on a stroke the brush shows it (that stroke is assisted). Placeholder look.

import { gradeStroke, samplePath, type CharStrokes, type Pt, type StrokeGrade } from './strokes';

export interface BrushResult { grades: StrokeGrade[]; assisted: number; perfect: number; maxCombo: number }

export function brushPad(host: HTMLElement, ch: string, data: CharStrokes, onStroke?: (g: StrokeGrade, combo: number) => void): Promise<BrushResult> {
  const wrap = document.createElement('div');
  wrap.className = 'bp';
  wrap.innerHTML = `<canvas></canvas><div class="bp-hud"><span class="bp-n"></span><span class="bp-combo"></span></div>`;
  host.appendChild(wrap);
  const canvas = wrap.querySelector('canvas')!, ctx = canvas.getContext('2d')!;
  const nEl = wrap.querySelector<HTMLElement>('.bp-n')!, comboEl = wrap.querySelector<HTMLElement>('.bp-combo')!;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let S = 0;                                              // canvas size in CSS px (square)
  const size = () => {
    S = Math.min(wrap.clientWidth, wrap.clientHeight - (host.classList.contains('sr-pad') ? 0 : 24), 340);
    canvas.style.width = canvas.style.height = `${S}px`;
    canvas.width = canvas.height = S * dpr;
    ctx.setTransform((S * dpr) / 109, 0, 0, (S * dpr) / 109, 0, 0);
  };
  const models = data.s.map(d => samplePath(d, 24));
  const paths = data.s.map(d => new Path2D(d));

  return new Promise(resolve => {
    let k = 0, combo = 0, maxCombo = 0, misses = 0, assisted = 0, perfect = 0;
    const grades: StrokeGrade[] = [];
    let drawing: Pt[] | null = null, flash: { g: StrokeGrade; t: number } | null = null;

    const draw = () => {
      ctx.clearRect(0, 0, 109, 109);
      // washi grid (十字)
      ctx.save(); ctx.strokeStyle = 'rgba(160,120,80,.25)'; ctx.lineWidth = 0.5; ctx.setLineDash([2, 2]);
      ctx.beginPath(); ctx.moveTo(54.5, 4); ctx.lineTo(54.5, 105); ctx.moveTo(4, 54.5); ctx.lineTo(105, 54.5); ctx.stroke(); ctx.restore();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // the model, faint
      ctx.strokeStyle = 'rgba(60,40,30,.13)'; ctx.lineWidth = 6;
      for (let i = k; i < paths.length; i++) ctx.stroke(paths[i]);
      // inked strokes
      for (let i = 0; i < k; i++) {
        ctx.strokeStyle = 'rgba(20,14,18,.92)'; ctx.lineWidth = 6.4; ctx.stroke(paths[i]);
        ctx.strokeStyle = 'rgba(20,14,18,.35)'; ctx.lineWidth = 7.6; ctx.stroke(paths[i]);
      }
      // the current stroke and its starting point
      if (k < paths.length) {
        ctx.save(); ctx.strokeStyle = misses >= 2 ? 'rgba(200,50,40,.75)' : 'rgba(200,50,40,.35)'; ctx.lineWidth = 6; ctx.setLineDash(misses >= 2 ? [] : [3, 4]);
        ctx.stroke(paths[k]); ctx.restore();
        const p0 = models[k][0], p1 = models[k][3];
        ctx.fillStyle = '#c8322a'; ctx.beginPath(); ctx.arc(p0.x, p0.y, 2.8, 0, 7); ctx.fill();
        // direction tick
        const a = Math.atan2(p1.y - p0.y, p1.x - p0.x);
        ctx.strokeStyle = '#c8322a'; ctx.lineWidth = 1.2; ctx.beginPath();
        ctx.moveTo(p0.x + Math.cos(a) * 4, p0.y + Math.sin(a) * 4); ctx.lineTo(p0.x + Math.cos(a) * 9, p0.y + Math.sin(a) * 9); ctx.stroke();
      }
      // what the finger is drawing
      if (drawing && drawing.length > 1) {
        ctx.strokeStyle = 'rgba(30,20,25,.7)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(drawing[0].x, drawing[0].y);
        for (const p of drawing) ctx.lineTo(p.x, p.y); ctx.stroke();
      }
      if (flash && performance.now() - flash.t < 500) {
        const col = flash.g === 'perfect' ? '#d9a13a' : flash.g === 'good' || flash.g === 'ok' ? '#3bb36a' : '#e0553f';
        ctx.save(); ctx.globalAlpha = 1 - (performance.now() - flash.t) / 500; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(2, 2, 105, 105); ctx.restore();
        requestAnimationFrame(draw);
      }
      nEl.textContent = k < paths.length ? `${ch} · stroke ${k + 1} / ${paths.length}` : `${ch} · done`;
      comboEl.textContent = combo >= 2 ? `${combo} perfect in a row` : '';
    };

    const toBox = (e: PointerEvent): Pt => { const r = canvas.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * 109, y: ((e.clientY - r.top) / r.height) * 109 }; };
    canvas.addEventListener('pointerdown', e => { if (k >= paths.length) return; e.preventDefault(); canvas.setPointerCapture(e.pointerId); drawing = [toBox(e)]; draw(); });
    canvas.addEventListener('pointermove', e => { if (!drawing) return; drawing.push(toBox(e)); draw(); });
    const up = () => {
      if (!drawing) return;
      const pts = drawing; drawing = null;
      const { grade } = gradeStroke(pts, models[k]);
      flash = { g: grade, t: performance.now() };
      if (grade === 'perfect' || grade === 'good' || grade === 'ok') {
        grades.push(grade); k++; misses = 0;
        if (grade === 'perfect') { perfect++; combo++; maxCombo = Math.max(maxCombo, combo); } else combo = 0;
      } else {
        misses++; combo = 0;
        if (misses >= 3) { grades.push('ok'); assisted++; k++; misses = 0; }   // the brush shows it: assisted
      }
      onStroke?.(grade, combo);
      draw();
      if (k >= paths.length) setTimeout(() => { wrap.remove(); resolve({ grades, assisted, perfect, maxCombo }); }, 650);
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', () => { drawing = null; draw(); });
    requestAnimationFrame(() => { size(); draw(); });
  });
}
