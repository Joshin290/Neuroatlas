import * as THREE from 'three';
import { corticalFoldPattern, fbm3D, noise3D } from './noise';

export interface RegionGeometryResult {
  geometry: THREE.BufferGeometry;
  /** Per-vertex sulcal factor in [0, 1] (0 = deep sulcus, 1 = gyrus crest) */
  sulcusAttr: Float32Array;
  /** Per-vertex flag: 1 = internal white matter cut wall, 0 = outer cortex/surface */
  interiorAttr: Float32Array;
  /** Optional per-vertex index into Brainder Desikan-Killiany / subcortical parcel table */
  parcelIdAttr?: Uint8Array;
  /** Optional baked per-vertex RGB colors (e.g., detailed sclera/iris/pupil eyeball) */
  customColors?: Float32Array;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

type Tri = [Vec3, Vec3, Vec3];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerpVec(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  };
}

/**
 * Exact triangle clipping against a scalar boundary function fn(p) = 0.
 * Returns { pos: triangles where fn >= 0, neg: triangles where fn < 0 }.
 */
function splitTrianglesByField(tris: Tri[], fn: (p: Vec3) => number): { pos: Tri[]; neg: Tri[] } {
  const pos: Tri[] = [];
  const neg: Tri[] = [];

  for (let i = 0; i < tris.length; i++) {
    const tri = tris[i];
    const d0 = fn(tri[0]);
    const d1 = fn(tri[1]);
    const d2 = fn(tri[2]);

    const p0 = d0 >= 0;
    const p1 = d1 >= 0;
    const p2 = d2 >= 0;

    if (p0 && p1 && p2) {
      pos.push(tri);
      continue;
    }
    if (!p0 && !p1 && !p2) {
      neg.push(tri);
      continue;
    }

    // Reorder so vertex A is alone on its side, and B, C share the other side (preserving winding!)
    let a: Vec3, b: Vec3, c: Vec3;
    let da: number, db: number, dc: number;
    let aIsPos: boolean;

    if (p0 !== p1 && p0 !== p2) {
      a = tri[0]; b = tri[1]; c = tri[2];
      da = d0; db = d1; dc = d2;
      aIsPos = p0;
    } else if (p1 !== p0 && p1 !== p2) {
      a = tri[1]; b = tri[2]; c = tri[0];
      da = d1; db = d2; dc = d0;
      aIsPos = p1;
    } else {
      a = tri[2]; b = tri[0]; c = tri[1];
      da = d2; db = d0; dc = d1;
      aIsPos = p2;
    }

    const tAB = da / (da - db);
    const tAC = da / (da - dc);
    const ab = lerpVec(a, b, tAB);
    const ac = lerpVec(a, c, tAC);

    // Re-normalize onto unit sphere so boundary curves lie strictly on S^2
    const norm = (v: Vec3): Vec3 => {
      const len = Math.hypot(v.x, v.y, v.z) || 1;
      return { x: v.x / len, y: v.y / len, z: v.z / len };
    };
    const abN = norm(ab);
    const acN = norm(ac);

    const singleTri: Tri = [a, abN, acN];
    const quadTri1: Tri = [abN, b, c];
    const quadTri2: Tri = [abN, c, acN];

    if (aIsPos) {
      pos.push(singleTri);
      neg.push(quadTri1, quadTri2);
    } else {
      neg.push(singleTri);
      pos.push(quadTri1, quadTri2);
    }
  }

  return { pos, neg };
}

// Anatomical boundary scalar fields on the unit sphere S^2 (p.z = +anterior, p.y = +superior)
function fieldParietoOccipital(p: Vec3): number {
  const undulation = 0.032 * Math.sin(p.y * 5.2 + 0.6);
  return p.z - (-0.43 - 0.13 * p.y + undulation);
}

function fieldSylvian(p: Vec3): number {
  const undulation = 0.025 * Math.cos(p.z * 6.5);
  const anteriorDrop = 2.35 * Math.pow(Math.max(0, p.z - 0.33), 2);
  return p.y - (-0.04 - 0.25 * p.z - anteriorDrop + undulation);
}

function fieldCentralSulcus(p: Vec3): number {
  const undulation = 0.032 * Math.sin(p.y * 7.2 + 0.4);
  return p.z - (0.09 - 0.28 * p.y + undulation);
}

/**
 * Maps a unit-sphere point onto the anatomical cerebral hemisphere surface with realistic
 * gyri/sulci convolutions and major anatomical fissures.
 */
function deformHemisphereVertex(
  p: Vec3,
  side: 1 | -1
): { pos: Vec3; sulcus: number } {
  const lat = p.x * side; // +1 = lateral outer wall, -1 = flat medial longitudinal wall
  const ny = p.y;
  const nz = p.z;

  // Anterior-posterior profile width modulation (widest at parietal/temporal, gently tapered at poles)
  const widthProfile =
    1.0 -
    0.22 * Math.pow(Math.max(0, nz), 1.85) -
    0.34 * Math.pow(Math.max(0, -nz), 1.85);

  // Temporal lobe outward and downward anatomical bulge
  const tempBellZ = Math.exp(-Math.pow((nz - 0.04) / 0.44, 2));
  const tempBellY = smoothstep(0.14, -0.48, ny);
  const tempLat = smoothstep(-0.05, 0.55, lat);
  const tempBulge = tempBellZ * tempBellY * tempLat;

  // Mediolateral X coordinate: flat medial wall at ~0.05, curving smoothly into rounded lateral cortex
  const lateralMask = smoothstep(-0.12, 0.22, lat);
  let localX: number;
  if (lat >= 0) {
    localX = 0.14 + Math.pow(lat, 0.84) * 1.38 * widthProfile + tempBulge * 0.18;
  } else {
    localX = 0.14 + lat * 0.095;
  }

  // Slight medial depression where corpus callosum and thalamus nestle inside
  const medialCoreMask =
    smoothstep(0.05, -0.35, lat) *
    Math.exp(-Math.pow((ny - 0.02) / 0.45, 2)) *
    Math.exp(-Math.pow((nz - 0.02) / 0.55, 2));
  localX += medialCoreMask * 0.12;

  // Superior-inferior Y coordinate
  let y = ny * 1.44 + 0.18;
  // Parietal/frontal superior crown fullness
  y += 0.14 * Math.max(0, ny) * (1 - 0.38 * nz * nz);
  // Temporal lobe hangs lower laterally
  y -= tempBulge * 0.28;
  // Inferior occipital cerebellar tentorium concavity (creates realistic shelf above cerebellum)
  const occShelf = smoothstep(-0.08, -0.58, nz) * smoothstep(0.06, -0.52, ny);
  y += occShelf * 0.52;
  // Slight inferior orbital frontal flattening
  const orbitalFlat = smoothstep(0.32, 0.78, nz) * smoothstep(-0.1, -0.65, ny);
  y += orbitalFlat * 0.22;

  // Anterior-posterior Z coordinate
  let z = nz * 2.18;
  // Subtle frontal pole roundness & occipital taper
  if (nz > 0) {
    z += 0.06 * Math.sin(nz * Math.PI) * (1 - 0.3 * Math.abs(ny));
  }

  const baseX = localX * side;

  // Cortical gyri & sulci folding (slightly asymmetric per hemisphere for realism)
  const rawFold = corticalFoldPattern(
    baseX * 0.96 + side * 0.13,
    y * 0.96,
    z * 0.96 + side * 0.09
  );

  // Carve major anatomical fissures right along lobe boundaries
  let fissureCarve = 1.0;

  // 1) Central sulcus (Rolando)
  const dCentral = Math.abs(fieldCentralSulcus(p));
  if (fieldSylvian(p) > -0.06 && fieldParietoOccipital(p) > -0.05 && lat > -0.15) {
    fissureCarve *= 0.32 + 0.68 * smoothstep(0.0, 0.085, dCentral);
  }

  // 2) Lateral / Sylvian fissure (deepest on lateral wall)
  const dSylvian = Math.abs(fieldSylvian(p));
  if (fieldParietoOccipital(p) > -0.05 && nz < 0.42 && lat > 0.05) {
    const sylvStrength = smoothstep(0.05, 0.4, lat);
    const groove = 0.18 + 0.82 * smoothstep(0.0, 0.105, dSylvian);
    fissureCarve *= 1 - sylvStrength * (1 - groove);
  }

  // 3) Parieto-occipital sulcus
  const dPO = Math.abs(fieldParietoOccipital(p));
  fissureCarve *= 0.48 + 0.52 * smoothstep(0.0, 0.075, dPO);

  // Combine fine folds & major fissures
  const sulcus = Math.max(0, Math.min(1, rawFold * fissureCarve));

  // Displacement amplitude: fuller on outer lateral/dorsal cortex, gentler on flat medial wall
  const amp = 0.055 + 0.115 * lateralMask;
  const disp = (sulcus - 0.54) * amp;

  // Outward displacement direction from hemisphere center
  const cx = side * 0.58;
  const cy = 0.12;
  const cz = 0.0;
  let dx = baseX - cx;
  let dy = y - cy;
  let dz = z - cz;
  const dLen = Math.hypot(dx, dy, dz) || 1;
  dx /= dLen;
  dy /= dLen;
  dz /= dLen;

  // Prevent medial wall from crossing the midline X = 0
  let finalX = baseX + dx * disp;
  if (side > 0) {
    finalX = Math.max(0.032, finalX);
  } else {
    finalX = Math.min(-0.032, finalX);
  }

  return {
    pos: {
      x: finalX,
      y: y + dy * disp,
      z: z + dz * disp,
    },
    sulcus,
  };
}

/**
 * Builds a watertight solid BufferGeometry for a lobe from its sphere triangles,
 * deforming the outer cortical surface and capping open cut boundaries with white-matter walls.
 */
function buildLobeGeometry(tris: Tri[], side: 1 | -1): RegionGeometryResult {
  const quantize = (v: Vec3) =>
    `${Math.round(v.x * 10000)},${Math.round(v.y * 10000)},${Math.round(v.z * 10000)}`;

  // 1) Deduplicate cortical vertices & track directed half-edges to find boundary loops
  const vertMap = new Map<string, number>();
  const sphereVerts: Vec3[] = [];
  const corticalIndices: number[] = [];

  const getVertIndex = (v: Vec3): number => {
    const key = quantize(v);
    const existing = vertMap.get(key);
    if (existing !== undefined) return existing;
    const idx = sphereVerts.length;
    sphereVerts.push(v);
    vertMap.set(key, idx);
    return idx;
  };

  const edgeCount = new Map<string, { a: number; b: number; count: number }>();

  for (let i = 0; i < tris.length; i++) {
    const i0 = getVertIndex(tris[i][0]);
    const i1 = getVertIndex(tris[i][1]);
    const i2 = getVertIndex(tris[i][2]);
    if (i0 === i1 || i1 === i2 || i2 === i0) continue;

    corticalIndices.push(i0, i1, i2);

    const pairs: [number, number][] = [
      [i0, i1],
      [i1, i2],
      [i2, i0],
    ];
    for (const [a, b] of pairs) {
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      const rec = edgeCount.get(k);
      if (rec) {
        rec.count++;
      } else {
        edgeCount.set(k, { a, b, count: 1 });
      }
    }
  }

  // 2) Deform cortical vertices
  const deformedPos: Vec3[] = new Array(sphereVerts.length);
  const deformedSulcus: number[] = new Array(sphereVerts.length);

  for (let i = 0; i < sphereVerts.length; i++) {
    const res = deformHemisphereVertex(sphereVerts[i], side);
    deformedPos[i] = res.pos;
    deformedSulcus[i] = res.sulcus;
  }

  // 3) Find boundary edges to cap the internal white-matter face
  const boundaryEdges: [number, number][] = [];
  let sumX = 0, sumY = 0, sumZ = 0;
  for (const rec of edgeCount.values()) {
    if (rec.count === 1) {
      boundaryEdges.push([rec.a, rec.b]);
      const va = deformedPos[rec.a];
      sumX += va.x;
      sumY += va.y;
      sumZ += va.z;
    }
  }

  // Build non-indexed geometry for crisp crease separation between outer cortex and inner white-matter cap
  // Actually, keeping cortical shell indexed (smooth normals) + separate vertex array for white-matter cap
  // gives BOTH super-smooth cortical shading AND sharp anatomical cut edges!
  const capVertexCount = boundaryEdges.length * 3;
  const totalVerts = sphereVerts.length + capVertexCount;
  const positions = new Float32Array(totalVerts * 3);
  const sulcusAttr = new Float32Array(totalVerts);
  const interiorAttr = new Float32Array(totalVerts);

  for (let i = 0; i < sphereVerts.length; i++) {
    const p = deformedPos[i];
    positions[i * 3] = p.x;
    positions[i * 3 + 1] = p.y;
    positions[i * 3 + 2] = p.z;
    sulcusAttr[i] = deformedSulcus[i];
    interiorAttr[i] = 0;
  }

  const indices: number[] = [...corticalIndices];

  if (boundaryEdges.length > 0) {
    const n = boundaryEdges.length;
    // Pull core point slightly inward toward hemisphere interior so exploded lobe looks thick & solid
    const cx = (sumX / n) * 0.88 + side * 0.48 * 0.12;
    const cy = (sumY / n) * 0.88 + 0.08 * 0.12;
    const cz = (sumZ / n) * 0.88;

    let vCursor = sphereVerts.length;
    for (let i = 0; i < boundaryEdges.length; i++) {
      const [a, b] = boundaryEdges[i];
      const pa = deformedPos[a];
      const pb = deformedPos[b];

      // Reverse edge direction (b -> a -> center) so cap normal faces outward from the lobe solid
      positions[vCursor * 3] = pb.x;
      positions[vCursor * 3 + 1] = pb.y;
      positions[vCursor * 3 + 2] = pb.z;
      sulcusAttr[vCursor] = 0.85;
      interiorAttr[vCursor] = 1;

      positions[(vCursor + 1) * 3] = pa.x;
      positions[(vCursor + 1) * 3 + 1] = pa.y;
      positions[(vCursor + 1) * 3 + 2] = pa.z;
      sulcusAttr[vCursor + 1] = 0.85;
      interiorAttr[vCursor + 1] = 1;

      positions[(vCursor + 2) * 3] = cx;
      positions[(vCursor + 2) * 3 + 1] = cy;
      positions[(vCursor + 2) * 3 + 2] = cz;
      sulcusAttr[vCursor + 2] = 0.65;
      interiorAttr[vCursor + 2] = 1;

      indices.push(vCursor, vCursor + 1, vCursor + 2);
      vCursor += 3;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return { geometry, sulcusAttr, interiorAttr };
}

/**
 * Generates all 4 watertight, seamlessly-interlocking cortical lobes for one hemisphere.
 */
export function buildHemisphereLobes(side: 1 | -1): Record<string, RegionGeometryResult> {
  // Base high-res unit icosahedron (in Three.js, detail 34 => 20 * 35^2 = 24,500 triangles per hemisphere!)
  const ico = new THREE.IcosahedronGeometry(1, 34);
  const posAttr = ico.getAttribute('position');
  const tris: Tri[] = [];

  for (let i = 0; i < posAttr.count; i += 3) {
    tris.push([
      { x: posAttr.getX(i), y: posAttr.getY(i), z: posAttr.getZ(i) },
      { x: posAttr.getX(i + 1), y: posAttr.getY(i + 1), z: posAttr.getZ(i + 1) },
      { x: posAttr.getX(i + 2), y: posAttr.getY(i + 2), z: posAttr.getZ(i + 2) },
    ]);
  }
  ico.dispose();

  // 1) Split Occipital (posterior) from the rest
  const { pos: anteriorMain, neg: occipitalTris } = splitTrianglesByField(
    tris,
    fieldParietoOccipital
  );

  // 2) Split Temporal (inferior-lateral below Sylvian) from Frontoparietal (above Sylvian)
  const { pos: frontoParietal, neg: temporalTris } = splitTrianglesByField(
    anteriorMain,
    fieldSylvian
  );

  // 3) Split Frontal (anterior) from Parietal (posterior) along Central Sulcus
  const { pos: frontalTris, neg: parietalTris } = splitTrianglesByField(
    frontoParietal,
    fieldCentralSulcus
  );

  const suffix = side === 1 ? 'l' : 'r';
  return {
    [`frontal_${suffix}`]: buildLobeGeometry(frontalTris, side),
    [`parietal_${suffix}`]: buildLobeGeometry(parietalTris, side),
    [`temporal_${suffix}`]: buildLobeGeometry(temporalTris, side),
    [`occipital_${suffix}`]: buildLobeGeometry(occipitalTris, side),
  };
}

/**
 * Builds the Cerebellum with bilobed lateral hemispheres, central vermis, and fine horizontal folia.
 */
export function buildCerebellumGeometry(): RegionGeometryResult {
  const geo = new THREE.SphereGeometry(1, 72, 54);
  const pos = geo.getAttribute('position');
  const sulcusAttr = new Float32Array(pos.count);
  const interiorAttr = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    // Bilobed silhouette: central vertical notch (vermis indentation) at x ≈ 0
    const absX = Math.abs(nx);
    const vermisDip = Math.exp(-Math.pow(absX / 0.24, 2));

    let x = nx * 1.12;
    let y = ny * 0.54;
    let z = nz * 0.64;

    // Slight heart/kidney indentation anteriorly where it hugs the brainstem/pons
    const antNotch = smoothstep(0.15, 0.9, nz) * vermisDip;
    z -= antNotch * 0.28;
    // Slight posterior midline notch between left & right cerebellar lobes
    const postNotch = smoothstep(-0.2, -0.95, nz) * vermisDip;
    z += postNotch * 0.14;
    // Slightly fuller laterally
    y *= 1 + 0.14 * Math.sin(absX * Math.PI);

    // Signature fine horizontal parallel ridges (cerebellar folia!)
    const warp = fbm3D(x * 2.1, y * 2.1, z * 2.1, 2) * 0.28;
    const foliaWave = Math.sin((y * 28.0 + z * 5.5 + warp * 4.5));
    const folia = Math.pow((foliaWave + 1) * 0.5, 0.72);

    const disp = (folia - 0.5) * 0.042;
    x += nx * disp;
    y += ny * disp;
    z += nz * disp;

    // Position tucked cleanly beneath the occipital lobes behind the brainstem
    pos.setXYZ(i, x, y - 0.94, z - 0.96);
    sulcusAttr[i] = folia;
    interiorAttr[i] = 0;
  }

  geo.computeVertexNormals();
  return { geometry: geo, sulcusAttr, interiorAttr };
}

/**
 * Builds the Brainstem (Midbrain + anterior Pons bulge + tapering Medulla Oblongata).
 */
export function buildBrainstemGeometry(): RegionGeometryResult {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.22, -0.02),
    new THREE.Vector3(0, -0.62, -0.06),
    new THREE.Vector3(0, -1.08, -0.14),
    new THREE.Vector3(0, -1.62, -0.24),
    new THREE.Vector3(0, -2.25, -0.34),
  ]);

  const radialSegs = 36;
  const tubularSegs = 52;
  const geo = new THREE.TubeGeometry(curve, tubularSegs, 0.3, radialSegs, false);

  // Deform cross-sections to sculpt midbrain peduncles, anterior pontine belly, and medullary pyramids
  const pos = geo.getAttribute('position');
  const sulcusAttr = new Float32Array(pos.count);
  const interiorAttr = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    // Normalized height t: 0 = top (midbrain), 1 = bottom (spinal cord)
    const t = Math.max(0, Math.min(1, (-0.22 - vy) / 2.03));
    const center = curve.getPointAt(t);

    let rx = vx - center.x;
    let ry = vy - center.y;
    let rz = vz - center.z;

    // Profile radius along brainstem
    const midbrain = Math.exp(-Math.pow((t - 0.12) / 0.14, 2));
    const pons = Math.exp(-Math.pow((t - 0.36) / 0.14, 2));
    const taper = 1.0 - 0.42 * smoothstep(0.5, 1.0, t);

    // Lateral width widens at midbrain & pons
    rx *= taper * (1.0 + 0.38 * pons + 0.28 * midbrain);
    // Anterior-posterior thickness: pons bulges prominently forward (+Z)
    const isAnterior = rz > 0 ? 1 : 0.35;
    rz *= taper * (1.0 + 0.65 * pons * isAnterior);

    // Subtle anterior median groove (basilar sulcus & anterior median fissure)
    const midlineGroove = Math.exp(-Math.pow(rx / 0.08, 2)) * (rz > 0 ? 1 : 0.4);
    rz -= midlineGroove * 0.045;

    // Subtle transverse pontine fibers texture
    const fiberRipple =
      pons * Math.sin(vy * 36) * 0.01 +
      noise3D(vx * 5, vy * 5, vz * 5) * 0.012;

    pos.setXYZ(i, center.x + rx, center.y + ry, center.z + rz + fiberRipple);
    sulcusAttr[i] = Math.max(0.25, Math.min(1, 0.72 - midlineGroove * 0.35 + fiberRipple * 8));
    interiorAttr[i] = 0;
  }

  // Cap top & bottom softly by pulling endpoints inward? TubeGeometry is open-ended; let's pinch both ends smoothly
  for (let i = 0; i < pos.count; i++) {
    const vy = pos.getY(i);
    if (vy > -0.25) {
      const center = curve.getPointAt(0);
      const blend = smoothstep(-0.25, -0.21, vy);
      pos.setXYZ(
        i,
        THREE.MathUtils.lerp(pos.getX(i), center.x, blend * 0.75),
        vy,
        THREE.MathUtils.lerp(pos.getZ(i), center.z, blend * 0.75)
      );
    } else if (vy < -2.2) {
      const center = curve.getPointAt(1);
      const blend = smoothstep(-2.2, -2.26, vy);
      pos.setXYZ(
        i,
        THREE.MathUtils.lerp(pos.getX(i), center.x, blend * 0.85),
        vy,
        THREE.MathUtils.lerp(pos.getZ(i), center.z, blend * 0.85)
      );
    }
  }

  geo.computeVertexNormals();
  return { geometry: geo, sulcusAttr, interiorAttr };
}

/**
 * Builds the Corpus Callosum: thick C-shaped interhemispheric white-matter arch
 * with anterior genu, superior trunk, and rounded posterior splenium.
 */
export function buildCorpusCallosumGeometry(): RegionGeometryResult {
  const archPoints = [
    new THREE.Vector3(0, -0.04, 0.72),  // Rostrum
    new THREE.Vector3(0, 0.17, 0.88),   // Genu
    new THREE.Vector3(0, 0.39, 0.54),   // Anterior body
    new THREE.Vector3(0, 0.43, 0.08),   // Mid body
    new THREE.Vector3(0, 0.35, -0.36),  // Isthmus
    new THREE.Vector3(0, 0.19, -0.62),  // Splenium
  ];
  const curve = new THREE.CatmullRomCurve3(archPoints);
  const geo = new THREE.TubeGeometry(curve, 48, 0.13, 24, false);

  const pos = geo.getAttribute('position');
  const sulcusAttr = new Float32Array(pos.count);
  const interiorAttr = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    // Widen laterally across the midline so it bridges both hemispheres clearly
    const spleniumBoost = smoothstep(-0.2, -0.78, vz) * 0.35;
    const genuBoost = smoothstep(0.3, 0.72, vz) * 0.28;
    const widthScale = 3.1 + spleniumBoost + genuBoost;

    const x = vx * widthScale;
    // Slight wing-like upward/outward flare into the hemispheres
    const y = vy - Math.pow(Math.abs(x), 1.6) * 0.09;
    // Fine commissural fiber striation
    const striation = 0.78 + 0.14 * Math.sin(vz * 34 + vy * 14);

    pos.setXYZ(i, x, y, vz);
    sulcusAttr[i] = striation;
    interiorAttr[i] = 0;
  }

  geo.computeVertexNormals();
  return { geometry: geo, sulcusAttr, interiorAttr };
}

/**
 * Helper to merge multiple BufferGeometries into a single BufferGeometry with sulcus attributes.
 */
function mergeSimpleGeometries(
  parts: { geo: THREE.BufferGeometry; sulcusBase?: number }[]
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
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const p of parts) {
    p.geo.computeVertexNormals();
    const pos = p.geo.getAttribute('position');
    const norm = p.geo.getAttribute('normal');
    const base = p.sulcusBase ?? 0.78;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      positions[(vOffset + i) * 3] = x;
      positions[(vOffset + i) * 3 + 1] = y;
      positions[(vOffset + i) * 3 + 2] = z;
      normals[(vOffset + i) * 3] = norm.getX(i);
      normals[(vOffset + i) * 3 + 1] = norm.getY(i);
      normals[(vOffset + i) * 3 + 2] = norm.getZ(i);
      sulcusAttr[vOffset + i] = Math.max(0.35, Math.min(1, base + noise3D(x * 7, y * 7, z * 7) * 0.14));
      interiorAttr[vOffset + i] = 0;
    }

    if (p.geo.index) {
      const idx = p.geo.index;
      for (let i = 0; i < idx.count; i++) {
        indices[iOffset + i] = idx.getX(i) + vOffset;
      }
      iOffset += idx.count;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOffset + i] = i + vOffset;
      }
      iOffset += pos.count;
    }

    vOffset += pos.count;
    p.geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return { geometry: merged, sulcusAttr, interiorAttr };
}

/**
 * Builds the paired Thalamus ovoid nuclei + interthalamic adhesion bridge.
 */
export function buildThalamusGeometry(): RegionGeometryResult {
  const parts: { geo: THREE.BufferGeometry; sulcusBase?: number }[] = [];

  for (const side of [1, -1] as const) {
    const ovoid = new THREE.SphereGeometry(0.28, 32, 24);
    ovoid.scale(0.88, 0.85, 1.48);
    ovoid.rotateY(side * -0.14);
    ovoid.translate(side * 0.28, 0.04, -0.08);
    parts.push({ geo: ovoid, sulcusBase: 0.78 });
  }

  // Interthalamic adhesion
  const bridge = new THREE.CylinderGeometry(0.085, 0.085, 0.34, 16);
  bridge.rotateZ(Math.PI / 2);
  bridge.translate(0, 0.04, -0.02);
  parts.push({ geo: bridge, sulcusBase: 0.72 });

  return mergeSimpleGeometries(parts);
}

/**
 * Builds the bilateral Hippocampus + Fornix C-arch + anterior Amygdala almonds.
 */
export function buildHippocampusGeometry(): RegionGeometryResult {
  const parts: { geo: THREE.BufferGeometry; sulcusBase?: number }[] = [];

  for (const side of [1, -1] as const) {
    // Graceful C-shaped limbic arch aligned with MNI152 coordinates
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.1, -0.26, 0.28),   // Mammillary / anterior fornix pillar
      new THREE.Vector3(side * 0.14, 0.12, 0.22),   // Fornix arch superior
      new THREE.Vector3(side * 0.32, 0.15, -0.26),  // Fornix crus
      new THREE.Vector3(side * 0.56, -0.1, -0.52),  // Hippocampal tail
      new THREE.Vector3(side * 0.66, -0.44, -0.22), // Hippocampal body
      new THREE.Vector3(side * 0.62, -0.56, 0.12),  // Hippocampal head (pes hippocampi)
    ]);

    const tube = new THREE.TubeGeometry(curve, 48, 0.09, 18, false);
    // Taper fornix thinner and swell the hippocampal head
    const pos = tube.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const segIdx = Math.floor(i / 19);
      const t = segIdx / 48;
      const center = curve.getPointAt(Math.min(1, Math.max(0, t)));
      const radiusFactor = 0.55 + 0.95 * smoothstep(0.32, 0.92, t);
      pos.setXYZ(
        i,
        center.x + (pos.getX(i) - center.x) * radiusFactor,
        center.y + (pos.getY(i) - center.y) * radiusFactor,
        center.z + (pos.getZ(i) - center.z) * radiusFactor
      );
    }
    parts.push({ geo: tube, sulcusBase: 0.76 });

    // Almond-shaped Amygdala nestled right at the anterior tip of the hippocampal head
    const amygdala = new THREE.SphereGeometry(0.155, 22, 18);
    amygdala.scale(0.92, 0.9, 1.15);
    amygdala.translate(side * 0.6, -0.56, 0.28);
    parts.push({ geo: amygdala, sulcusBase: 0.85 });
  }

  return mergeSimpleGeometries(parts);
}

/**
 * Builds the Hypothalamus funnel + infundibular stalk + Pituitary gland (Hypophysis).
 */
export function buildHypothalamusGeometry(): RegionGeometryResult {
  const parts: { geo: THREE.BufferGeometry; sulcusBase?: number }[] = [];

  // Hypothalamic funnel below anterior thalamus (aligned with MNI152)
  const cone = new THREE.ConeGeometry(0.24, 0.34, 24);
  cone.rotateX(Math.PI);
  cone.scale(1.0, 1.0, 1.15);
  cone.translate(0, -0.36, 0.26);
  parts.push({ geo: cone, sulcusBase: 0.76 });

  // Infundibular pituitary stalk
  const stalk = new THREE.CylinderGeometry(0.045, 0.032, 0.24, 16);
  stalk.rotateX(-0.35);
  stalk.translate(0, -0.59, 0.34);
  parts.push({ geo: stalk, sulcusBase: 0.74 });

  // Pituitary gland (anterior + posterior lobes)
  const pituitary = new THREE.SphereGeometry(0.115, 22, 16);
  pituitary.scale(1.18, 0.82, 0.95);
  pituitary.translate(0, -0.72, 0.4);
  parts.push({ geo: pituitary, sulcusBase: 0.88 });

  return mergeSimpleGeometries(parts);
}

/**
 * Computes per-vertex RGB colors blending sulcus/gyrus shading and interior white-matter tint.
 */
export function applyRegionVertexColors(
  result: RegionGeometryResult,
  baseHex: string,
  sulcusHex: string
): void {
  const { geometry, sulcusAttr, interiorAttr, customColors } = result;
  if (customColors) {
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(customColors), 3));
    return;
  }
  const count = sulcusAttr.length;
  const colors = new Float32Array(count * 3);

  const cBase = new THREE.Color(baseHex);
  const cSulcus = new THREE.Color(sulcusHex);
  const cWhiteMatter = new THREE.Color('#ece3da');
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    if (interiorAttr[i] > 0.5) {
      // Slightly shaded white-matter interior cut surface
      tmp.copy(cWhiteMatter).multiplyScalar(0.84 + 0.16 * sulcusAttr[i]);
    } else {
      // High-contrast cortical crevice shading: dark shadowed sulci, luminous rounded gyrus crests
      const t = Math.pow(sulcusAttr[i], 1.15);
      tmp.copy(cSulcus).lerp(cBase, t);
      if (t > 0.72) {
        tmp.lerp(new THREE.Color('#ffffff'), (t - 0.72) * 0.28);
      }
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * Colors each vertex according to its exact Desikan-Killiany / subcortical parcel color,
 * modulated by real FreeSurfer sulcal crevice shading.
 */
export function applyParcelVertexColors(
  result: RegionGeometryResult,
  parcelTable: string[],
  getColorHex: (parcelKey: string) => string
): void {
  const { geometry, sulcusAttr, parcelIdAttr } = result;
  if (!parcelIdAttr) return;

  const count = sulcusAttr.length;
  const colors = new Float32Array(count * 3);

  // Cache parsed base & crevice colors per parcel ID for speed
  const baseCache = new Map<number, THREE.Color>();
  const darkCache = new Map<number, THREE.Color>();
  const white = new THREE.Color('#ffffff');
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const pid = parcelIdAttr[i];
    let cBase = baseCache.get(pid);
    let cDark = darkCache.get(pid);
    if (!cBase || !cDark) {
      const hex = getColorHex(parcelTable[pid] ?? '');
      cBase = new THREE.Color(hex);
      cDark = cBase.clone().multiplyScalar(0.32);
      baseCache.set(pid, cBase);
      darkCache.set(pid, cDark);
    }

    const t = Math.pow(sulcusAttr[i], 1.1);
    tmp.copy(cDark).lerp(cBase, t);
    if (t > 0.74) {
      tmp.lerp(white, (t - 0.74) * 0.25);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}
