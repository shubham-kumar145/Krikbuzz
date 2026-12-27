// The 3D stadium. The bowler runs in while we wait, so the shot can start the moment a ball arrives.
import * as T from 'three';
import type { Ball } from '../../../shared/types.ts';
import { player, team } from '../../../shared/teams.ts';
import { Figure, luminance, paint } from './figures.ts';
import { CENTRE, FIELD, playOf, ROPE, toward, type Cam, type P, type Party, type Play, type View } from './plan.ts';

const DELIVERY = 0.4; // seconds from the bowler's hand to the bat
const RUNUP = 1.05;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const fixed = (seed: number) => {
  const x = Math.sin(seed * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

export class Stadium3D implements View {
  private gl: T.WebGLRenderer;
  private scene = new T.Scene();
  private cam = new T.PerspectiveCamera(36, 1, 0.5, 420);
  private look = new T.Vector3(0, 1.6, 2);
  private bowler: Figure;
  private striker: Figure;
  private partner: Figure;
  private keeper: Figure;
  private umpire: Figure;
  private field: Figure[] = [];
  private ballMesh: T.Mesh;
  private shade: T.Mesh;
  private trail: T.Mesh[] = [];
  private stumps: T.Mesh[] = [];
  private bails: T.Mesh[] = [];
  private crowd = { time: { value: 0 }, joy: { value: 0.1 } };
  private fanTints: T.InstancedMesh;
  private crowdKey = '';
  private ball: Ball | null = null;
  private act: Play | null = null;
  private t0 = 0;
  private interval = 0;
  private joy = 0.1;
  private cheers = 0;
  /** 1 = normal time, 2 and 4 = fast replays, 0 = paused. */
  speed: (rate: number) => void;
  private frame = 0;
  private on = false;
  private last = 0;
  private cut = false;
  private clock: () => number;
  private hemi!: T.HemisphereLight;
  private sun!: T.DirectionalLight;
  private glows: T.Sprite[] = [];
  private daySky: T.Texture | null = null;
  private nightSky: T.Texture | null = null;
  private cam0: Cam = 'tv';
  private camCut = true;
  private track: T.Mesh | null = null;
  private party: Party = null;
  private close = false;
  private win: { side: 'batting' | 'bowling'; at: number } | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    clock = () => performance.now() / 1000,
  ) {
    // The stadium keeps its own time, so a replay can run at 2x or 4x, and a pause can freeze the picture.
    let r0 = clock(),
      v0 = r0,
      rate = 1;
    this.clock = () => v0 + (clock() - r0) * rate;
    this.speed = (k: number) => {
      v0 = this.clock();
      r0 = clock();
      rate = k;
    };
    this.gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    this.scene.fog = new T.Fog('#bcd6e6', 130, 320);
    this.sky();
    this.ground();
    this.fanTints = this.stands();
    this.lights();
    this.hemi = new T.HemisphereLight('#e9f4e2', '#2c6b3f', 2.1);
    this.scene.add(this.hemi);
    this.sun = new T.DirectionalLight('#fff3d2', 2.2);
    this.sun.position.set(-50, 80, 60);
    this.scene.add(this.sun);

    const add = (f: Figure) => {
      this.scene.add(f.root);
      return f;
    };
    this.bowler = add(new Figure({ skin: 1 }));
    this.keeper = add(new Figure({ skin: 2, gloves: true, pads: true }));
    this.umpire = add(new Figure({ skin: 3, umpire: true }));
    this.striker = add(new Figure({ skin: 0, helmet: true, bat: true, pads: true }));
    this.partner = add(new Figure({ skin: 2, helmet: true, bat: true, pads: true }));
    FIELD.forEach((_, i) => this.field.push(add(new Figure({ skin: i }))));
    for (const z of [0, 20]) {
      for (const x of [-0.13, 0, 0.13]) {
        const s = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.95, 8), paint('#f4dfa6'));
        s.position.set(x, 0.48, z);
        this.scene.add(s);
        this.stumps.push(s);
      }
      for (const x of [-0.07, 0.07]) {
        const b = new T.Mesh(new T.BoxGeometry(0.14, 0.035, 0.04), paint('#d9483b'));
        b.position.set(x, 0.98, z);
        this.scene.add(b);
        this.bails.push(b);
      }
    }
    this.ballMesh = new T.Mesh(
      new T.SphereGeometry(0.17, 14, 12),
      new T.MeshLambertMaterial({ color: '#fff', emissive: '#d8d4c4', emissiveIntensity: 0.55 }),
    );
    this.scene.add(this.ballMesh);
    for (let i = 0; i < 9; i++) {
      const m = new T.Mesh(
        this.ballMesh.geometry,
        new T.MeshBasicMaterial({
          color: '#fff6d6',
          transparent: true,
          opacity: 0.34 * (1 - i / 9),
          depthWrite: false,
        }),
      );
      m.scale.setScalar(0.92 - i * 0.07);
      this.scene.add(m);
      this.trail.push(m);
    }
    this.shade = new T.Mesh(
      new T.CircleGeometry(0.22, 14),
      new T.MeshBasicMaterial({ color: '#04140c', transparent: true, opacity: 0.4, depthWrite: false }),
    );
    this.shade.rotation.x = -Math.PI / 2;
    this.scene.add(this.shade);
    this.cam.position.set(1.4, 5.4, 41);
    this.resize();
  }

  // ---- The ground ----
  private texture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  private sky() {
    this.scene.background = this.daySky = this.texture(4, 256, (g) => {
      const l = g.createLinearGradient(0, 0, 0, 256);
      l.addColorStop(0, '#2f6fb8');
      l.addColorStop(0.4, '#6fa8de');
      l.addColorStop(0.62, '#b9daf2');
      l.addColorStop(0.74, '#e8f4fb');
      l.addColorStop(1, '#e8f4fb');
      g.fillStyle = l;
      g.fillRect(0, 0, 4, 256);
    });
  }
  private ground() {
    const grass = this.texture(1024, 1024, (g) => {
      g.fillStyle = '#3c9545';
      g.fillRect(0, 0, 1024, 1024);
      for (let i = 0; i < 16; i += 2) {
        g.fillStyle = '#4fb055';
        g.fillRect(0, i * 64, 1024, 64);
      }
      for (let i = 0; i < 16; i += 2) {
        g.fillStyle = 'rgba(255,255,255,.045)';
        g.fillRect(i * 64, 0, 64, 1024);
      }
      const v = g.createRadialGradient(512, 512, 300, 512, 512, 560);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,30,10,.18)');
      g.fillStyle = v;
      g.fillRect(0, 0, 1024, 1024);
      for (let i = 0; i < 9000; i++) {
        g.fillStyle = i % 2 ? 'rgba(255,255,200,.035)' : 'rgba(0,40,10,.05)';
        g.fillRect(fixed(i) * 1024, fixed(i + 9999) * 1024, 2, 5);
      }
      g.strokeStyle = 'rgba(255,255,255,.65)';
      g.lineWidth = 3;
      g.setLineDash([12, 9]);
      g.beginPath();
      g.ellipse(512, 512, 212, 226, 0, 0, 7);
      g.stroke();
    });
    const field = new T.Mesh(new T.CircleGeometry(ROPE + 5, 72), new T.MeshLambertMaterial({ map: grass }));
    field.rotation.x = -Math.PI / 2;
    field.position.z = CENTRE;
    this.scene.add(field);
    const rope = new T.Mesh(new T.TorusGeometry(ROPE, 0.28, 8, 120), paint('#fbf5e2'));
    rope.rotation.x = -Math.PI / 2;
    rope.position.set(0, 0.2, CENTRE);
    this.scene.add(rope);
    const pitch = new T.Mesh(
      new T.PlaneGeometry(3.3, 23.5),
      new T.MeshLambertMaterial({
        map: this.texture(64, 512, (g) => {
          g.fillStyle = '#d3b87f';
          g.fillRect(0, 0, 64, 512);
          for (let i = 0; i < 700; i++) {
            g.fillStyle = i % 2 ? 'rgba(120,80,30,.12)' : 'rgba(255,240,200,.16)';
            g.fillRect(fixed(i) * 64, fixed(i + 50) * 512, 3, 7);
          }
          g.fillStyle = '#fff';
          for (const y of [66, 444]) g.fillRect(3, y, 58, 3);
          for (const y of [38, 472]) g.fillRect(8, y, 48, 3);
        }),
      }),
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(0, 0.025, CENTRE);
    this.scene.add(pitch);
    const words = this.texture(2048, 64, (g) => {
      for (let i = 0; i < 4; i++) {
        g.fillStyle = i % 2 ? '#f6efd9' : '#0f4a33';
        g.fillRect(i * 512, 0, 512, 64);
        g.fillStyle = i % 2 ? '#0f4a33' : '#f6efd9';
        g.font = '800 44px "Big Shoulders Display", sans-serif';
        g.textAlign = 'center';
        g.fillText(
          ['Krikbuzz Live', 'Krik Super League', 'Every ball counts', 'Krik Super League'][i],
          i * 512 + 256,
          48,
        );
      }
    });
    words.wrapS = T.RepeatWrapping;
    words.repeat.x = -7;
    const boards = new T.Mesh(
      new T.CylinderGeometry(ROPE + 5, ROPE + 5, 1.7, 90, 1, true),
      new T.MeshBasicMaterial({ map: words, side: T.BackSide }),
    );
    boards.position.set(0, 0.85, CENTRE);
    this.scene.add(boards);
    const screen = new T.Mesh(new T.PlaneGeometry(15, 7), paint('#f3f3ec'));
    screen.position.set(0, 3.6, CENTRE - ROPE - 4.4);
    this.scene.add(screen);
  }
  private stands() {
    const step = [
      [ROPE + 6, 1.7],
      [ROPE + 22, 9.6],
      [ROPE + 22, 12.4],
      [ROPE + 24, 12.4],
      [ROPE + 40, 22.4],
      [ROPE + 40, 24],
    ];
    const seats = new T.Mesh(
      new T.LatheGeometry(
        step.map(([x, y]) => new T.Vector2(x, y)),
        72,
      ),
      new T.MeshLambertMaterial({ color: '#17503b', side: T.DoubleSide }),
    );
    seats.position.z = CENTRE;
    this.scene.add(seats);
    const roof = new T.Mesh(
      new T.LatheGeometry([new T.Vector2(ROPE + 27, 27.4), new T.Vector2(ROPE + 43, 30)], 72),
      new T.MeshLambertMaterial({ color: '#efe5c6', side: T.DoubleSide }),
    );
    roof.position.z = CENTRE;
    this.scene.add(roof);
    const wall = new T.Mesh(
      new T.CylinderGeometry(ROPE + 41, ROPE + 41, 7, 72, 1, true),
      new T.MeshLambertMaterial({ color: '#0f3b2b', side: T.DoubleSide }),
    );
    wall.position.set(0, 27, CENTRE);
    this.scene.add(wall);
    // People sit in rows. Each is one body and one head, copied thousands of times. The graphics card moves them, so it is cheap.
    const spots: [number, number, number][] = [];
    for (let row = 0; row < 20; row++) {
      const top = row > 9,
        k = row % 10,
        rad = top ? ROPE + 25 + k * 1.5 : ROPE + 7.6 + k * 1.5,
        y = top ? 13.5 + k * 0.94 : 3 + k * 0.76,
        n = Math.floor((rad * 6.283) / 1.42);
      for (let i = 0; i < n; i++)
        if (fixed(row * 997 + i) < 0.9 && i % 34 > 1) spots.push([((i + (row % 2) / 2) / n) * 6.283, rad, y]); // gaps are the stairs
    }
    const jump = (m: T.Material) => {
      m.onBeforeCompile = (sh) => {
        sh.uniforms.time = this.crowd.time;
        sh.uniforms.joy = this.crowd.joy;
        sh.vertexShader =
          'uniform float time; uniform float joy;\n' +
          sh.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
        float ph = fract(sin(floor(instanceMatrix[3][0] * 9.0) * 12.9 + floor(instanceMatrix[3][2] * 9.0) * 78.2) * 43758.5);
        transformed.y += abs(sin(time * (5.0 + ph * 3.0) + ph * 6.28)) * joy * (0.3 + ph) * 1.3;`,
          );
      };
      return m;
    };
    const people = new T.InstancedMesh(
      new T.BoxGeometry(0.82, 1.05, 0.5),
      jump(new T.MeshLambertMaterial({ color: '#fff' })),
      spots.length,
    );
    const heads = new T.InstancedMesh(
      new T.IcosahedronGeometry(0.3, 0).translate(0, 0.86, 0),
      jump(new T.MeshLambertMaterial({ color: '#fff' })),
      spots.length,
    );
    const m = new T.Matrix4(),
      q = new T.Quaternion(),
      up = new T.Vector3(0, 1, 0),
      one = new T.Vector3(1, 1, 1),
      tones = ['#8d5a3b', '#a9714b', '#c68e62', '#5f3b24', '#2a2420'].map((c) => new T.Color(c));
    spots.forEach(([a, rad, y], i) => {
      q.setFromAxisAngle(up, -a + Math.PI / 2);
      m.compose(new T.Vector3(Math.cos(a) * rad, y, CENTRE + Math.sin(a) * rad), q, one);
      people.setMatrixAt(i, m);
      heads.setMatrixAt(i, m);
      heads.setColorAt(i, tones[i % 5]);
    });
    heads.frustumCulled = false;
    this.scene.add(heads);
    people.frustumCulled = false;
    this.scene.add(people);
    return people;
  }
  private lights() {
    const glow = this.texture(128, 128, (g) => {
      const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      r.addColorStop(0, 'rgba(255,250,225,.95)');
      r.addColorStop(0.3, 'rgba(255,244,200,.35)');
      r.addColorStop(1, 'rgba(255,244,200,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 128, 128);
    });
    for (const a of [0.62, 2.52, 4.3, 5.12]) {
      const r = ROPE + 47,
        x = Math.cos(a) * r,
        z = CENTRE + Math.sin(a) * r;
      const pole = new T.Mesh(new T.CylinderGeometry(0.6, 1.1, 40, 8), paint('#c9d3c4'));
      pole.position.set(x, 20, z);
      this.scene.add(pole);
      const panel = new T.Group();
      panel.position.set(x, 41, z);
      panel.lookAt(0, 0, CENTRE);
      const back = new T.Mesh(new T.BoxGeometry(16, 9, 0.8), paint('#24443a'));
      panel.add(back);
      for (let i = 0; i < 15; i++) {
        const l = new T.Mesh(new T.CircleGeometry(1.15, 12), new T.MeshBasicMaterial({ color: '#fffbe6', fog: false }));
        l.position.set((i % 5) * 3 - 6, Math.floor(i / 5) * 2.7 - 2.7, 0.5);
        panel.add(l);
      }
      this.scene.add(panel);
      const s = new T.Sprite(
        new T.SpriteMaterial({
          map: glow,
          transparent: true,
          depthWrite: false,
          fog: false,
          blending: T.AdditiveBlending,
        }),
      );
      s.scale.set(40, 40, 1);
      s.position.set(x * 0.98, 41, CENTRE + (z - CENTRE) * 0.98);
      this.scene.add(s);
      this.glows.push(s);
    }
  }

  // ---- What the page can ask for ----
  wait(c: { batting: string[]; bowling: string[] }, interval: number) {
    this.dress(c);
    this.interval = interval;
  }
  private dress(c: { batting: string[]; bowling: string[] }) {
    const key = JSON.stringify(c);
    if (key === this.crowdKey) return;
    this.crowdKey = key;
    [this.striker, this.partner].forEach((f) => f.colors(c.batting));
    [this.bowler, this.keeper, ...this.field].forEach((f) => f.colors(c.bowling));
    const tints = [
      c.batting[0],
      c.bowling[0],
      '#f3ead0',
      c.batting[0],
      c.bowling[1],
      '#8fc48a',
      c.bowling[0],
      '#dfe9da',
    ].map((x) => new T.Color(x));
    for (let i = 0; i < this.fanTints.count; i++)
      this.fanTints.setColorAt(i, tints[Math.floor(fixed(i + 21) * tints.length)]);
    this.fanTints.instanceColor!.needsUpdate = true;
  }
  play(b: Ball, interval: number) {
    const bat = team(b.batting).colors,
      bowl = team(b.bowling).colors,
      ink = (c: string[]) => (luminance(c[0]) > 0.4 ? '#101510' : '#ffffff');
    this.dress({ batting: bat, bowling: bowl });
    this.striker.number(String(player(b.striker).number), ink(bat));
    this.partner.number(String(player(b.nonStriker).number), ink(bat));
    this.bowler.number(String(player(b.bowler).number), ink(bowl));
    this.ball = b;
    this.act = playOf(b);
    this.t0 = this.clock();
    this.interval = interval;
    this.tracking(b);
    this.party = null;
    this.win = null;
    this.joy = b.batRuns === 6 || b.wicket ? 1 : b.batRuns === 4 ? 0.75 : Math.max(this.joy, 0.14);
  }
  cheer(level: number) {
    this.cheers = Math.min(1, level);
  }
  celebrate(kind: Party) {
    this.party = kind;
    if (kind) this.joy = 1;
  }
  victory(side: 'batting' | 'bowling') {
    this.win = { side, at: this.clock() + 2.2 };
  }
  /** A night match: a dark sky, and the field lit by the four floodlights, which glow brighter. */
  night(on: boolean) {
    if (on && !this.nightSky)
      this.nightSky = this.texture(4, 256, (g) => {
        const l = g.createLinearGradient(0, 0, 0, 256);
        l.addColorStop(0, '#02060f');
        l.addColorStop(0.45, '#0a1730');
        l.addColorStop(0.7, '#1b2c4a');
        l.addColorStop(1, '#22344f');
        g.fillStyle = l;
        g.fillRect(0, 0, 4, 256);
      });
    this.scene.background = on ? this.nightSky : this.daySky;
    (this.scene.fog as T.Fog).color.set(on ? '#131f33' : '#bcd6e6');
    this.hemi.color.set(on ? '#dfe8ff' : '#e9f4e2');
    this.hemi.groundColor.set(on ? '#1d4a2c' : '#2c6b3f');
    this.hemi.intensity = on ? 1.35 : 2.1;
    this.sun.color.set(on ? '#f4f7ff' : '#fff3d2');
    this.sun.intensity = on ? 2.6 : 2.2;
    this.sun.position.set(on ? 0 : -50, on ? 95 : 80, on ? CENTRE : 60);
    for (const g of this.glows) {
      g.scale.setScalar(on ? 70 : 40);
      (g.material as T.SpriteMaterial).opacity = on ? 1 : 0.85;
    }
    if (!this.on) this.draw();
  }
  camera(c: Cam) {
    if (c !== this.cam0) {
      this.cam0 = c;
      this.camCut = true;
    }
  }
  /** Ball tracking for an LBW: release, bounce, the pad, and where it would have gone (into the stumps). */
  private tracking(b: Ball) {
    if (this.track) {
      this.scene.remove(this.track);
      this.track.geometry.dispose();
      this.track = null;
    }
    if (b.wicket?.kind !== 'lbw') return;
    const [bx, bz] = this.bounce(b),
      pad: P = [this.lineX(b) * 0.4, 0.45, 1.1];
    const curve = new T.CatmullRomCurve3(
      [
        new T.Vector3(0.5, 2.75, 18.4),
        new T.Vector3(bx, 0.12, bz),
        new T.Vector3(...pad),
        new T.Vector3(0, 0.55, -0.05),
      ],
      false,
      'catmullrom',
      0.1,
    );
    this.track = new T.Mesh(
      new T.TubeGeometry(curve, 48, 0.09, 8),
      new T.MeshBasicMaterial({ color: '#ff3b2f', transparent: true, opacity: 0.75, depthWrite: false }),
    );
    this.track.visible = false;
    this.scene.add(this.track);
  }
  /** Where the ball bounces. Balls saved before pitch data existed bounce on a good length. */
  private bounce(b: Ball): [number, number] {
    return [this.lineX(b), b.pitch ? Math.max(1.6, b.pitch.z + 1) : 5.4];
  }
  /** Sideways position of the ball. Pitch x is plus on the batter's off side, which is minus x for a right-hander. */
  private lineX(b: Ball) {
    const side = player(b.striker).hand === 'Left' ? -1 : 1;
    return b.extra?.kind === 'wide' ? 1.25 * 0.7 : b.pitch ? -b.pitch.x * side : 0.18 * 0.7;
  }
  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.gl.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.fov = w / h < 1.45 ? 46 : 37;
    this.cam.updateProjectionMatrix();
  }
  run(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    cancelAnimationFrame(this.frame);
    const loop = () => {
      if (!this.on) return;
      this.draw();
      this.frame = requestAnimationFrame(loop);
    };
    if (on) {
      this.last = this.clock();
      loop();
    }
  }
  dispose() {
    this.run(false);
    this.scene.traverse((o) => {
      const m = o as T.Mesh;
      m.geometry?.dispose();
    });
    this.gl.dispose();
  }

  // ---- One frame ----
  draw() {
    const now = this.clock(),
      dt = Math.min(0.1, now - this.last || 0.016);
    this.last = now;
    const t = this.ball ? now - this.t0 : 99,
      gap = this.interval / 1000;
    this.joy += (0.1 + this.cheers * 0.6 - this.joy) * Math.min(1, dt * 0.9);
    this.crowd.joy.value = this.joy;
    this.crowd.time.value = now;
    this.moveBowler(t, gap, now);
    this.moveBatters(t, gap, now);
    const ball = this.ballAt(t);
    this.moveField(t, ball, now);
    this.moveUmpire(t);
    this.moveStumps(t);
    const show = !!this.ball && t < Math.max(1.6, gap - 0.75);
    this.ballMesh.visible = this.shade.visible = show;
    this.ballMesh.position.set(...ball);
    this.shade.position.set(ball[0], 0.05, ball[2]);
    this.trail.forEach((m, i) => {
      const p = this.ballAt(Math.max(0, t - 0.022 * (i + 1)));
      m.position.set(...p);
      m.visible =
        show && !!this.act && (this.act.peak > 5 || this.act.rope || t < DELIVERY) && t < this.flight() + DELIVERY;
    });
    if (this.track) this.track.visible = t > DELIVERY + 0.35 && t < Math.max(2.4, gap - 0.6);
    if (this.win && now > this.win.at) this.moveWin(now - this.win.at, now);
    this.moveCamera(t, gap, ball, dt);
    this.ballMesh.scale.setScalar(
      Math.min(2.6, Math.max(1, this.cam.position.distanceTo(this.ballMesh.position) / 36)),
    ); // a far ball would be too small to see
    this.gl.render(this.scene, this.cam);
  }
  /** Seconds the ball travels after the bat. Shorter when the match runs fast. */
  private flight() {
    return Math.min(
      this.act?.peak && this.act.peak > 5 ? 1.35 : 1.1,
      Math.max(0.5, (this.interval || 2600) / 1000 - 1.1),
    );
  }
  private ballAt(t: number): P {
    const a = this.act,
      b = this.ball;
    if (!a || !b) return [0.5, 2.6, 19];
    const wide = b.extra?.kind === 'wide' ? 1.25 : 0.18;
    if (t < DELIVERY) {
      // hand, bounce, bat
      const k = clamp(t / DELIVERY),
        [bx, bz] = this.bounce(b),
        at = clamp((18.4 - bz) / 17.3); // the bounce comes later for a full ball
      return k < at
        ? [mix(0.5, bx, k / at), mix(2.75, 0.18, (k / at) ** 1.3), mix(18.4, bz, k / at)]
        : [mix(bx, wide, (k - at) / (1 - at)), mix(0.18, 0.95, (k - at) / (1 - at)), mix(bz, 1.1, (k - at) / (1 - at))];
    }
    const quick = a.keeper || a.bowled || b.wicket?.kind === 'lbw',
      k = clamp((t - DELIVERY) / (quick ? 0.28 : this.flight())),
      s = a.peak > 5 ? k : 1 - (1 - k) ** 1.7;
    const bounce = a.peak > 5 || quick ? 0 : Math.abs(Math.sin(k * 9)) * 0.7 * (1 - k);
    return [mix(wide, a.end[0], s), mix(0.95, a.end[1], s) + 4 * a.peak * k * (1 - k) + bounce, mix(1.1, a.end[2], s)];
  }
  private moveBowler(t: number, gap: number, now: number) {
    const f = this.bowler,
      mark = 29,
      r = f.root;
    r.position.x = 0.75;
    f.still();
    if (t < 0.45) {
      // arm comes over, and he follows through
      const k = t / 0.45;
      r.position.z = mix(19.2, 16.6, ease(k));
      r.rotation.y = Math.PI;
      f.running(k * 5, 0.7);
      f.arms[1].rotation.set(mix(-3.1, -0.3, clamp(k * 2.4)), 0, 0.1);
      f.body.rotation.x = 0.4;
      return;
    }
    const start = gap ? gap - RUNUP : Infinity; // when the next run-up begins
    if (t >= start) {
      const k = Math.min(0.96, (t - start) / RUNUP);
      r.position.z = mix(mark, 19.2, k);
      r.rotation.y = Math.PI;
      f.running(now * 15, 1);
      if (k > 0.85) f.arms[1].rotation.set(mix(0.6, -3.1, (k - 0.85) / 0.11), 0, 0.1);
      return;
    }
    const w = this.ball?.wicket;
    if (w && w.kind !== 'runout' && t < start - 0.05) {
      // a wicket: he runs off to the side and leaps, punching the air
      const k = ease((t - 0.45) / 0.55);
      r.position.z = mix(16.6, 12.5, k);
      r.position.x = mix(0.75, 3.6, k);
      if (k < 1) {
        r.rotation.y = Math.PI * 0.8;
        f.running(now * 15, 1);
        return;
      }
      r.rotation.y = 0;
      f.still();
      f.body.position.y = Math.abs(Math.sin(now * 6)) * 0.32;
      f.arms[1].rotation.set(-2.9 + Math.sin(now * 12) * 0.25, 0, 0.15);
      f.arms[0].rotation.set(-1.1, 0, -0.7);
      return;
    }
    const back = clamp((t - 0.45) / Math.max(0.5, Math.min(1.4, start - 0.55)));
    r.position.z = mix(16.6, mark, ease(back));
    r.position.x = mix(0.75, 1.7, Math.sin(back * Math.PI));
    r.rotation.y = back < 0.95 ? 0 : Math.PI;
    if (back < 0.95) f.running(now * 11, 0.7);
    if (this.ball?.wicket && this.ball.wicket.kind !== 'runout') f.handsUp();
  }
  private moveBatters(t: number, gap: number, now: number) {
    const a = this.act,
      b = this.ball,
      side = b && player(b.striker).hand === 'Left' ? -1 : 1;
    const s = this.striker,
      p = this.partner;
    s.still();
    p.still();
    const runTime = Math.max(0.6, Math.min(1.25 + (a?.runs ?? 1) * 0.15, (gap || 2.6) - 1.35)),
      from = DELIVERY + 0.12; // long holds don't slow the running
    if (a?.runs && t > from) {
      // run between the wickets
      const k = clamp((t - from) / runTime) * a.runs,
        leg = Math.min(Math.floor(k), a.runs - 1),
        f = k - leg,
        up = leg % 2 === 0,
        done = k >= a.runs;
      s.root.position.set(-1.7, 0, up ? mix(1.2, 18.8, f) : mix(18.8, 1.2, f));
      p.root.position.set(1.7, 0, up ? mix(18.8, 1.2, f) : mix(1.2, 18.8, f));
      s.root.rotation.y = up ? 0 : Math.PI;
      p.root.rotation.y = up ? Math.PI : 0;
      if (!done) {
        s.running(now * 17);
        p.running(now * 17 + 1);
      } else this.cheerBatters(t, gap, now);
      return;
    }
    p.root.position.set(-1.7, 0, 18.6);
    p.root.rotation.y = Math.PI;
    s.root.position.set(-0.55 * side, 0, 0.95);
    s.root.rotation.y = -side * Math.PI * 0.46;
    // Bat goes up while the ball comes, then swings through it.
    const lift = this.ball ? ease(t / (DELIVERY * 0.7)) : 0,
      swing = ease((t - DELIVERY + 0.13) / 0.22),
      rest = ease((t - 1.25) / 0.3),
      leave = b?.extra?.kind === 'wide';
    const big = a?.hit && b!.batRuns >= 4 ? 1 : a?.hit && b!.batRuns ? 0.7 : 0.4;
    const r = leave ? lift * 0.9 * (1 - rest) : (lift * 1.15 * (1 - swing) - swing * 2.4 * big) * (1 - rest);
    for (const arm of s.arms) {
      arm.rotation.x = -0.5;
      arm.rotation.z = r * side + (arm === s.arms[0] ? 0.25 : -0.12);
    }
    s.body.rotation.x = 0.16;
    s.body.rotation.y = swing * (1 - rest) * 0.7 * -side;
    if (b?.wicket && t > 1.1) {
      s.body.rotation.x = 0.32;
    }
    this.cheerBatters(t, gap, now);
  }
  /** Fifty: the batter turns to the crowd and raises the bat. Hundred: both arms up and a jump, and the partner claps. */
  private cheerBatters(t: number, gap: number, now: number) {
    const b = this.ball,
      end = Math.max(2.4, gap - 0.7),
      six = !this.party && b?.batRuns === 6;
    if ((!this.party && !six) || t < 1.4 || t > end) return;
    const s = this.striker,
      p = this.partner,
      k = ease((t - 1.4) / 0.35),
      wave = Math.sin(now * 5) * 0.2,
      d = t - 1.4;
    s.still();
    if (six) {
      // a big hit: a fist pump at the bat and a nod to the partner
      s.arms[0].rotation.set(mix(0, -2.6, k) + Math.sin(now * 14) * 0.25 * k, 0, -0.3);
      s.arms[1].rotation.set(-0.5, 0, 0.3);
      s.body.position.y = Math.abs(Math.sin(now * 8)) * 0.12 * k;
      return;
    }
    // Fifty: bat high to the dressing room, the other arm up, turning to each side of the crowd.
    // Hundred: a run, a leap with both arms up, helmet-off style wave, and the partner comes to hug.
    s.root.rotation.y = mix(s.root.rotation.y, Math.sin(d * 1.3) * 0.7, k);
    s.arms[1].rotation.set(mix(0, -3.0, k) + wave, 0, 0.28);
    s.arms[0].rotation.set(mix(0, -2.7, k) - wave, 0, -0.4);
    if (this.party === 'hundred') {
      const run = ease(d / 0.9);
      s.root.position.z += run * 3.2;
      if (d < 0.9) s.running(now * 15, 1);
      else {
        s.body.position.y = Math.abs(Math.sin(now * 6)) * 0.45;
        s.arms[0].rotation.set(-2.9 - wave, 0, -0.5);
      }
      const meet = ease((d - 0.6) / 1.2);
      p.still();
      p.root.position.set(
        mix(p.root.position.x, s.root.position.x + 1.1, meet),
        0,
        mix(p.root.position.z, s.root.position.z + 0.6, meet),
      );
      p.face(s.root.position.x, s.root.position.z);
      if (meet < 1) p.running(now * 15, 1);
      else {
        p.arms[0].rotation.set(-1.5, 0, 0.9);
        p.arms[1].rotation.set(-1.5, 0, -0.9);
      }
    } else {
      s.body.position.y = Math.abs(Math.sin(now * 3)) * 0.06;
      const c = Math.sin(now * 16) * 0.35 * k;
      p.still();
      p.root.rotation.y = mix(p.root.rotation.y, 0, k);
      p.arms[0].rotation.set(-1.3, 0, 0.5 + c);
      p.arms[1].rotation.set(-1.3, 0, -0.5 - c);
    }
  }
  private moveField(t: number, ball: P, now: number) {
    const a = this.act,
      k = this.keeper;
    k.root.position.set(0.2, 0, -6);
    k.root.rotation.y = 0;
    k.ready();
    if (a?.keeper) {
      k.root.position.x = mix(0.2, a.end[0], ease(t / DELIVERY));
      if (this.ball?.wicket?.kind === 'stumped') k.root.position.z = -1.7;
      if (this.ball?.wicket && t > 0.75) {
        k.still();
        k.handsUp();
      }
    }
    let near = -1,
      best = 1e9;
    if (a?.hit && !a.keeper)
      FIELD.forEach(([an, d], i) => {
        const [x, z] = toward(an, d),
          g = Math.hypot(x - a.end[0], z + 1 - a.end[2]);
        if (g < best) {
          best = g;
          near = i;
        }
      });
    this.field.forEach((f, i) => {
      const [x, z] = toward(FIELD[i][0], FIELD[i][1]);
      f.root.position.set(x, 0, z + 1);
      if (i === near && t > DELIVERY && a) {
        const run =
            ease((t - DELIVERY) / this.flight()) *
            (1 - ease((t - this.interval / 1000 + 0.7) / 0.5) * (this.interval ? 1 : 0)),
          stop = a.rope ? 0.62 : 1;
        f.root.position.x = mix(x, a.end[0], run * stop);
        f.root.position.z = mix(z + 1, a.end[2], run * stop);
        f.face(ball[0], ball[2]);
        if (run > 0.02 && run < 0.98) f.running(now * 16);
        else if (a.catcher && run >= 0.98) {
          f.still();
          f.handsUp();
          f.root.rotation.y = 0;
        } else f.ready();
      } else {
        f.face(0, 1);
        f.ready();
        const w = this.ball?.wicket,
          end = Math.max(2.2, this.interval / 1000 - 0.3);
        if (w && t > 0.8 && t < end && Math.hypot(x - 3.6, z + 1 - 12.5) < 40) {
          // the close fielders run in to the bowler
          const k = ease((t - 0.8) / 0.9) * 0.7;
          f.root.position.x = mix(x, 3.6, k);
          f.root.position.z = mix(z + 1, 12.5, k);
          if (k < 0.69) {
            f.face(3.6, 12.5);
            f.running(now * 15);
          } else {
            f.still();
            f.handsUp();
            f.body.position.y = Math.abs(Math.sin(now * 6 + i)) * 0.2;
          }
        } else if (w && t > 0.9 && t < 2) {
          f.still();
          f.handsUp();
        }
      }
    });
  }
  private moveUmpire(t: number) {
    const u = this.umpire,
      b = this.ball;
    u.root.position.set(-3.3, 0, 22.6);
    u.root.rotation.y = Math.PI;
    u.still();
    if (!b || t < 1 || t > 2.2) return;
    if (b.wicket) u.arms[1].rotation.set(-3, 0, 0);
    else if (b.batRuns === 6) u.handsUp();
    else if (b.batRuns === 4) u.arms[1].rotation.set(-1.4, Math.sin(t * 14) * 0.7, 0);
    else if (b.extra?.kind === 'wide') {
      u.arms[0].rotation.set(0, 0, -1.57);
      u.arms[1].rotation.set(0, 0, 1.57);
    } else if (b.extra?.kind === 'noball') u.arms[1].rotation.set(0, 0, 1.57);
  }
  private moveStumps(t: number) {
    const w = this.ball?.wicket?.kind,
      broken = w === 'bowled' || w === 'stumped' || w === 'runout',
      from = w === 'bowled' ? DELIVERY + 0.08 : w === 'stumped' ? 0.8 : 1.35,
      k = broken ? clamp((t - from) / 0.6) : 0,
      back = this.interval && t > this.interval / 1000 - 0.8;
    const e = back ? 0 : k;
    this.stumps.slice(0, 3).forEach((s, i) => {
      const f = w === 'bowled' ? e : 0;
      s.rotation.set(-f * (1.1 + i * 0.35), 0, (i - 1) * f * 0.7);
      s.position.set(
        (i - 1) * 0.13 + (i - 1) * f * 0.5,
        0.48 + Math.sin(f * Math.PI) * 0.7 - f * 0.25,
        -f * (1.1 + i * 0.4),
      );
    });
    this.bails.slice(0, 2).forEach((s, i) => {
      s.position.set(
        (i ? 0.07 : -0.07) + (i ? 1 : -1) * e * 0.9,
        0.98 + Math.sin(e * Math.PI) * 1.4 - e * 0.93,
        -e * 1.3,
      );
      s.rotation.z = e * 9;
    });
  }
  /** The match is won. Winners gather and jump with their arms up; the other side drops their heads. */
  private moveWin(d: number, now: number) {
    const fielders = [this.bowler, this.keeper, ...this.field],
      batters = [this.striker, this.partner],
      spot = (i: number, n: number, r: number): [number, number] => [
        Math.cos((i / n) * Math.PI * 2) * r,
        10 + Math.sin((i / n) * Math.PI * 2) * r * 0.8,
      ];
    const k = ease(d / 2.5),
      sad = (f: Figure) => {
        f.still();
        f.body.rotation.x = 0.55;
        f.arms[0].rotation.set(-0.3, 0, -0.2);
        f.arms[1].rotation.set(-0.3, 0, 0.2);
      };
    const party = (f: Figure, i: number, x: number, z: number) => {
      const sx = f.root.position.x,
        sz = f.root.position.z;
      f.root.position.x = mix(sx, x, k);
      f.root.position.z = mix(sz, z, k);
      if (k < 0.98) {
        f.face(x, z);
        f.running(now * 15 + i, 1);
        return;
      }
      f.still();
      f.face(0, 40);
      f.handsUp();
      f.body.position.y = Math.abs(Math.sin(now * 6 + i * 0.9)) * 0.42;
      f.arms[0].rotation.z = -0.35 - Math.sin(now * 9 + i) * 0.25;
      f.arms[1].rotation.z = 0.35 + Math.sin(now * 9 + i) * 0.25;
    };
    if (this.win!.side === 'bowling') {
      fielders.forEach((f, i) => party(f, i, ...spot(i, fielders.length, 3.4)));
      batters.forEach((f, i) => {
        sad(f);
        f.root.position.x += i ? 2 : -2;
      });
    } else {
      batters.forEach((f, i) => party(f, i, i ? 0.8 : -0.8, 10));
      fielders.forEach(sad);
    }
    this.umpire.still();
    this.joy = 1;
  }
  /** Who is celebrating right now, if anyone: the camera puts them in the middle of the picture. */
  private hero(t: number, gap: number, now: number): P | null {
    const at = (f: Figure): P => [f.root.position.x, f.root.position.y, f.root.position.z];
    if (this.win && now > this.win.at + 0.6)
      return this.win.side === 'bowling'
        ? [0, 0, 10]
        : [
            (this.striker.root.position.x + this.partner.root.position.x) / 2,
            0,
            (this.striker.root.position.z + this.partner.root.position.z) / 2,
          ];
    if (!this.ball) return null;
    const end = Math.max(2.4, gap - 0.7),
      w = this.ball.wicket;
    if (this.party && t > 1.4 && t < end) return at(this.striker);
    if (
      w &&
      w.kind !== 'runout' &&
      t > (this.act?.catcher ? DELIVERY + this.flight() + 0.3 : 1.0) &&
      t < (gap ? gap - RUNUP : 9) - 0.1
    )
      return at(this.bowler);
    if (!this.party && this.ball.batRuns === 6 && t > DELIVERY + this.flight() + 0.25 && t < end)
      return at(this.striker);
    return null;
  }
  private moveCamera(t: number, gap: number, ball: P, dt: number) {
    const h = this.cam0 === 'top' ? null : this.hero(t, gap, this.clock());
    if (h) {
      // a close shot from in front, the player in the centre
      const to = new T.Vector3(h[0] + 2.2, 3.1, h[2] + 8.5),
        at = new T.Vector3(h[0], 1.5, h[2]),
        speed = 1 - Math.exp(-dt * 3.2);
      this.cam.position.lerp(to, speed);
      this.look.lerp(at, speed);
      this.cam.lookAt(this.look);
      this.close = true;
      return;
    }
    if (this.close) {
      this.close = false;
      this.camCut = true;
    } // after the close shot, cut straight back to the normal view
    if (this.cam0 !== 'tv') {
      const far = !!this.act && (this.act.rope || this.act.peak > 5) && t > DELIVERY;
      const spot: Record<Exclude<Cam, 'tv'>, [P, P]> = {
        bowler: [
          [0.6, 2.9, 33],
          [0, 1.1, far ? Math.min(ball[2], 0) : 0],
        ],
        side: [
          [-36, 5.5, 10],
          [0, 1, 10],
        ],
        stump: [
          [0.15, 0.75, -2.4],
          [0, 1.3, 19],
        ],
        top: [
          [0, 150, 34],
          [0, 0, 8],
        ],
      };
      const [p, l] = spot[this.cam0],
        to = new T.Vector3(...p),
        at = new T.Vector3(...l);
      if (this.cam0 === 'side' && far) at.set(ball[0] * 0.5, 1 + ball[1] * 0.3, mix(10, ball[2], 0.5));
      if (this.camCut) {
        this.camCut = false;
        this.cam.position.copy(to);
        this.look.copy(at);
      }
      const speed = 1 - Math.exp(-dt * 4);
      this.cam.position.lerp(to, speed);
      this.look.lerp(at, speed);
      this.cam.lookAt(this.look);
      return;
    }
    if (this.camCut) {
      this.camCut = false;
      this.cut = !this.cut;
    }
    const a = this.act,
      follow =
        !!a &&
        (a.hit || a.rope) &&
        !a.keeper &&
        (this.ball!.batRuns > 0 || a.catcher || a.runs > 0) &&
        t > DELIVERY + 0.06 &&
        t < Math.max(1.5, (gap || 9) - 0.85);
    const tall = this.cam.aspect < 1.45;
    const straight = follow && a!.end[2] > 34; // hit back past the bowler: film it from behind the batter
    const to = straight
      ? new T.Vector3(ball[0] * 0.2 + 3, 15, -26)
      : follow
        ? new T.Vector3(ball[0] * 0.3, a!.peak > 5 ? 24 : 19, 50 + Math.max(0, ball[2]) * 0.12)
        : new T.Vector3(1.5, tall ? 5.6 : 4.9, tall ? 43 : 40);
    const at = straight
      ? new T.Vector3(ball[0] * 0.8, ball[1] * 0.7, Math.max(24, ball[2]))
      : follow
        ? new T.Vector3(ball[0] * 0.72, ball[1] * 0.6, mix(4, ball[2], 0.6))
        : new T.Vector3(0, tall ? 4 : 3.4, 2);
    if (straight !== this.cut) {
      this.cut = straight;
      this.cam.position.copy(to);
      this.look.copy(at);
    } // a clean TV cut, not a slow turn
    const speed = 1 - Math.exp(-dt * (follow ? 4.2 : 5.5));
    this.cam.position.lerp(to, speed);
    this.look.lerp(at, speed);
    this.cam.lookAt(this.look);
  }
}
