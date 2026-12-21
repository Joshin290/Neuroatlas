import * as THREE from 'three';
import type { RegionGeometryResult } from './brainGeometry';

// Exact MNI152 mm -> Three.js Scene transform matching Brainder & MNI152 volumes
const SCALE = 0.0245;
const MNI_Z_OFFSET = -8;
const MNI_Y_OFFSET = 16;

function mniVec(mx: number, my: number, mz: number): THREE.Vector3 {
  return new THREE.Vector3(
    -mx * SCALE,
    (mz + MNI_Z_OFFSET) * SCALE,
    (my + MNI_Y_OFFSET) * SCALE
  );
}

export const OPTIC_PARCELS = [
  'optic_eyeball',
  'optic_nerve',
  'optic_chiasm',
  'optic_tract',
  'optic_lgn',
  'optic_colliculus',
  'optic_radiation',
] as const;

interface ColoredPart {
  geo: THREE.BufferGeometry;
  colorFn?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => [number, number, number];
  sulcusBase?: number;
  parcelId?: number;
}

function mergeOrganParts(
  parts: ColoredPart[],
  bakeCustomColors = false,
  bakeParcelIds = false
): RegionGeometryResult {
  let totalVerts = 0;
  let totalIndices = 0;

  for (const p of parts) {
    totalVerts += p.geo.getAttribute('position').count;
    totalIndices += p.geo.index ? p.geo.index.count : p.geo.getAttribute('position').count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const sulcusAttr = new Float32Array(totalVerts);
  const interiorAttr = new Float32Array(totalVerts);
  const customColors = bakeCustomColors ? new Float32Array(totalVerts * 3) : undefined;
  const parcelIdAttr = bakeParcelIds ? new Uint8Array(totalVerts) : undefined;
  const indices = new Uint32Array(totalIndices);

  let vOff = 0;
  let iOff = 0;

  for (const p of parts) {
    p.geo.computeVertexNormals();
    const pos = p.geo.getAttribute('position');
    const norm = p.geo.getAttribute('normal');
    const base = p.sulcusBase ?? 0.8;
    const pid = p.parcelId ?? 0;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);
      positions[(vOff + i) * 3] = x;
      positions[(vOff + i) * 3 + 1] = y;
      positions[(vOff + i) * 3 + 2] = z;
      normals[(vOff + i) * 3] = nx;
      normals[(vOff + i) * 3 + 1] = ny;
      normals[(vOff + i) * 3 + 2] = nz;
      sulcusAttr[vOff + i] = base;
      interiorAttr[vOff + i] = 0;
      if (parcelIdAttr) parcelIdAttr[vOff + i] = pid;

      if (customColors && p.colorFn) {
        const [r, g, b] = p.colorFn(x, y, z, nx, ny, nz);
        customColors[(vOff + i) * 3] = r;
        customColors[(vOff + i) * 3 + 1] = g;
        customColors[(vOff + i) * 3 + 2] = b;
      }
    }

    if (p.geo.index) {
      const idx = p.geo.index;
      for (let i = 0; i < idx.count; i++) indices[iOff + i] = idx.getX(i) + vOff;
      iOff += idx.count;
    } else {
      for (let i = 0; i < pos.count; i++) indices[iOff + i] = i + vOff;
      iOff += pos.count;
    }
    vOff += pos.count;
    p.geo.dispose();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return { geometry, sulcusAttr, interiorAttr, customColors, parcelIdAttr };
}

/**
 * 1) Globos Oculares + Vía Visual Completa:
 *    - Globos oculares alineados con precisión submilimétrica a las órbitas y párpados abiertos de Z-Anatomy
 *      (Left: [0.811, -0.936, 1.872], Right: [-0.851, -0.936, 1.872], r=0.352)
 *    - Retinas nasal y temporal codificadas por hemicampo visual en el polo posterior
 *    - Nervios Ópticos (PC II) con haces nasales y temporales diferenciados
 *    - Quiasma Óptico en X mostrando la decusación real de fibras nasales (azul = campo derecho -> hemisferio izq.;
 *      coral = campo izquierdo -> hemisferio der.)
 *    - Cintillas Ópticas -> Núcleo Geniculado Lateral (NGL) + Núcleo Supraquiasmático + Pretectal + Colículos Superiores
 *    - Radiaciones Ópticas (Asa de Meyer y Asa de Baum) en abanico hacia la Corteza Visual Primaria (V1)
 */
export function buildEyesAndOpticPathway(): RegionGeometryResult {
  const parts: ColoredPart[] = [];

  // Exact Z-Anatomy aligned eyeball centers (symmetric around TX = -0.02)
  const TX = -0.02;
  const eyeOffsetX = 0.831;
  const eyeY = -0.9355;
  const eyeZ = 1.8721;
  const eyeRadius = 0.352;

  // Color palette matching classic neuroanatomy visual-hemifield diagrams:
  // BLUE  = Right visual field (Left temporal retina + Right nasal retina -> Left Optic Tract -> Left LGN -> Left V1)
  // CORAL = Left visual field  (Right temporal retina + Left nasal retina -> Right Optic Tract -> Right LGN -> Right V1)
  const COL_BLUE: [number, number, number] = [0.22, 0.68, 0.98];
  const COL_BLUE_RAD: [number, number, number] = [0.26, 0.54, 0.94];
  const COL_CORAL: [number, number, number] = [0.95, 0.36, 0.28];
  const COL_CORAL_RAD: [number, number, number] = [0.90, 0.34, 0.32];
  const COL_MYELIN: [number, number, number] = [0.93, 0.87, 0.70];
  const COL_LGN: [number, number, number] = [0.18, 0.48, 0.88];
  const COL_COLLICULUS: [number, number, number] = [0.42, 0.78, 0.96];
  const COL_SCN: [number, number, number] = [0.16, 0.78, 0.82];
  const COL_PRETECTAL: [number, number, number] = [0.96, 0.62, 0.16];

  const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  const addTube = (
    pts: THREE.Vector3[],
    radius: number,
    segs: number,
    radialSegs: number,
    color: [number, number, number],
    parcelId: number,
    sulcusBase = 0.86
  ) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    parts.push({
      geo: new THREE.TubeGeometry(curve, segs, radius, radialSegs, false),
      sulcusBase,
      parcelId,
      colorFn: () => color,
    });
  };

  // --- A) EYEBALLS (Realistic anterior iris/pupil + hemifield-coded posterior retina cup) ---
  // side = +1 => Left eye (+X = +0.811); side = -1 => Right eye (-X = -0.851)
  for (const side of [1, -1] as const) {
    const cx = TX + side * eyeOffsetX;
    const center = v3(cx, eyeY, eyeZ);

    const sphere = new THREE.SphereGeometry(eyeRadius, 56, 48);
    sphere.rotateX(Math.PI / 2);

    const pos = sphere.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i), ly = pos.getY(i), lz = pos.getZ(i);
      const fwd = lz / eyeRadius;
      if (fwd > 0.78) {
        const dome = Math.pow((fwd - 0.78) / 0.22, 1.4) * 0.048;
        pos.setXYZ(i, lx, ly, lz + dome);
      }
    }
    sphere.translate(center.x, center.y, center.z);

    parts.push({
      geo: sphere,
      sulcusBase: 0.92,
      parcelId: 0, // optic_eyeball
      colorFn: (x, y, z) => {
        const dx = x - center.x;
        const dy = y - center.y;
        const dz = z - center.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        const fwd = dz / len; // +1 anterior pupil, -1 posterior optic disc
        const angle = Math.atan2(dy, dx);

        if (fwd > 0.968) return [0.03, 0.04, 0.06]; // Deep black pupil
        if (fwd > 0.872) {
          const t = (fwd - 0.872) / (0.968 - 0.872);
          const fibers = 0.5 + 0.5 * Math.sin(angle * 28 + t * 6);
          if (t < 0.14) return [0.09, 0.16, 0.26]; // Dark limbal ring
          return [
            0.12 + 0.14 * t + 0.06 * fibers,
            0.38 + 0.16 * fibers + 0.08 * t,
            0.60 + 0.20 * fibers - 0.10 * t,
          ];
        }
        if (fwd > 0.852) return [0.76, 0.78, 0.82]; // Sclera-limbus border

        // Posterior retinal cup hemifield tint (hidden from front face, crystal-clear from superior/inferior/X-Ray!)
        if (fwd < -0.22) {
          const blend = Math.min(1, (-0.22 - fwd) / 0.28) * 0.76;
          // Left eye (+1): temporal (+dx) = BLUE, nasal (-dx) = CORAL
          // Right eye (-1): temporal (-dx) = CORAL, nasal (+dx) = BLUE
          const isBlueHemiretina = dx > 0;
          const rCol = isBlueHemiretina ? COL_BLUE : COL_CORAL;
          return [
            0.94 * (1 - blend) + rCol[0] * blend,
            0.91 * (1 - blend) + rCol[1] * blend,
            0.88 * (1 - blend) + rCol[2] * blend,
          ];
        }

        // Clean realistic off-white sclera
        const warmth = Math.max(0, -fwd) * 0.1;
        return [0.95 - warmth * 0.12, 0.93 - warmth * 0.35, 0.91 - warmth * 0.45];
      },
    });
  }

  // --- B) OPTIC NERVES (PC II) + X-SHAPED OPTIC CHIASM DECUSSATION + OPTIC TRACTS ---
  // Anatomical coordinates bridging Z-Anatomy eyeballs -> Brainder chiasm -> LGN:
  // Chiasm center: (TX, -0.57, +0.49) right above sella/pituitary & anterior to hypothalamus
  // LGN centers:   Left (TX + 0.54, -0.34, -0.21), Right (TX - 0.54, -0.34, -0.21)
  const chiasmY = -0.57;
  const chiasmZ = 0.49;

  // 1) LEFT TEMPORAL UNCROSSED FIBERS (BLUE: Left eye outer -> Left optic nerve -> Left outer chiasm -> Left optic tract -> Left LGN)
  addTube(
    [
      v3(TX + 0.85, -0.92, 1.54),
      v3(TX + 0.62, -0.82, 1.18),
      v3(TX + 0.34, -0.68, 0.82),
      v3(TX + 0.15, chiasmY, chiasmZ + 0.08),
    ],
    0.036, 20, 10, COL_BLUE, 1 // optic_nerve
  );
  addTube(
    [
      v3(TX + 0.15, chiasmY, chiasmZ + 0.08),
      v3(TX + 0.13, chiasmY, chiasmZ),
      v3(TX + 0.16, chiasmY, chiasmZ - 0.09),
    ],
    0.038, 12, 10, COL_BLUE, 2 // optic_chiasm
  );
  addTube(
    [
      v3(TX + 0.16, chiasmY, chiasmZ - 0.09),
      v3(TX + 0.30, -0.52, 0.24),
      v3(TX + 0.47, -0.43, 0.01),
      v3(TX + 0.54, -0.34, -0.21),
    ],
    0.038, 22, 10, COL_BLUE, 3 // optic_tract
  );

  // 2) RIGHT NASAL CROSSING FIBERS (BLUE: Right eye inner -> Right optic nerve -> CROSSES X AT CHIASM -> Left optic tract -> Left LGN)
  addTube(
    [
      v3(TX - 0.77, -0.92, 1.54),
      v3(TX - 0.54, -0.82, 1.18),
      v3(TX - 0.27, -0.68, 0.82),
      v3(TX - 0.09, chiasmY + 0.016, chiasmZ + 0.08),
    ],
    0.036, 20, 10, COL_BLUE, 1 // optic_nerve
  );
  addTube(
    [
      v3(TX - 0.09, chiasmY + 0.016, chiasmZ + 0.08),
      v3(TX, chiasmY + 0.022, chiasmZ),
      v3(TX + 0.10, chiasmY + 0.014, chiasmZ - 0.09),
    ],
    0.040, 16, 10, COL_BLUE, 2 // optic_chiasm (X-crossing!)
  );
  addTube(
    [
      v3(TX + 0.10, chiasmY + 0.014, chiasmZ - 0.09),
      v3(TX + 0.25, -0.51, 0.22),
      v3(TX + 0.43, -0.42, -0.01),
      v3(TX + 0.52, -0.34, -0.21),
    ],
    0.038, 22, 10, COL_BLUE, 3 // optic_tract
  );

  // 3) RIGHT TEMPORAL UNCROSSED FIBERS (CORAL: Right eye outer -> Right optic nerve -> Right outer chiasm -> Right optic tract -> Right LGN)
  addTube(
    [
      v3(TX - 0.85, -0.92, 1.54),
      v3(TX - 0.62, -0.82, 1.18),
      v3(TX - 0.34, -0.68, 0.82),
      v3(TX - 0.15, chiasmY, chiasmZ + 0.08),
    ],
    0.036, 20, 10, COL_CORAL, 1 // optic_nerve
  );
  addTube(
    [
      v3(TX - 0.15, chiasmY, chiasmZ + 0.08),
      v3(TX - 0.13, chiasmY, chiasmZ),
      v3(TX - 0.16, chiasmY, chiasmZ - 0.09),
    ],
    0.038, 12, 10, COL_CORAL, 2 // optic_chiasm
  );
  addTube(
    [
      v3(TX - 0.16, chiasmY, chiasmZ - 0.09),
      v3(TX - 0.30, -0.52, 0.24),
      v3(TX - 0.47, -0.43, 0.01),
      v3(TX - 0.54, -0.34, -0.21),
    ],
    0.038, 22, 10, COL_CORAL, 3 // optic_tract
  );

  // 4) LEFT NASAL CROSSING FIBERS (CORAL: Left eye inner -> Left optic nerve -> CROSSES X AT CHIASM -> Right optic tract -> Right LGN)
  addTube(
    [
      v3(TX + 0.77, -0.92, 1.54),
      v3(TX + 0.54, -0.82, 1.18),
      v3(TX + 0.27, -0.68, 0.82),
      v3(TX + 0.09, chiasmY - 0.016, chiasmZ + 0.08),
    ],
    0.036, 20, 10, COL_CORAL, 1 // optic_nerve
  );
  addTube(
    [
      v3(TX + 0.09, chiasmY - 0.016, chiasmZ + 0.08),
      v3(TX, chiasmY - 0.022, chiasmZ),
      v3(TX - 0.10, chiasmY - 0.014, chiasmZ - 0.09),
    ],
    0.040, 16, 10, COL_CORAL, 2 // optic_chiasm (X-crossing!)
  );
  addTube(
    [
      v3(TX - 0.10, chiasmY - 0.014, chiasmZ - 0.09),
      v3(TX - 0.25, -0.51, 0.22),
      v3(TX - 0.43, -0.42, -0.01),
      v3(TX - 0.52, -0.34, -0.21),
    ],
    0.038, 22, 10, COL_CORAL, 3 // optic_tract
  );

  // Creamy myelin optic-disc exit collars & delicate chiasm bridge cradle (frames the X without hiding crossing!)
  for (const side of [1, -1] as const) {
    const collar = new THREE.CylinderGeometry(0.068, 0.088, 0.14, 16);
    collar.rotateX(Math.PI / 2);
    collar.rotateY(side * -0.32);
    collar.translate(TX + side * 0.81, -0.92, 1.52);
    parts.push({ geo: collar, sulcusBase: 0.84, parcelId: 1, colorFn: () => COL_MYELIN });
  }
  const chiasmPad = new THREE.SphereGeometry(0.095, 18, 14);
  chiasmPad.scale(1.55, 0.34, 0.92);
  chiasmPad.translate(TX, chiasmY - 0.048, chiasmZ);
  parts.push({ geo: chiasmPad, sulcusBase: 0.82, parcelId: 2, colorFn: () => COL_MYELIN });

  // --- C) SUBCORTICAL RELAY NUCLEI (SCN, LGN, Pretectal Olivar, Superior Colliculi) ---
  for (const side of [1, -1] as const) {
    const tractCol = side === 1 ? COL_BLUE : COL_CORAL;

    // 1. Núcleo Supraquiasmático (SCN - circadian clock directly superior to optic chiasm)
    const scn = new THREE.SphereGeometry(0.042, 14, 12);
    scn.scale(0.85, 1.0, 1.15);
    scn.translate(TX + side * 0.055, chiasmY + 0.085, chiasmZ - 0.05);
    parts.push({ geo: scn, sulcusBase: 0.92, parcelId: 5, colorFn: () => COL_SCN });

    // Retinohypothalamic twig chiasm -> SCN
    addTube(
      [
        v3(TX + side * 0.04, chiasmY + 0.02, chiasmZ - 0.01),
        v3(TX + side * 0.055, chiasmY + 0.08, chiasmZ - 0.05),
      ],
      0.012, 8, 6, COL_SCN, 5
    );

    // 2. Núcleo Geniculado Lateral (NGL / LGN on posteroventral thalamus)
    const lgn = new THREE.SphereGeometry(0.11, 20, 16);
    lgn.scale(0.82, 0.92, 1.28);
    lgn.translate(TX + side * 0.54, -0.34, -0.21);
    parts.push({
      geo: lgn,
      sulcusBase: 0.92,
      parcelId: 4, // optic_lgn
      colorFn: () => (side === 1 ? COL_LGN : [0.82, 0.26, 0.30]),
    });

    // 3. Núcleo Pretectal Olivar (pupillary light reflex nucleus) + slender branch from optic tract
    const pretect = new THREE.SphereGeometry(0.046, 14, 12);
    pretect.translate(TX + side * 0.14, -0.33, -0.30);
    parts.push({ geo: pretect, sulcusBase: 0.9, parcelId: 5, colorFn: () => COL_PRETECTAL });

    addTube(
      [
        v3(TX + side * 0.46, -0.38, -0.14),
        v3(TX + side * 0.30, -0.35, -0.24),
        v3(TX + side * 0.14, -0.33, -0.30),
      ],
      0.014, 12, 6, COL_PRETECTAL, 5
    );

    // 4. Colículo Superior (Superior Colliculus - saccadic visual orientation reflex) + brachium
    const collic = new THREE.SphereGeometry(0.086, 18, 14);
    collic.scale(1.12, 0.84, 0.96);
    collic.translate(TX + side * 0.15, -0.32, -0.44);
    parts.push({ geo: collic, sulcusBase: 0.92, parcelId: 5, colorFn: () => COL_COLLICULUS });

    addTube(
      [
        v3(TX + side * 0.50, -0.35, -0.22),
        v3(TX + side * 0.34, -0.33, -0.36),
        v3(TX + side * 0.16, -0.32, -0.44),
      ],
      0.018, 12, 8, tractCol, 5
    );

    // --- D) RADIACIONES ÓPTICAS (OPTIC RADIATIONS: MEYER'S LOOP & BAUM'S LOOP -> V1) ---
    // 7 distinct gracefully curving fiber streams fanning from each LGN to Primary Visual Cortex (V1 / pericalcarine)
    const radCol = side === 1 ? COL_BLUE_RAD : COL_CORAL_RAD;
    const strandSpecs = [
      // Anterior-inferior Meyer's Loop (sweeps forward & laterally around temporal horn, then posteriorly to lower V1)
      { antZ: 0.14, latX: 1.16, midY: -0.78, postX: 0.92, postY: -0.66, v1Y: -0.48, v1Z: -1.72 },
      { antZ: 0.04, latX: 1.14, midY: -0.68, postX: 0.88, postY: -0.58, v1Y: -0.41, v1Z: -1.75 },
      { antZ: -0.06, latX: 1.09, midY: -0.56, postX: 0.84, postY: -0.49, v1Y: -0.34, v1Z: -1.77 },
      // Central macular fibers (broad lateral sweep directly toward calcarine pole)
      { antZ: -0.16, latX: 1.03, midY: -0.44, postX: 0.78, postY: -0.39, v1Y: -0.27, v1Z: -1.79 },
      { antZ: -0.24, latX: 0.97, midY: -0.32, postX: 0.72, postY: -0.29, v1Y: -0.20, v1Z: -1.78 },
      // Superior Baum's Loop (parietal-occipital white matter sweep to upper bank of calcarine sulcus)
      { antZ: -0.30, latX: 0.90, midY: -0.20, postX: 0.65, postY: -0.20, v1Y: -0.13, v1Z: -1.75 },
      { antZ: -0.34, latX: 0.82, midY: -0.10, postX: 0.58, postY: -0.12, v1Y: -0.06, v1Z: -1.71 },
    ];

    for (const st of strandSpecs) {
      addTube(
        [
          v3(TX + side * 0.55, -0.34, -0.21),
          v3(TX + side * (st.latX * 0.82), st.midY * 0.85, st.antZ),
          v3(TX + side * st.latX, st.midY, st.antZ - 0.34),
          v3(TX + side * st.postX, st.postY, -1.04),
          v3(TX + side * 0.52, (st.postY + st.v1Y) * 0.5, -1.46),
          v3(TX + side * 0.24, st.v1Y, st.v1Z),
        ],
        0.017,
        30,
        7,
        radCol,
        6, // optic_radiation
        0.84
      );
    }
  }

  return mergeOrganParts(parts, true, true);
}

/**
 * 7) Plexo Coroideo (Ventrículos Laterales, Tercer Ventrículo y Cuarto Ventrículo)
 * Red capilar ependimaria que secreta el líquido cefalorraquídeo (LCR).
 */
export function buildChoroidPlexus(): RegionGeometryResult {
  const parts: ColoredPart[] = [];

  // Paired lateral ventricle choroid plexuses arching through body -> glomus (atrium) -> temporal horn
  for (const side of [-1, 1] as const) {
    const latCurve = new THREE.CatmullRomCurve3([
      mniVec(side * 4, 2, 7),      // Interventricular foramen of Monro
      mniVec(side * 10, -10, 14),  // Body of lateral ventricle
      mniVec(side * 18, -28, 12),  // Atrium / Glomus choroideum
      mniVec(side * 25, -32, -2),  // Descending toward temporal horn
      mniVec(side * 26, -20, -12), // Temporal horn choroid fissure
    ]);
    parts.push({
      geo: new THREE.TubeGeometry(latCurve, 32, 0.042, 10, false),
      sulcusBase: 0.84,
    });

    // Glomus choroideum vascular tuft bulge in the ventricular atrium
    const glomus = new THREE.SphereGeometry(0.072, 14, 12);
    glomus.scale(0.85, 0.9, 1.35);
    const gPos = mniVec(side * 18, -28, 11);
    glomus.translate(gPos.x, gPos.y, gPos.z);
    parts.push({ geo: glomus, sulcusBase: 0.92 });
  }

  // Roof of Third Ventricle (Tela choroidea & Plexo coroideo del 3er ventrículo)
  const thirdCurve = new THREE.CatmullRomCurve3([
    mniVec(0, 2, 5.5),
    mniVec(0, -10, 5.5),
    mniVec(0, -22, 3.5),
  ]);
  parts.push({
    geo: new THREE.TubeGeometry(thirdCurve, 18, 0.036, 10, false),
    sulcusBase: 0.88,
  });

  // Roof of Fourth Ventricle (Plexo coroideo del 4o ventrículo, frente al cerebelo)
  const fourthCurve = new THREE.CatmullRomCurve3([
    mniVec(0, -34, -27),
    mniVec(0, -38, -33),
    mniVec(0, -39, -40),
  ]);
  parts.push({
    geo: new THREE.TubeGeometry(fourthCurve, 16, 0.036, 10, false),
    sulcusBase: 0.88,
  });
  for (const side of [-1, 1] as const) {
    const luschka = new THREE.CatmullRomCurve3([
      mniVec(0, -38, -34),
      mniVec(side * 8, -36, -36),
      mniVec(side * 14, -34, -38),
    ]);
    parts.push({
      geo: new THREE.TubeGeometry(luschka, 10, 0.024, 8, false),
      sulcusBase: 0.82,
    });
  }

  return mergeOrganParts(parts, false, false);
}

/**
 * 2) Glándula Hipófisis (Pituitaria: Adenohipófisis + Neurohipófisis) y Tallo Infundibular
 */
export function buildPituitaryGland(): RegionGeometryResult {
  const parts: ColoredPart[] = [];

  // Infundibular stalk descending from hypothalamus behind optic chiasm
  const stalkCurve = new THREE.CatmullRomCurve3([
    mniVec(0, -1.5, -13),
    mniVec(0, 0.5, -18),
    mniVec(0, 2.2, -23.5),
  ]);
  parts.push({
    geo: new THREE.TubeGeometry(stalkCurve, 18, 0.036, 12, false),
    sulcusBase: 0.78,
  });

  // Anterior lobe (Adenohypophysis)
  const anterior = new THREE.SphereGeometry(0.135, 24, 18);
  anterior.scale(1.22, 0.82, 0.88);
  const pAnt = mniVec(0, 3.8, -25.2);
  anterior.translate(pAnt.x, pAnt.y, pAnt.z);
  parts.push({ geo: anterior, sulcusBase: 0.9 });

  // Posterior lobe (Neurohypophysis)
  const posterior = new THREE.SphereGeometry(0.095, 20, 16);
  posterior.scale(1.0, 0.85, 0.85);
  const pPost = mniVec(0, 0.8, -25.0);
  posterior.translate(pPost.x, pPost.y, pPost.z);
  parts.push({ geo: posterior, sulcusBase: 0.72 });

  return mergeOrganParts(parts, false);
}

/**
 * 3) Glándula Pineal (Epífisis) + Pedúnculos Habenulares
 */
export function buildPinealGland(): RegionGeometryResult {
  const parts: ColoredPart[] = [];

  // Pine-cone midline gland tucked beneath corpus callosum splenium
  const gland = new THREE.SphereGeometry(0.115, 24, 18);
  gland.scale(0.82, 0.76, 1.32);
  const pCenter = mniVec(0, -27.5, 1.5);
  gland.translate(pCenter.x, pCenter.y, pCenter.z);
  parts.push({ geo: gland, sulcusBase: 0.88 });

  // Paired slender habenular stalks anchoring to posterior thalamus
  for (const side of [-1, 1] as const) {
    const stalk = new THREE.CatmullRomCurve3([
      mniVec(side * 1.2, -25.5, 1.8),
      mniVec(side * 4.5, -20.5, 3.2),
    ]);
    parts.push({
      geo: new THREE.TubeGeometry(stalk, 12, 0.025, 10, false),
      sulcusBase: 0.74,
    });
  }

  return mergeOrganParts(parts, false);
}

/**
 * 4) Sistema Olfatorio: Bulbos y Tractos Olfatorios (Par Craneal I)
 */
export function buildOlfactorySystem(): RegionGeometryResult {
  const parts: ColoredPart[] = [];

  for (const side of [-1, 1] as const) {
    // Elongated olfactory bulb resting directly beneath orbital frontal cortex
    const bulb = new THREE.SphereGeometry(0.082, 20, 16);
    bulb.scale(0.75, 0.55, 1.9);
    const bPos = mniVec(side * 7.5, 46, -20.5);
    bulb.translate(bPos.x, bPos.y, bPos.z);
    parts.push({ geo: bulb, sulcusBase: 0.88 });

    // Olfactory tract trailing posteriorly toward olfactory trigone
    const tract = new THREE.CatmullRomCurve3([
      mniVec(side * 7.5, 42, -20.5),
      mniVec(side * 8.5, 28, -19.5),
      mniVec(side * 10.5, 14, -17.5),
    ]);
    parts.push({
      geo: new THREE.TubeGeometry(tract, 24, 0.028, 10, false),
      sulcusBase: 0.78,
    });

    // Lateral olfactory stria heading toward amygdala / piriform cortex
    const latStria = new THREE.CatmullRomCurve3([
      mniVec(side * 10.5, 14, -17.5),
      mniVec(side * 17.5, 5, -18),
      mniVec(side * 22, -4, -19),
    ]);
    parts.push({
      geo: new THREE.TubeGeometry(latStria, 14, 0.022, 8, false),
      sulcusBase: 0.72,
    });
  }

  return mergeOrganParts(parts, false);
}

/**
 * 5) Fórnix y Cuerpos Mamilares (Arco principal del Circuito de Papez)
 */
export function buildFornixAndMammillary(): RegionGeometryResult {
  const parts: ColoredPart[] = [];

  for (const side of [-1, 1] as const) {
    // Graceful C-shaped arch from posterior hippocampus -> crus -> body beneath corpus callosum -> column -> mammillary body
    const curve = new THREE.CatmullRomCurve3([
      mniVec(side * 24, -33, -7),   // Hippocampal tail fimbria
      mniVec(side * 17, -30, 5),    // Crus of fornix
      mniVec(side * 5.5, -18, 11),  // Body of fornix (posterior)
      mniVec(side * 3.2, -4, 9.5),  // Body of fornix (anterior)
      mniVec(side * 3.0, 2, 1.5),   // Column descending behind anterior commissure
      mniVec(side * 3.6, -7.5, -14.5), // Mammillary body insertion
    ]);
    parts.push({
      geo: new THREE.TubeGeometry(curve, 44, 0.046, 12, false),
      sulcusBase: 0.84,
    });

    // Spherical Mammillary Body (Cuerpo Mamilar)
    const mamm = new THREE.SphereGeometry(0.088, 18, 14);
    const mPos = mniVec(side * 3.8, -8.5, -15.5);
    mamm.translate(mPos.x, mPos.y, mPos.z);
    parts.push({ geo: mamm, sulcusBase: 0.9 });
  }

  // Hippocampal commissure / Psalterium cross-bar
  const comm = new THREE.CylinderGeometry(0.032, 0.032, 0.24, 12);
  comm.rotateZ(Math.PI / 2);
  const cmPos = mniVec(0, -21, 9.5);
  comm.translate(cmPos.x, cmPos.y, cmPos.z);
  parts.push({ geo: comm, sulcusBase: 0.78 });

  return mergeOrganParts(parts, false);
}

/**
 * 6) Polígono de Willis y Arterias Cerebrales Principales (Irrigación Arterial del Encéfalo)
 */
export function buildCircleOfWillis(): RegionGeometryResult {
  const parts: ColoredPart[] = [];
  const addVessel = (pts: [number, number, number][], radius: number, segs = 24) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => mniVec(x, y, z)));
    parts.push({
      geo: new THREE.TubeGeometry(curve, segs, radius, 10, false),
      sulcusBase: 0.86,
    });
  };

  // Basilar artery ascending along anterior surface of Pons
  addVessel(
    [
      [0, -28, -42],
      [0, -22, -31],
      [0, -16, -21],
      [0, -14, -16.5],
    ],
    0.048,
    20
  );

  // Anterior Communicating Artery (ACom)
  addVessel(
    [
      [-4.5, 16, -13],
      [0, 17, -13],
      [4.5, 16, -13],
    ],
    0.026,
    10
  );

  for (const side of [-1, 1] as const) {
    // Vertebral arteries converging into basilar artery
    addVessel(
      [
        [side * 10, -39, -60],
        [side * 8, -34, -50],
        [0, -28, -42],
      ],
      0.036,
      16
    );

    // Posterior Cerebral Artery (PCA) wrapping posteriorly around midbrain toward occipital lobe
    addVessel(
      [
        [0, -14, -16.5],
        [side * 8, -15, -16],
        [side * 16, -24, -13],
        [side * 19, -46, -8],
        [side * 14, -68, -4],
      ],
      0.032,
      24
    );

    // Internal Carotid Artery (ICA) ascending bilaterally
    addVessel(
      [
        [side * 14, 1, -34],
        [side * 13, 4, -24],
        [side * 13, 1.5, -15.5],
      ],
      0.046,
      18
    );

    // Posterior Communicating Artery (PCom) linking ICA <-> PCA
    addVessel(
      [
        [side * 13, 1.5, -15.5],
        [side * 10.5, -7, -15.8],
        [side * 8, -15, -16],
      ],
      0.024,
      12
    );

    // Middle Cerebral Artery (MCA) sweeping laterally into Sylvian fissure
    addVessel(
      [
        [side * 13, 1.5, -15.5],
        [side * 28, 3, -13],
        [side * 42, 0, -6],
        [side * 48, -10, 6],
      ],
      0.036,
      22
    );

    // Anterior Cerebral Artery (ACA) & Pericallosal branch curving over corpus callosum
    addVessel(
      [
        [side * 13, 1.5, -15.5],
        [side * 7.5, 11, -14],
        [side * 4.5, 16, -13],
        [side * 2.5, 29, 0],
        [side * 2.5, 26, 20],
        [side * 2.5, 4, 29],
        [side * 2.5, -24, 25],
      ],
      0.03,
      32
    );
  }

  return mergeOrganParts(parts, false);
}
