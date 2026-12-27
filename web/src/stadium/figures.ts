// The cartoon players. Each one is a few simple shapes joined at the hips and shoulders.
import * as T from 'three';

const mats = new Map<string, T.MeshLambertMaterial>();
export const paint = (c: string) => {
  let m = mats.get(c);
  if (!m) {
    m = new T.MeshLambertMaterial({ color: c });
    mats.set(c, m);
  }
  return m;
};
const box = (w: number, h: number, d: number, m: T.Material) => new T.Mesh(new T.BoxGeometry(w, h, d), m);
const SKIN = ['#8d5a3b', '#a9714b', '#c68e62', '#74472d'];

export class Figure {
  root = new T.Group();
  body = new T.Group();
  private legs: T.Group[] = [];
  arms: T.Group[] = [];
  bat: T.Mesh | null = null;
  private shirt = new T.MeshLambertMaterial();
  private trim = new T.MeshLambertMaterial();
  private back: T.Mesh;
  private num = '';
  constructor(
    o: { skin?: number; helmet?: boolean; bat?: boolean; pads?: boolean; umpire?: boolean; gloves?: boolean } = {},
  ) {
    const skin = paint(SKIN[(o.skin ?? 0) % SKIN.length]),
      trousers = o.umpire ? paint('#20262b') : this.trim;
    for (const s of [-1, 1]) {
      const leg = new T.Group();
      leg.position.set(s * 0.14, 0.86, 0);
      const l = box(0.2, 0.8, 0.24, trousers);
      l.position.y = -0.4;
      leg.add(l);
      const shoe = box(0.21, 0.12, 0.38, paint('#f3f1e8'));
      shoe.position.set(0, -0.8, 0.06);
      leg.add(shoe);
      if (o.pads) {
        const p = box(0.25, 0.62, 0.14, paint('#f7f5ec'));
        p.position.set(0, -0.42, 0.15);
        leg.add(p);
      }
      this.legs.push(leg);
      this.body.add(leg);
    }
    const chest = new T.Mesh(new T.CylinderGeometry(0.31, 0.25, 0.66, 10), this.shirt);
    chest.scale.z = 0.66;
    chest.position.y = 1.18;
    this.body.add(chest);
    const belt = new T.Mesh(new T.CylinderGeometry(0.255, 0.255, 0.07, 10), trousers);
    belt.scale.z = 0.67;
    belt.position.y = 0.88;
    this.body.add(belt);
    this.back = new T.Mesh(new T.PlaneGeometry(0.36, 0.36), new T.MeshBasicMaterial({ transparent: true }));
    this.back.position.set(0, 1.22, -0.215);
    this.back.rotation.y = Math.PI;
    this.back.visible = false;
    this.body.add(this.back);
    for (const s of [-1, 1]) {
      const arm = new T.Group();
      arm.position.set(s * 0.36, 1.42, 0);
      const sleeve = box(0.17, 0.28, 0.19, this.shirt);
      sleeve.position.y = -0.12;
      arm.add(sleeve);
      const fore = box(0.12, 0.36, 0.13, skin);
      fore.position.y = -0.42;
      arm.add(fore);
      const hand = box(
        o.gloves ? 0.24 : 0.14,
        0.17,
        o.gloves ? 0.2 : 0.14,
        o.gloves || o.bat ? paint('#f7f5ec') : skin,
      );
      hand.position.y = -0.66;
      arm.add(hand);
      this.arms.push(arm);
      this.body.add(arm);
    }
    const head = new T.Mesh(new T.SphereGeometry(0.2, 14, 10), skin);
    head.position.y = 1.72;
    this.body.add(head);
    const hat = new T.Mesh(
      new T.SphereGeometry(0.225, 14, 8, 0, Math.PI * 2, 0, Math.PI * (o.helmet ? 0.6 : 0.46)),
      o.umpire ? paint('#f3f1e8') : this.trim,
    );
    hat.position.y = 1.74;
    this.body.add(hat);
    const brim = new T.Mesh(
      o.umpire ? new T.CylinderGeometry(0.36, 0.36, 0.03, 16) : new T.BoxGeometry(0.28, 0.03, 0.2),
      hat.material,
    );
    brim.position.set(0, 1.76, o.umpire ? 0 : 0.26);
    this.body.add(brim);
    if (o.helmet) {
      const grill = box(0.26, 0.12, 0.03, paint('#cfd6d2'));
      grill.position.set(0, 1.64, 0.22);
      this.body.add(grill);
    }
    if (o.bat) {
      this.bat = box(0.14, 0.86, 0.06, paint('#e2bd7c'));
      this.bat.position.set(-0.12, -1.02, 0.06);
      this.arms[1].add(this.bat);
    }
    if (o.umpire) this.shirt.color.set('#c7433f');
    const shade = new T.Mesh(
      new T.CircleGeometry(0.42, 18),
      new T.MeshBasicMaterial({ color: '#04140c', transparent: true, opacity: 0.32, depthWrite: false }),
    );
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = 0.03;
    this.root.add(this.body, shade);
    this.root.scale.setScalar(1.28);
  }
  colors([a, b]: string[]) {
    this.shirt.color.set(a);
    this.trim.color.set(b).lerp(new T.Color(a), luminance(b) > 0.7 ? 0.25 : 0);
  }
  number(n: string, color: string) {
    if (this.num === n + color) return;
    this.num = n + color;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    g.fillStyle = color;
    g.font = '800 54px "Big Shoulders Display", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(n, 32, 35);
    const m = this.back.material as T.MeshBasicMaterial;
    m.map?.dispose();
    m.map = new T.CanvasTexture(c);
    m.map.colorSpace = T.SRGBColorSpace;
    m.needsUpdate = true;
    this.back.visible = true;
  }
  /** Legs and arms swing. phase goes up with distance, so faster running means faster legs. */
  running(phase: number, much = 1) {
    this.legs[0].rotation.x = Math.sin(phase) * 0.85 * much;
    this.legs[1].rotation.x = -Math.sin(phase) * 0.85 * much;
    if (!this.bat) {
      this.arms[0].rotation.set(-Math.sin(phase) * 0.8 * much, 0, -0.12);
      this.arms[1].rotation.set(Math.sin(phase) * 0.8 * much, 0, 0.12);
    } else {
      this.arms[0].rotation.set(-Math.sin(phase) * 0.6 * much, 0, -0.1);
      this.arms[1].rotation.set(-0.9, 0, 0.2);
    }
    this.body.position.y = Math.abs(Math.cos(phase)) * 0.06 * much;
    this.body.rotation.x = 0.14 * much;
  }
  still() {
    this.legs.forEach((l) => l.rotation.set(0, 0, 0));
    this.arms[0].rotation.set(0, 0, -0.14);
    this.arms[1].rotation.set(0, 0, 0.14);
    this.body.position.y = 0;
    this.body.rotation.set(0, 0, 0);
  }
  ready() {
    this.still();
    this.body.rotation.x = 0.35;
    this.legs[0].rotation.set(-0.45, 0, -0.18);
    this.legs[1].rotation.set(-0.45, 0, 0.18);
    this.body.position.y = -0.06;
    this.arms.forEach((a) => {
      a.rotation.x = -0.8;
    });
  }
  handsUp() {
    this.arms[0].rotation.set(-2.7, 0, -0.35);
    this.arms[1].rotation.set(-2.7, 0, 0.35);
  }
  face(x: number, z: number) {
    this.root.rotation.y = Math.atan2(x - this.root.position.x, z - this.root.position.z);
  }
}
export function luminance(hex: string) {
  const c = new T.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}
