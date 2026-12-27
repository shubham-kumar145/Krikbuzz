// The simple top view of the ground, for slow phones and for people who prefer less movement.
import type { Ball } from '../../../shared/types.ts';
import { team } from '../../../shared/teams.ts';
import { CENTRE, FIELD, playOf, ROPE, toward, type Play, type View } from './plan.ts';

export class Field2D implements View {
  private g: CanvasRenderingContext2D;
  private ball: Ball | null = null;
  private act: Play | null = null;
  private t0 = 0;
  private frame = 0;
  private on = false;
  private c = { batting: ['#f4b41a', '#222'], bowling: ['#20409a', '#fff'] };
  constructor(
    private canvas: HTMLCanvasElement,
    private calm = false,
  ) {
    this.g = canvas.getContext('2d')!;
    this.resize();
  }
  wait(c: { batting: string[]; bowling: string[] }) {
    this.c = c as typeof this.c;
    this.draw();
  }
  play(b: Ball) {
    this.ball = b;
    this.act = playOf(b);
    this.c = { batting: team(b.batting).colors, bowling: team(b.bowling).colors };
    this.t0 = performance.now();
    this.kick();
  }
  cheer() {}
  resize() {
    const r = Math.min(devicePixelRatio, 2);
    this.canvas.width = this.canvas.clientWidth * r;
    this.canvas.height = this.canvas.clientHeight * r;
    this.draw();
  }
  run(on: boolean) {
    this.on = on;
    if (on) this.kick();
    else cancelAnimationFrame(this.frame);
  }
  dispose() {
    this.run(false);
  }
  private kick() {
    cancelAnimationFrame(this.frame);
    if (!this.on) return;
    this.draw();
    if (!this.calm && performance.now() - this.t0 < 1800) this.frame = requestAnimationFrame(() => this.kick());
  }
  draw() {
    const {
      g,
      canvas: { width: w, height: h },
    } = this;
    if (!w || !h) return;
    const s = Math.min(w, h) / (ROPE * 2 + 14),
      X = (x: number) => w / 2 + x * s,
      Y = (z: number) => h / 2 - (z - CENTRE) * s * -1;
    const dot = (x: number, z: number, r: number, c: string, edge?: string) => {
      g.beginPath();
      g.arc(X(x), Y(z), r * s, 0, 7);
      g.fillStyle = c;
      g.fill();
      if (edge) {
        g.strokeStyle = edge;
        g.lineWidth = s * 0.6;
        g.stroke();
      }
    };
    g.fillStyle = '#1b5a3c';
    g.fillRect(0, 0, w, h);
    g.save();
    g.beginPath();
    g.arc(X(0), Y(CENTRE), ROPE * s, 0, 7);
    g.clip();
    for (let i = -8; i < 8; i++) {
      g.fillStyle = i % 2 ? '#3f9a47' : '#47a44d';
      g.fillRect(0, Y(CENTRE) + i * 8 * s, w, 8 * s + 1);
    }
    g.restore();
    g.beginPath();
    g.arc(X(0), Y(CENTRE), ROPE * s, 0, 7);
    g.strokeStyle = '#fbf5e2';
    g.lineWidth = s;
    g.stroke();
    g.beginPath();
    g.arc(X(0), Y(CENTRE), 28 * s, 0, 7);
    g.strokeStyle = 'rgba(255,255,255,.45)';
    g.lineWidth = s * 0.5;
    g.stroke();
    g.fillStyle = '#d3b87f';
    g.fillRect(X(-2.2), Y(-1.5), 4.4 * s, 23 * s);
    for (const [a, d] of FIELD) {
      const [x, z] = toward(a, d);
      dot(x, z + 1, 1.7, this.c.bowling[0], '#fff');
    }
    dot(0, -6, 1.7, this.c.bowling[0], '#fff');
    dot(0.6, 24, 1.7, this.c.bowling[0], '#fff');
    dot(-0.9, 1, 1.7, this.c.batting[0], '#111');
    dot(-3.4, 19, 1.7, this.c.batting[0], '#111');
    if (!this.act || !this.ball) return;
    const t = this.calm ? 9 : (performance.now() - this.t0) / 1000,
      k = Math.min(1, Math.max(0, (t - 0.25) / 1)),
      e = 1 - (1 - k) ** 1.6,
      end = this.act.end;
    const x = end[0] * e,
      z = 1 + (end[2] - 1) * e;
    g.beginPath();
    g.moveTo(X(0), Y(1));
    g.lineTo(X(x), Y(z));
    g.strokeStyle = this.ball.wicket ? '#ff8a80' : '#fff6d6';
    g.lineWidth = s * 0.9;
    g.setLineDash(this.act.peak > 5 ? [s * 3, s * 2] : []);
    g.stroke();
    g.setLineDash([]);
    dot(x, z, 1.5 + (this.act.peak > 5 ? Math.sin(k * Math.PI) * 1.6 : 0), '#fff', '#c0392b');
  }
}
