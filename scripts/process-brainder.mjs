import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const BRAINDER_DIR = path.resolve('brainder');
const PIAL_DK_DIR = path.join(BRAINDER_DIR, 'pial_DK');
const SUBCORTICAL_DIR = path.join(BRAINDER_DIR, 'subcortical');
const OUT_DIR = path.resolve('public/brainder');

// Scene coordinate conventions matching MNI152 volume (public/mni/mni152_volume.bin)
const SCALE = 0.0245;
const MNI_Z_OFFSET = -8;
const MNI_Y_OFFSET = 16;
const MNI_TARGET_BOUNDS = [
  [-70, 72],
  [-106, 73],
  [-71, 81],
];

// Complete Desikan-Killiany 34 cortical parcellations grouped by true anatomical lobe
const DK_LOBE_GROUPS = {
  frontal: [
    'superiorfrontal',
    'rostralmiddlefrontal',
    'caudalmiddlefrontal',
    'parsopercularis',
    'parstriangularis',
    'parsorbitalis',
    'lateralorbitofrontal',
    'medialorbitofrontal',
    'precentral',
    'paracentral',
    'frontalpole',
  ],
  parietal: [
    'superiorparietal',
    'inferiorparietal',
    'supramarginal',
    'postcentral',
    'precuneus',
  ],
  temporal: [
    'superiortemporal',
    'middletemporal',
    'inferiortemporal',
    'bankssts',
    'fusiform',
    'transversetemporal',
    'entorhinal',
    'temporalpole',
    'parahippocampal',
  ],
  occipital: [
    'lateraloccipital',
    'lingual',
    'cuneus',
    'pericalcarine',
  ],
  cingulate: [
    'rostralanteriorcingulate',
    'caudalanteriorcingulate',
    'posteriorcingulate',
    'isthmuscingulate',
  ],
  insula: ['insula'],
};

// Subcortical & posterior fossa groups (all real FreeSurfer meshes from brainder/subcortical)
const SUBCORTICAL_GROUPS = {
  corpus_callosum: [
    { file: 'CC_Anterior.ply', parcel: 'cc_anterior' },
    { file: 'CC_Mid_Anterior.ply', parcel: 'cc_mid_anterior' },
    { file: 'CC_Central.ply', parcel: 'cc_central' },
    { file: 'CC_Mid_Posterior.ply', parcel: 'cc_mid_posterior' },
    { file: 'CC_Posterior.ply', parcel: 'cc_posterior' },
  ],
  thalamus: [
    { file: 'Left-Thalamus-Proper.ply', parcel: 'thalamus_l' },
    { file: 'Right-Thalamus-Proper.ply', parcel: 'thalamus_r' },
  ],
  hippocampus: [
    { file: 'Left-Hippocampus.ply', parcel: 'hippocampus_l' },
    { file: 'Right-Hippocampus.ply', parcel: 'hippocampus_r' },
  ],
  amygdala: [
    { file: 'Left-Amygdala.ply', parcel: 'amygdala_l' },
    { file: 'Right-Amygdala.ply', parcel: 'amygdala_r' },
  ],
  basal_ganglia: [
    { file: 'Left-Caudate.ply', parcel: 'caudate_l' },
    { file: 'Right-Caudate.ply', parcel: 'caudate_r' },
    { file: 'Left-Putamen.ply', parcel: 'putamen_l' },
    { file: 'Right-Putamen.ply', parcel: 'putamen_r' },
    { file: 'Left-Pallidum.ply', parcel: 'pallidum_l' },
    { file: 'Right-Pallidum.ply', parcel: 'pallidum_r' },
    { file: 'Left-Accumbens-area.ply', parcel: 'accumbens_l' },
    { file: 'Right-Accumbens-area.ply', parcel: 'accumbens_r' },
  ],
  hypothalamus: [
    { file: 'Left-VentralDC.ply', parcel: 'ventral_dc_l' },
    { file: 'Right-VentralDC.ply', parcel: 'ventral_dc_r' },
  ],
  ventricles: [
    { file: 'Left-Lateral-Ventricle.ply', parcel: 'lat_ventricle_l' },
    { file: 'Right-Lateral-Ventricle.ply', parcel: 'lat_ventricle_r' },
    { file: 'Left-Inf-Lat-Vent.ply', parcel: 'inf_lat_vent_l' },
    { file: 'Right-Inf-Lat-Vent.ply', parcel: 'inf_lat_vent_r' },
    { file: '3rd-Ventricle.ply', parcel: 'third_ventricle' },
    { file: '4th-Ventricle.ply', parcel: 'fourth_ventricle' },
  ],
  cerebellum: [
    { file: 'Left-Cerebellum-Cortex.ply', parcel: 'cerebellum_l' },
    { file: 'Right-Cerebellum-Cortex.ply', parcel: 'cerebellum_r' },
  ],
  brainstem: [
    { file: 'Brain-Stem.ply', parcel: 'brainstem' },
  ],
};

function parseAsciiPly(filePath) {
  const txt = fs.readFileSync(filePath, 'utf8');
  const lines = txt.split(/\r?\n/);
  let nVerts = 0;
  let nFaces = 0;
  let lineIdx = 0;

  for (; lineIdx < lines.length; lineIdx++) {
    const l = lines[lineIdx].trim();
    if (l.startsWith('element vertex')) nVerts = parseInt(l.split(/\s+/)[2], 10);
    else if (l.startsWith('element face')) nFaces = parseInt(l.split(/\s+/)[2], 10);
    else if (l === 'end_header') {
      lineIdx++;
      break;
    }
  }

  const verts = new Float32Array(nVerts * 3);
  for (let v = 0; v < nVerts; v++) {
    const parts = lines[lineIdx + v].trim().split(/\s+/);
    verts[v * 3] = parseFloat(parts[0]);
    verts[v * 3 + 1] = parseFloat(parts[1]);
    verts[v * 3 + 2] = parseFloat(parts[2]);
  }
  lineIdx += nVerts;

  const tris = [];
  for (let f = 0; f < nFaces; f++) {
    const line = lines[lineIdx + f];
    if (!line) continue;
    const parts = line.trim().split(/\s+/);
    const count = parseInt(parts[0], 10);
    if (count === 3) {
      tris.push(parseInt(parts[1], 10), parseInt(parts[2], 10), parseInt(parts[3], 10));
    } else if (count > 3) {
      const i0 = parseInt(parts[1], 10);
      for (let k = 1; k < count - 1; k++) {
        tris.push(i0, parseInt(parts[1 + k], 10), parseInt(parts[2 + k], 10));
      }
    }
  }

  return { verts, tris: new Uint32Array(tris) };
}

function computeCentroid(verts) {
  const n = verts.length / 3;
  let sx = 0, sy = 0, sz = 0;
  for (let i = 0; i < n; i++) {
    sx += verts[i * 3];
    sy += verts[i * 3 + 1];
    sz += verts[i * 3 + 2];
  }
  return [sx / n, sy / n, sz / n];
}

function computeOutwardRatio(positions, indices, cx, cy, cz) {
  let outward = 0;
  const nTris = indices.length / 3;
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 3;
    const i1 = indices[i + 1] * 3;
    const i2 = indices[i + 2] * 3;

    const ax = positions[i1] - positions[i0];
    const ay = positions[i1 + 1] - positions[i0 + 1];
    const az = positions[i1 + 2] - positions[i0 + 2];
    const bx = positions[i2] - positions[i0];
    const by = positions[i2 + 1] - positions[i0 + 1];
    const bz = positions[i2 + 2] - positions[i0 + 2];

    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;

    const mx = (positions[i0] + positions[i1] + positions[i2]) / 3 - cx;
    const my = (positions[i0 + 1] + positions[i1 + 1] + positions[i2 + 1]) / 3 - cy;
    const mz = (positions[i0 + 2] + positions[i1 + 2] + positions[i2 + 2]) / 3 - cz;

    if (nx * mx + ny * my + nz * mz > 0) outward++;
  }
  return nTris > 0 ? outward / nTris : 0;
}

function flipWinding(tris) {
  for (let i = 0; i < tris.length; i += 3) {
    const tmp = tris[i + 1];
    tris[i + 1] = tris[i + 2];
    tris[i + 2] = tmp;
  }
}

function computeNormals(positions, indices) {
  const nVerts = positions.length / 3;
  const normals = new Float32Array(nVerts * 3);

  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 3;
    const i1 = indices[i + 1] * 3;
    const i2 = indices[i + 2] * 3;

    const ax = positions[i1] - positions[i0];
    const ay = positions[i1 + 1] - positions[i0 + 1];
    const az = positions[i1 + 2] - positions[i0 + 2];
    const bx = positions[i2] - positions[i0];
    const by = positions[i2 + 1] - positions[i0 + 1];
    const bz = positions[i2 + 2] - positions[i0 + 2];

    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;

    normals[i0] += nx; normals[i0 + 1] += ny; normals[i0 + 2] += nz;
    normals[i1] += nx; normals[i1 + 1] += ny; normals[i1 + 2] += nz;
    normals[i2] += nx; normals[i2 + 1] += ny; normals[i2 + 2] += nz;
  }

  for (let v = 0; v < nVerts; v++) {
    const x = normals[v * 3];
    const y = normals[v * 3 + 1];
    const z = normals[v * 3 + 2];
    const len = Math.hypot(x, y, z) || 1;
    normals[v * 3] = x / len;
    normals[v * 3 + 1] = y / len;
    normals[v * 3 + 2] = z / len;
  }
  return normals;
}

function buildAdjacency(nVerts, tris) {
  const adjSets = Array.from({ length: nVerts }, () => new Set());
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i], b = tris[i + 1], c = tris[i + 2];
    adjSets[a].add(b); adjSets[a].add(c);
    adjSets[b].add(a); adjSets[b].add(c);
    adjSets[c].add(a); adjSets[c].add(b);
  }
  return adjSets.map((s) => Int32Array.from(s));
}

function taubinSmooth(verts, adj, iterations = 2, lambda = 0.45, mu = -0.47) {
  const nVerts = verts.length / 3;
  const tmp = new Float32Array(verts.length);

  const step = (factor) => {
    for (let v = 0; v < nVerts; v++) {
      const nb = adj[v];
      const len = nb.length;
      if (len === 0) {
        tmp[v * 3] = verts[v * 3];
        tmp[v * 3 + 1] = verts[v * 3 + 1];
        tmp[v * 3 + 2] = verts[v * 3 + 2];
        continue;
      }
      let sx = 0, sy = 0, sz = 0;
      for (let k = 0; k < len; k++) {
        const u = nb[k];
        sx += verts[u * 3];
        sy += verts[u * 3 + 1];
        sz += verts[u * 3 + 2];
      }
      tmp[v * 3] = verts[v * 3] + factor * (sx / len - verts[v * 3]);
      tmp[v * 3 + 1] = verts[v * 3 + 1] + factor * (sy / len - verts[v * 3 + 1]);
      tmp[v * 3 + 2] = verts[v * 3 + 2] + factor * (sz / len - verts[v * 3 + 2]);
    }
    verts.set(tmp);
  };

  for (let it = 0; it < iterations; it++) {
    step(lambda);
    step(mu);
  }
}

/**
 * Computes authentic FreeSurfer-style sulcal depth / average convexity in [0, 1]
 * using multi-iteration Laplacian reference inflation:
 *   (smoothedPos - origPos) . normal > 0 => recessed sulcus valley (dark)
 *   (smoothedPos - origPos) . normal < 0 => protruding gyrus crown (bright)
 */
function computeSulcalShading(verts, normals, adj, iters = 16, gain = 5.5) {
  const nVerts = verts.length / 3;
  const smooth = new Float32Array(verts);
  const tmp = new Float32Array(verts.length);

  for (let it = 0; it < iters; it++) {
    for (let v = 0; v < nVerts; v++) {
      const nb = adj[v];
      const len = nb.length;
      if (len === 0) {
        tmp[v * 3] = smooth[v * 3];
        tmp[v * 3 + 1] = smooth[v * 3 + 1];
        tmp[v * 3 + 2] = smooth[v * 3 + 2];
        continue;
      }
      let sx = 0, sy = 0, sz = 0;
      for (let k = 0; k < len; k++) {
        const u = nb[k];
        sx += smooth[u * 3];
        sy += smooth[u * 3 + 1];
        sz += smooth[u * 3 + 2];
      }
      tmp[v * 3] = smooth[v * 3] + 0.55 * (sx / len - smooth[v * 3]);
      tmp[v * 3 + 1] = smooth[v * 3 + 1] + 0.55 * (sy / len - smooth[v * 3 + 1]);
      tmp[v * 3 + 2] = smooth[v * 3 + 2] + 0.55 * (sz / len - smooth[v * 3 + 2]);
    }
    smooth.set(tmp);
  }

  const sulcus = new Float32Array(nVerts);
  for (let v = 0; v < nVerts; v++) {
    const dx = smooth[v * 3] - verts[v * 3];
    const dy = smooth[v * 3 + 1] - verts[v * 3 + 1];
    const dz = smooth[v * 3 + 2] - verts[v * 3 + 2];
    const proj = dx * normals[v * 3] + dy * normals[v * 3 + 1] + dz * normals[v * 3 + 2];
    // Map proj via smooth sigmoid-like ramp: proj < 0 (gyrus) -> ~0.95, proj > 0 (sulcus) -> ~0.08
    const s = 0.58 - Math.tanh(proj * gain) * 0.52;
    sulcus[v] = Math.max(0.05, Math.min(1.0, s));
  }
  return sulcus;
}

function quantKey(x, y, z) {
  return `${Math.round(x * 2000)}_${Math.round(y * 2000)}_${Math.round(z * 2000)}`;
}

function main() {
  console.log('Step 1: Solving FreeSurfer -> MNI152 alignment from brainder landmarks...');
  const ccAnt = parseAsciiPly(path.join(SUBCORTICAL_DIR, 'CC_Anterior.ply'));
  const ccPost = parseAsciiPly(path.join(SUBCORTICAL_DIR, 'CC_Posterior.ply'));
  const cAnt = computeCentroid(ccAnt.verts);
  const cPost = computeCentroid(ccPost.verts);
  const pitch = Math.atan2(-(cAnt[2] - cPost[2]), cAnt[1] - cPost[1]);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);
  console.log(`  Corpus Callosum leveling pitch: ${(pitch * 180 / Math.PI).toFixed(2)} deg`);

  const rotatePitch = (x, y, z) => [x, y * cosP - z * sinP, y * sinP + z * cosP];

  // Scan all PLYs to find exact rotated FreeSurfer bounds
  const rotBounds = [
    [1e9, -1e9],
    [1e9, -1e9],
    [1e9, -1e9],
  ];
  const allPialFiles = fs.readdirSync(PIAL_DK_DIR).filter((f) => f.endsWith('.ply'));
  const allSubFiles = fs.readdirSync(SUBCORTICAL_DIR).filter((f) => f.endsWith('.ply'));

  const pialCache = new Map();
  for (const f of allPialFiles) {
    const parsed = parseAsciiPly(path.join(PIAL_DK_DIR, f));
    pialCache.set(f, parsed);
    const v = parsed.verts;
    for (let i = 0; i < v.length; i += 3) {
      const r = rotatePitch(v[i], v[i + 1], v[i + 2]);
      for (let k = 0; k < 3; k++) {
        if (r[k] < rotBounds[k][0]) rotBounds[k][0] = r[k];
        if (r[k] > rotBounds[k][1]) rotBounds[k][1] = r[k];
      }
    }
  }

  const subCache = new Map();
  for (const f of allSubFiles) {
    if (f.includes('Cerebellum-White-Matter')) continue;
    const parsed = parseAsciiPly(path.join(SUBCORTICAL_DIR, f));
    subCache.set(f, parsed);
    const v = parsed.verts;
    for (let i = 0; i < v.length; i += 3) {
      const r = rotatePitch(v[i], v[i + 1], v[i + 2]);
      for (let k = 0; k < 3; k++) {
        if (r[k] < rotBounds[k][0]) rotBounds[k][0] = r[k];
        if (r[k] > rotBounds[k][1]) rotBounds[k][1] = r[k];
      }
    }
  }

  const affineScale = [0, 1, 2].map(
    (k) => (MNI_TARGET_BOUNDS[k][1] - MNI_TARGET_BOUNDS[k][0]) / (rotBounds[k][1] - rotBounds[k][0])
  );
  const affineOffset = [0, 1, 2].map(
    (k) => MNI_TARGET_BOUNDS[k][0] - rotBounds[k][0] * affineScale[k]
  );
  console.log(
    `  Affine scale: [${affineScale.map((x) => x.toFixed(4)).join(', ')}], offset: [${affineOffset.map((x) => x.toFixed(2)).join(', ')}]`
  );

  // Transform FreeSurfer RAS -> MNI152 mm -> Three.js Scene coords
  const transformVertsToScene = (verts) => {
    const out = new Float32Array(verts.length);
    for (let i = 0; i < verts.length; i += 3) {
      const r = rotatePitch(verts[i], verts[i + 1], verts[i + 2]);
      const mx = r[0] * affineScale[0] + affineOffset[0];
      const my = r[1] * affineScale[1] + affineOffset[1];
      const mz = r[2] * affineScale[2] + affineOffset[2];
      out[i] = -mx * SCALE;
      out[i + 1] = (mz + MNI_Z_OFFSET) * SCALE;
      out[i + 2] = (my + MNI_Y_OFFSET) * SCALE;
    }
    return out;
  };

  // Parcel string table (index 0..N stored per-vertex as Uint8)
  const parcelTable = [];
  const parcelIndexMap = new Map();
  const getParcelId = (key) => {
    let id = parcelIndexMap.get(key);
    if (id !== undefined) return id;
    id = parcelTable.length;
    parcelTable.push(key);
    parcelIndexMap.set(key, id);
    return id;
  };

  const finalRegions = new Map();

  // ==================== Step 2: Process Cortical Hemispheres (pial_DK) ====================
  for (const hemi of ['lh', 'rh']) {
    const suffix = hemi === 'lh' ? 'l' : 'r';
    console.log(`\nStep 2 (${hemi}): Welding full hemisphere for seamless normals & sulcal depth...`);

    const hemiFiles = allPialFiles.filter((f) => f.startsWith(`${hemi}.pial.DK.`));
    const weldedMap = new Map();
    const weldedVerts = [];
    const weldedTris = [];
    const fileData = new Map();

    for (const f of hemiFiles) {
      const raw = pialCache.get(f);
      const sceneV = transformVertsToScene(raw.verts);
      const nV = sceneV.length / 3;
      const localToWelded = new Int32Array(nV);

      for (let v = 0; v < nV; v++) {
        const x = sceneV[v * 3];
        const y = sceneV[v * 3 + 1];
        const z = sceneV[v * 3 + 2];
        const key = quantKey(x, y, z);
        let wIdx = weldedMap.get(key);
        if (wIdx === undefined) {
          wIdx = weldedVerts.length / 3;
          weldedVerts.push(x, y, z);
          weldedMap.set(key, wIdx);
        }
        localToWelded[v] = wIdx;
      }

      const tris = new Uint32Array(raw.tris);
      for (let i = 0; i < tris.length; i += 3) {
        weldedTris.push(
          localToWelded[tris[i]],
          localToWelded[tris[i + 1]],
          localToWelded[tris[i + 2]]
        );
      }

      const parcelName = f.replace(`${hemi}.pial.DK.`, '').replace('.ply', '');
      fileData.set(parcelName, { sceneV, tris, localToWelded });
    }

    const wVertsArr = new Float32Array(weldedVerts);
    const wTrisArr = new Uint32Array(weldedTris);
    const hCenter = computeCentroid(wVertsArr);
    let outRatio = computeOutwardRatio(wVertsArr, wTrisArr, hCenter[0], hCenter[1], hCenter[2]);
    let didFlip = false;
    if (outRatio < 0.5) {
      flipWinding(wTrisArr);
      didFlip = true;
      outRatio = computeOutwardRatio(wVertsArr, wTrisArr, hCenter[0], hCenter[1], hCenter[2]);
    }
    console.log(
      `  Welded ${hemi}: ${wVertsArr.length / 3} unique verts, ${wTrisArr.length / 3} tris, outward=${(outRatio * 100).toFixed(1)}% (flipped=${didFlip})`
    );

    const wNormals = computeNormals(wVertsArr, wTrisArr);
    const wAdj = buildAdjacency(wVertsArr.length / 3, wTrisArr);
    const wSulcus = computeSulcalShading(wVertsArr, wNormals, wAdj, 16, 6.2);

    // Pack the 6 cortical lobe groups per hemisphere, preserving sharp parcel boundaries & global smooth normals
    for (const [lobe, parcels] of Object.entries(DK_LOBE_GROUPS)) {
      const regionId = `${lobe}_${suffix}`;
      let totalVerts = 0;
      let totalIdx = 0;
      for (const p of parcels) {
        const d = fileData.get(p);
        if (!d) throw new Error(`Missing DK parcel ${hemi}.${p}`);
        totalVerts += d.sceneV.length / 3;
        totalIdx += d.tris.length;
      }

      const positions = new Float32Array(totalVerts * 3);
      const normals = new Float32Array(totalVerts * 3);
      const sulcus = new Float32Array(totalVerts);
      const parcelIds = new Uint8Array(totalVerts);
      const indices = new Uint32Array(totalIdx);

      let vOff = 0;
      let iOff = 0;

      for (const p of parcels) {
        const d = fileData.get(p);
        const pid = getParcelId(`${hemi}_${p}`);
        const nV = d.sceneV.length / 3;

        for (let v = 0; v < nV; v++) {
          const wIdx = d.localToWelded[v];
          positions[(vOff + v) * 3] = d.sceneV[v * 3];
          positions[(vOff + v) * 3 + 1] = d.sceneV[v * 3 + 1];
          positions[(vOff + v) * 3 + 2] = d.sceneV[v * 3 + 2];

          normals[(vOff + v) * 3] = wNormals[wIdx * 3];
          normals[(vOff + v) * 3 + 1] = wNormals[wIdx * 3 + 1];
          normals[(vOff + v) * 3 + 2] = wNormals[wIdx * 3 + 2];

          sulcus[vOff + v] = wSulcus[wIdx];
          parcelIds[vOff + v] = pid;
        }

        const tris = d.tris;
        for (let i = 0; i < tris.length; i += 3) {
          if (didFlip) {
            indices[iOff + i] = tris[i] + vOff;
            indices[iOff + i + 1] = tris[i + 2] + vOff;
            indices[iOff + i + 2] = tris[i + 1] + vOff;
          } else {
            indices[iOff + i] = tris[i] + vOff;
            indices[iOff + i + 1] = tris[i + 1] + vOff;
            indices[iOff + i + 2] = tris[i + 2] + vOff;
          }
        }

        vOff += nV;
        iOff += tris.length;
      }

      finalRegions.set(regionId, { positions, normals, sulcus, parcelIds, indices });
    }
  }

  // ==================== Step 3: Process Subcortical & Posterior Fossa ====================
  console.log('\nStep 3: Processing real FreeSurfer subcortical, cerebellum, brainstem & ventricles...');
  for (const [regionId, parts] of Object.entries(SUBCORTICAL_GROUPS)) {
    const processedParts = [];
    let totalVerts = 0;
    let totalIdx = 0;

    for (const part of parts) {
      const raw = subCache.get(part.file);
      if (!raw) throw new Error(`Missing subcortical file ${part.file}`);
      const sceneV = transformVertsToScene(raw.verts);
      const tris = new Uint32Array(raw.tris);

      const center = computeCentroid(sceneV);
      if (computeOutwardRatio(sceneV, tris, center[0], center[1], center[2]) < 0.5) {
        flipWinding(tris);
      }

      // Gentle volume-preserving Taubin smoothing to remove 1mm voxel staircasing from FreeSurfer aseg surfaces
      const adj = buildAdjacency(sceneV.length / 3, tris);
      taubinSmooth(sceneV, adj, 2, 0.45, -0.47);
      const normals = computeNormals(sceneV, tris);
      const gain = regionId === 'cerebellum' ? 9.0 : 3.2;
      const iters = regionId === 'cerebellum' ? 10 : 6;
      const sulcus = computeSulcalShading(sceneV, normals, adj, iters, gain);

      processedParts.push({
        parcelId: getParcelId(part.parcel),
        positions: sceneV,
        normals,
        sulcus,
        indices: tris,
      });
      totalVerts += sceneV.length / 3;
      totalIdx += tris.length;
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const sulcus = new Float32Array(totalVerts);
    const parcelIds = new Uint8Array(totalVerts);
    const indices = new Uint32Array(totalIdx);

    let vOff = 0;
    let iOff = 0;
    for (const pp of processedParts) {
      const nV = pp.positions.length / 3;
      positions.set(pp.positions, vOff * 3);
      normals.set(pp.normals, vOff * 3);
      sulcus.set(pp.sulcus, vOff);
      parcelIds.fill(pp.parcelId, vOff, vOff + nV);
      for (let i = 0; i < pp.indices.length; i++) {
        indices[iOff + i] = pp.indices[i] + vOff;
      }
      vOff += nV;
      iOff += pp.indices.length;
    }

    finalRegions.set(regionId, { positions, normals, sulcus, parcelIds, indices });
  }

  // ==================== Step 4: Quantize, Pack & Gzip-Compress ====================
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const chunks = [];
  let byteCursor = 0;
  const manifestRegions = {};
  let grandVerts = 0;
  let grandTris = 0;

  console.log('\nRegion summary (21 real FreeSurfer structures):');
  console.log('ID              | Verts  | Tris    | Idx | Outward% | Centroid (x, y, z)');
  console.log('----------------|--------|---------|-----|----------|----------------------');

  const align4 = (n) => (4 - (n % 4)) % 4;

  for (const [id, data] of finalRegions.entries()) {
    const nV = data.positions.length / 3;
    const nIdx = data.indices.length;
    grandVerts += nV;
    grandTris += nIdx / 3;

    // Bounds & centroid
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
    let cx = 0, cy = 0, cz = 0;
    for (let v = 0; v < nV; v++) {
      const x = data.positions[v * 3];
      const y = data.positions[v * 3 + 1];
      const z = data.positions[v * 3 + 2];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      cx += x; cy += y; cz += z;
    }
    cx /= nV; cy /= nV; cz /= nV;

    const outPct = computeOutwardRatio(data.positions, data.indices, cx, cy, cz) * 100;

    // Quantize positions to Int16 relative to bounds (precision ~0.004 mm)
    const spanX = Math.max(1e-5, maxX - minX);
    const spanY = Math.max(1e-5, maxY - minY);
    const spanZ = Math.max(1e-5, maxZ - minZ);
    const posQ = new Int16Array(nV * 3);
    const normQ = new Int8Array(nV * 3);
    const sulcU8 = new Uint8Array(nV);

    for (let v = 0; v < nV; v++) {
      const nx = ((data.positions[v * 3] - minX) / spanX) * 2 - 1;
      const ny = ((data.positions[v * 3 + 1] - minY) / spanY) * 2 - 1;
      const nz = ((data.positions[v * 3 + 2] - minZ) / spanZ) * 2 - 1;
      posQ[v * 3] = Math.round(Math.max(-1, Math.min(1, nx)) * 32767);
      posQ[v * 3 + 1] = Math.round(Math.max(-1, Math.min(1, ny)) * 32767);
      posQ[v * 3 + 2] = Math.round(Math.max(-1, Math.min(1, nz)) * 32767);

      normQ[v * 3] = Math.round(Math.max(-1, Math.min(1, data.normals[v * 3])) * 127);
      normQ[v * 3 + 1] = Math.round(Math.max(-1, Math.min(1, data.normals[v * 3 + 1])) * 127);
      normQ[v * 3 + 2] = Math.round(Math.max(-1, Math.min(1, data.normals[v * 3 + 2])) * 127);

      sulcU8[v] = Math.round(Math.max(0, Math.min(1, data.sulcus[v])) * 255);
    }

    const useU16 = nV <= 65535;
    const idxTyped = useU16 ? new Uint16Array(data.indices) : new Uint32Array(data.indices);

    const posBuf = Buffer.from(posQ.buffer);
    const posPad = Buffer.alloc(align4(posBuf.length));
    const normBuf = Buffer.from(normQ.buffer);
    const normPad = Buffer.alloc(align4(normBuf.length));
    const sulcBuf = Buffer.from(sulcU8.buffer);
    const sulcPad = Buffer.alloc(align4(sulcBuf.length));
    const parcelBuf = Buffer.from(data.parcelIds.buffer);
    const parcelPad = Buffer.alloc(align4(parcelBuf.length));
    const idxBuf = Buffer.from(idxTyped.buffer);
    const idxPad = Buffer.alloc(align4(idxBuf.length));

    const posOffset = byteCursor; byteCursor += posBuf.length + posPad.length;
    const normOffset = byteCursor; byteCursor += normBuf.length + normPad.length;
    const sulcOffset = byteCursor; byteCursor += sulcBuf.length + sulcPad.length;
    const parcelOffset = byteCursor; byteCursor += parcelBuf.length + parcelPad.length;
    const idxOffset = byteCursor; byteCursor += idxBuf.length + idxPad.length;

    chunks.push(posBuf, posPad, normBuf, normPad, sulcBuf, sulcPad, parcelBuf, parcelPad, idxBuf, idxPad);

    manifestRegions[id] = {
      vertexCount: nV,
      indexCount: nIdx,
      indexType: useU16 ? 'u16' : 'u32',
      posOffset,
      normOffset,
      sulcOffset,
      parcelOffset,
      idxOffset,
      bounds: {
        min: [Number(minX.toFixed(4)), Number(minY.toFixed(4)), Number(minZ.toFixed(4))],
        max: [Number(maxX.toFixed(4)), Number(maxY.toFixed(4)), Number(maxZ.toFixed(4))],
      },
      centroid: [Number(cx.toFixed(3)), Number(cy.toFixed(3)), Number(cz.toFixed(3))],
    };

    console.log(
      `${id.padEnd(15)} | ${String(nV).padStart(6)} | ${String(nIdx / 3).padStart(7)} | ${useU16 ? 'u16' : 'u32'} | ${outPct.toFixed(1).padStart(7)}% | (${cx.toFixed(2).padStart(5)}, ${cy.toFixed(2).padStart(5)}, ${cz.toFixed(2).padStart(5)})`
    );
  }

  const rawBin = Buffer.concat(chunks);
  const gzBin = zlib.gzipSync(rawBin, { level: 6 });
  fs.writeFileSync(path.join(OUT_DIR, 'brainder_brain.zbin'), gzBin);

  const manifest = {
    source: 'FreeSurfer Brainder (pial_DK 68 areas + subcortical)',
    totalVertices: grandVerts,
    totalTriangles: grandTris,
    rawBytes: rawBin.length,
    compressedBytes: gzBin.length,
    meshFile: 'brainder_brain.zbin',
    parcels: parcelTable,
    regions: manifestRegions,
  };
  fs.writeFileSync(
    path.join(OUT_DIR, 'brainder_manifest.json'),
    JSON.stringify(manifest, null, 2)
  );

  console.log(
    `\nDone! Total: ${grandVerts.toLocaleString()} verts, ${grandTris.toLocaleString()} tris. Raw ${(rawBin.length / 1048576).toFixed(2)} MB -> brainder_brain.zbin ${(gzBin.length / 1048576).toFixed(2)} MB (${parcelTable.length} parcels).`
  );
}

main();
