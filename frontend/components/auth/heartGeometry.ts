import {
  CatmullRomCurve3,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Point = [number, number, number];

// Tapered ventricles with an offset apex and shallow interventricular groove.
function surface(angle: number, t: number): Point {
  const y = 0.83 - 2.48 * t;
  const radius = Math.pow(Math.sin(Math.PI * t), 0.47) * (1.29 - 0.83 * t);
  const groove =
    1 - 0.09 * Math.exp(-45 * (Math.sin(angle) - 0.17 + 0.17 * t) ** 2);
  return [
    -0.14 + 0.85 * t * t + radius * Math.sin(angle),
    y,
    0.82 * radius * Math.cos(angle) * groove,
  ];
}

export function buildHeart() {
  const parts: BufferGeometry[] = [];
  const body = new SphereGeometry(1, 48, 36);
  const vertices = body.attributes.position;
  for (let j = 0; j <= 36; j++)
    for (let i = 0; i <= 48; i++) {
      vertices.setXYZ(j * 49 + i, ...surface((i * Math.PI) / 24, j / 36));
    }
  body.computeVertexNormals();
  parts.push(body);
  function lobe(center: Point, scale: Point) {
    const g = new SphereGeometry(1, 26, 18);
    g.scale(...scale);
    g.translate(...center);
    parts.push(g);
  }
  function vessel(radius: number, ...path: Point[]) {
    parts.push(
      new TubeGeometry(
        new CatmullRomCurve3(path.map((v) => new Vector3(...v))),
        path.length * 4,
        radius,
        14,
        false,
      ),
    );
  }
  lobe([-0.64, 0.35, -0.06], [0.48, 0.57, 0.51]);
  lobe([0.44, 0.36, -0.18], [0.56, 0.49, 0.56]);
  // Aortic arch, its three branches, vena cava and pulmonary trunk.
  vessel(
    0.245,
    [-0.22, 0.33, 0.18],
    [-0.28, 0.88, 0.1],
    [-0.13, 1.21, 0],
    [0.22, 1.31, -0.1],
    [0.51, 1.12, -0.27],
    [0.49, 0.25, -0.51],
  );
  vessel(0.103, [-0.13, 1.19, 0], [-0.2, 1.47, 0.01], [-0.34, 1.67, 0.06]);
  vessel(0.09, [0.1, 1.3, -0.09], [0.09, 1.57, -0.04], [0.08, 1.82, 0]);
  vessel(0.085, [0.31, 1.26, -0.14], [0.39, 1.56, -0.13], [0.49, 1.72, -0.07]);
  vessel(0.18, [-0.7, 0.43, -0.04], [-0.77, 0.96, -0.09], [-0.86, 1.37, -0.06]);
  vessel(
    0.196,
    [-0.1, 0.36, 0.49],
    [0.11, 0.77, 0.45],
    [0.4, 0.93, 0.33],
    [0.94, 1, 0.18],
  );
  vessel(0.13, [0.52, 0.52, -0.14], [0.86, 0.68, -0.21], [1.14, 0.7, -0.22]);
  vessel(0.105, [0.52, 0.37, -0.18], [0.91, 0.46, -0.19], [1.12, 0.42, -0.22]);
  const mesh = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  const veins: BufferGeometry[] = [];
  function branch(a: number, b: number, start: number, end: number, r: number) {
    const path = Array.from({ length: 22 }, (_, i) => {
      const t = i / 21;
      const angle = a + (b - a) * t + 0.045 * Math.sin(8 * t);
      const v = new Vector3(...surface(angle, start + (end - start) * t));
      return v.add(
        new Vector3(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(0.013),
      );
    });
    veins.push(new TubeGeometry(new CatmullRomCurve3(path), 24, r, 6, false));
  }
  branch(0.22, -0.04, 0.17, 0.96, 0.018);
  branch(0.18, 1.75, 0.22, 0.38, 0.014);
  branch(0.18, -1.9, 0.24, 0.46, 0.014);
  for (let i = 0; i < 5; i++) {
    const t = 0.31 + i * 0.118;
    branch(0.15 - 0.17 * t, 0.85 + 0.12 * i, t, t + 0.16, 0.009);
    branch(0.15 - 0.17 * t, -0.88, t, t + 0.175, 0.008);
  }
  const vessels = mergeGeometries(veins);
  veins.forEach((g) => g.dispose());
  return { mesh, vessels };
}
