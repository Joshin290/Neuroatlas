import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SRC_DIR = path.resolve('MNI_152-20260515T005738Z-3-001 (1)/MNI_152');
const OUT_DIR = path.resolve('public/mni');

// Verified NIfTI-1 dimensions & MNI RAS transform
const DIM_X = 182;
const DIM_Y = 218;
const DIM_Z = 182;
const VOX_OFFSET = 352;

// MNI mm -> Scene transform (+X = Left, +Y = Superior, +Z = Anterior)
const SCALE = 0.0245;
const MNI_Z_OFFSET = -8;
const MNI_Y_OFFSET = 16;

function mniToScene(mx, my, mz) {
  return [
    -mx * SCALE,
    (mz + MNI_Z_OFFSET) * SCALE,
    (my + MNI_Y_OFFSET) * SCALE,
  ];
}

function sceneToMni(sx, sy, sz) {
  return [
    -sx / SCALE,
    sz / SCALE - MNI_Y_OFFSET,
    sy / SCALE - MNI_Z_OFFSET,
  ];
}

function idx1mm(i, j, k) {
  return i + DIM_X * (j + DIM_Y * k);
}

function sampleTrilinear(vol, fi, fj, fk) {
  const i0 = Math.floor(fi);
  const j0 = Math.floor(fj);
  const k0 = Math.floor(fk);
  const i1 = i0 + 1;
  const j1 = j0 + 1;
  const k1 = k0 + 1;
  if (i0 < 0 || j0 < 0 || k0 < 0 || i1 >= DIM_X || j1 >= DIM_Y || k1 >= DIM_Z) return 0;

  const tx = fi - i0;
  const ty = fj - j0;
  const tz = fk - k0;

  const c000 = vol[idx1mm(i0, j0, k0)];
  const c100 = vol[idx1mm(i1, j0, k0)];
  const c010 = vol[idx1mm(i0, j1, k0)];
  const c110 = vol[idx1mm(i1, j1, k0)];
  const c001 = vol[idx1mm(i0, j0, k1)];
  const c101 = vol[idx1mm(i1, j0, k1)];
  const c011 = vol[idx1mm(i0, j1, k1)];
  const c111 = vol[idx1mm(i1, j1, k1)];

  const c00 = c000 + (c100 - c000) * tx;
  const c10 = c010 + (c110 - c010) * tx;
  const c01 = c001 + (c101 - c001) * tx;
  const c11 = c011 + (c111 - c011) * tx;

  const c0 = c00 + (c10 - c00) * ty;
  const c1 = c01 + (c11 - c01) * ty;

  return c0 + (c1 - c0) * tz;
}

function separableBlur3D(field, nx, ny, nz) {
  const tmp1 = new Float32Array(field.length);
  const tmp2 = new Float32Array(field.length);
  const w0 = 0.2, w1 = 0.6, w2 = 0.2;
  const at = (x, y, z) => x + nx * (y + ny * z);

  // X pass
  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const xm = x > 0 ? x - 1 : 0;
        const xp = x < nx - 1 ? x + 1 : nx - 1;
        tmp1[at(x, y, z)] =
          w0 * field[at(xm, y, z)] + w1 * field[at(x, y, z)] + w2 * field[at(xp, y, z)];
      }
    }
  }
  // Y pass
  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      const ym = y > 0 ? y - 1 : 0;
      const yp = y < ny - 1 ? y + 1 : ny - 1;
      for (let x = 0; x < nx; x++) {
        tmp2[at(x, y, z)] =
          w0 * tmp1[at(x, ym, z)] + w1 * tmp1[at(x, y, z)] + w2 * tmp1[at(x, yp, z)];
      }
    }
  }
  // Z pass
  const out = new Float32Array(field.length);
  for (let z = 0; z < nz; z++) {
    const zm = z > 0 ? z - 1 : 0;
    const zp = z < nz - 1 ? z + 1 : nz - 1;
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        out[at(x, y, z)] =
          w0 * tmp2[at(x, y, zm)] + w1 * tmp2[at(x, y, z)] + w2 * tmp2[at(x, y, zp)];
      }
    }
  }
  return out;
}

/**
 * Flood-fills exterior air (< iso) starting from the 6 faces of the grid.
 * Any interior pocket (< iso) unreachable from outside (like lateral ventricles)
 * is filled above iso so Surface Nets extracts only the outer pial envelope.
 */
function fillInteriorCavities(field, nx, ny, nz, iso) {
  const total = nx * ny * nz;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const at = (x, y, z) => x + nx * (y + ny * z);
  const push = (idx) => {
    if (!visited[idx] && field[idx] < iso) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      push(at(0, y, z));
      push(at(nx - 1, y, z));
    }
  }
  for (let z = 0; z < nz; z++) {
    for (let x = 0; x < nx; x++) {
      push(at(x, 0, z));
      push(at(x, ny - 1, z));
    }
  }
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      push(at(x, y, 0));
      push(at(x, y, nz - 1));
    }
  }

  const strideY = nx;
  const strideZ = nx * ny;
  while (head < tail) {
    const idx = queue[head++];
    const z = Math.floor(idx / strideZ);
    const rem = idx - z * strideZ;
    const y = Math.floor(rem / strideY);
    const x = rem - y * strideY;

    if (x > 0) push(idx - 1);
    if (x < nx - 1) push(idx + 1);
    if (y > 0) push(idx - strideY);
    if (y < ny - 1) push(idx + strideY);
    if (z > 0) push(idx - strideZ);
    if (z < nz - 1) push(idx + strideZ);
  }

  let filledCount = 0;
  for (let i = 0; i < total; i++) {
    if (field[i] < iso && !visited[i]) {
      field[i] = iso + 800;
      filledCount++;
    }
  }
  return filledCount;
}

/**
 * Naive Surface Nets isosurface extraction.
 * Returns indexed mesh in grid coordinates (verts: Float32Array, tris: Uint32Array).
 */
function surfaceNets(field, nx, ny, nz, iso) {
  const CUBE_EDGES = [
    [0, 1], [1, 3], [3, 2], [2, 0],
    [4, 5], [5, 7], [7, 6], [6, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const CORNER_OFFSETS = [
    [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
    [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
  ];

  const at = (x, y, z) => x + nx * (y + ny * z);
  const cellVert = new Int32Array(nx * ny * nz).fill(-1);
  const verts = [];
  const corners = new Float32Array(8);

  // 1) Create one vertex per sign-changing cell
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const [dx, dy, dz] = CORNER_OFFSETS[c];
          const val = field[at(x + dx, y + dy, z + dz)];
          corners[c] = val;
          if (val >= iso) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;

        let sx = 0, sy = 0, sz = 0, count = 0;
        for (let e = 0; e < 12; e++) {
          const [a, b] = CUBE_EDGES[e];
          const va = corners[a] - iso;
          const vb = corners[b] - iso;
          if ((va >= 0) === (vb >= 0)) continue;
          const t = va / (va - vb);
          const ca = CORNER_OFFSETS[a];
          const cb = CORNER_OFFSETS[b];
          sx += ca[0] + (cb[0] - ca[0]) * t;
          sy += ca[1] + (cb[1] - ca[1]) * t;
          sz += ca[2] + (cb[2] - ca[2]) * t;
          count++;
        }

        if (count > 0) {
          const vid = verts.length / 3;
          verts.push(x + sx / count, y + sy / count, z + sz / count);
          cellVert[at(x, y, z)] = vid;
        }
      }
    }
  }

  // 2) Create one quad (2 triangles) per sign-changing grid edge
  const tris = [];
  const emitQuad = (v0, v1, v2, v3, flip) => {
    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return;
    if (flip) {
      tris.push(v0, v1, v2, v0, v2, v3);
    } else {
      tris.push(v0, v2, v1, v0, v3, v2);
    }
  };

  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const s0 = field[at(x, y, z)] >= iso;

        // Edge along +X: shared by cells (x, y-1, z-1), (x, y, z-1), (x, y, z), (x, y-1, z)
        if (x < nx - 1 && (field[at(x + 1, y, z)] >= iso) !== s0) {
          emitQuad(
            cellVert[at(x, y - 1, z - 1)],
            cellVert[at(x, y, z - 1)],
            cellVert[at(x, y, z)],
            cellVert[at(x, y - 1, z)],
            !s0
          );
        }
        // Edge along +Y: shared by cells (x-1, y, z-1), (x-1, y, z), (x, y, z), (x, y, z-1)
        if (y < ny - 1 && (field[at(x, y + 1, z)] >= iso) !== s0) {
          emitQuad(
            cellVert[at(x - 1, y, z - 1)],
            cellVert[at(x - 1, y, z)],
            cellVert[at(x, y, z)],
            cellVert[at(x, y, z - 1)],
            !s0
          );
        }
        // Edge along +Z: shared by cells (x-1, y-1, z), (x, y-1, z), (x, y, z), (x-1, y, z)
        if (z < nz - 1 && (field[at(x, y, z + 1)] >= iso) !== s0) {
          emitQuad(
            cellVert[at(x - 1, y - 1, z)],
            cellVert[at(x, y - 1, z)],
            cellVert[at(x, y, z)],
            cellVert[at(x - 1, y, z)],
            !s0
          );
        }
      }
    }
  }

  return {
    verts: new Float32Array(verts),
    tris: new Uint32Array(tris),
  };
}

/**
 * Taubin smoothing (volume-preserving) on an indexed triangle mesh.
 */
function taubinSmooth(verts, tris, iterations = 4, lambda = 0.5, mu = -0.53) {
  const nVerts = verts.length / 3;
  // Build unique neighbor adjacency using CSR-like arrays
  const adjSets = Array.from({ length: nVerts }, () => new Set());
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i], b = tris[i + 1], c = tris[i + 2];
    adjSets[a].add(b); adjSets[a].add(c);
    adjSets[b].add(a); adjSets[b].add(c);
    adjSets[c].add(a); adjSets[c].add(b);
  }
  const adj = adjSets.map((s) => Int32Array.from(s));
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
      const ax = sx / len - verts[v * 3];
      const ay = sy / len - verts[v * 3 + 1];
      const az = sz / len - verts[v * 3 + 2];
      tmp[v * 3] = verts[v * 3] + factor * ax;
      tmp[v * 3 + 1] = verts[v * 3 + 1] + factor * ay;
      tmp[v * 3 + 2] = verts[v * 3 + 2] + factor * az;
    }
    verts.set(tmp);
  };

  for (let it = 0; it < iterations; it++) {
    step(lambda);
    step(mu);
  }
  return adj;
}

/**
 * Computes inward distance (mm) from the outer brain mask envelope using 2-pass Chamfer 3-4-5 EDT.
 */
function computeInwardMaskDistance(mask) {
  const total = DIM_X * DIM_Y * DIM_Z;
  const INF = 1e6;
  const dist = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    dist[i] = mask[i] > 0 ? INF : 0;
  }

  // Forward pass (1, sqrt(2), sqrt(3))
  for (let k = 0; k < DIM_Z; k++) {
    for (let j = 0; j < DIM_Y; j++) {
      for (let i = 0; i < DIM_X; i++) {
        const idx = idx1mm(i, j, k);
        let d = dist[idx];
        if (d === 0) continue;
        if (i > 0) d = Math.min(d, dist[idx - 1] + 1);
        if (j > 0) d = Math.min(d, dist[idx - DIM_X] + 1);
        if (k > 0) d = Math.min(d, dist[idx - DIM_X * DIM_Y] + 1);
        if (i > 0 && j > 0) d = Math.min(d, dist[idx - 1 - DIM_X] + 1.414);
        if (i < DIM_X - 1 && j > 0) d = Math.min(d, dist[idx + 1 - DIM_X] + 1.414);
        if (i > 0 && k > 0) d = Math.min(d, dist[idx - 1 - DIM_X * DIM_Y] + 1.414);
        if (i < DIM_X - 1 && k > 0) d = Math.min(d, dist[idx + 1 - DIM_X * DIM_Y] + 1.414);
        if (j > 0 && k > 0) d = Math.min(d, dist[idx - DIM_X - DIM_X * DIM_Y] + 1.414);
        if (j < DIM_Y - 1 && k > 0) d = Math.min(d, dist[idx + DIM_X - DIM_X * DIM_Y] + 1.414);
        dist[idx] = d;
      }
    }
  }

  // Backward pass
  for (let k = DIM_Z - 1; k >= 0; k--) {
    for (let j = DIM_Y - 1; j >= 0; j--) {
      for (let i = DIM_X - 1; i >= 0; i--) {
        const idx = idx1mm(i, j, k);
        let d = dist[idx];
        if (d === 0) continue;
        if (i < DIM_X - 1) d = Math.min(d, dist[idx + 1] + 1);
        if (j < DIM_Y - 1) d = Math.min(d, dist[idx + DIM_X] + 1);
        if (k < DIM_Z - 1) d = Math.min(d, dist[idx + DIM_X * DIM_Y] + 1);
        if (i < DIM_X - 1 && j < DIM_Y - 1) d = Math.min(d, dist[idx + 1 + DIM_X] + 1.414);
        if (i > 0 && j < DIM_Y - 1) d = Math.min(d, dist[idx - 1 + DIM_X] + 1.414);
        if (i < DIM_X - 1 && k < DIM_Z - 1) d = Math.min(d, dist[idx + 1 + DIM_X * DIM_Y] + 1.414);
        if (i > 0 && k < DIM_Z - 1) d = Math.min(d, dist[idx - 1 + DIM_X * DIM_Y] + 1.414);
        if (j < DIM_Y - 1 && k < DIM_Z - 1) d = Math.min(d, dist[idx + DIM_X + DIM_X * DIM_Y] + 1.414);
        if (j > 0 && k < DIM_Z - 1) d = Math.min(d, dist[idx - DIM_X + DIM_X * DIM_Y] + 1.414);
        dist[idx] = d;
      }
    }
  }
  return dist;
}

/**
 * Classifies an MNI coordinate (mm) into one of the 10 selectable anatomical regions.
 */
function classifyMniRegion(mx, my, mz) {
  // Brainstem: midline inferior column (midbrain + pons + medulla)
  if (mz < -12 && Math.abs(mx) < 18 && my < -8 && my > -42 - Math.max(0, (-34 - mz) * 0.12)) {
    return 'brainstem';
  }

  // Cerebellum: posterior inferior bilobed structure beneath the tentorium cerebelli
  const tentoriumZ = -6 - 0.24 * Math.max(0, -36 - my);
  if (my < -33 && Math.abs(mx) < 58 && mz < tentoriumZ) {
    return 'cerebellum';
  }

  // Cerebral hemispheres
  const suffix = mx < 0 ? 'l' : 'r';

  // Occipital lobe (parieto-occipital sulcus)
  if (my < -65 - 0.22 * mz) {
    return `occipital_${suffix}`;
  }

  // Temporal lobe (inferior to Sylvian fissure with anterior orbital drop)
  const sylvianZ = -5 - 0.42 * my - 0.045 * Math.pow(Math.max(0, my - 6), 2);
  if (mz < sylvianZ) {
    return `temporal_${suffix}`;
  }

  // Frontal vs Parietal (Central sulcus)
  if (my >= -4 - 0.36 * mz) {
    return `frontal_${suffix}`;
  }
  return `parietal_${suffix}`;
}

/**
 * Filters a region's triangle list to discard tiny disconnected specks (< minTris).
 */
function removeTinyComponents(triList, minTris = 150) {
  const nTris = triList.length / 3;
  if (nTris === 0) return triList;

  // Map vertex -> list of triangle indices
  const vToT = new Map();
  for (let t = 0; t < nTris; t++) {
    for (let k = 0; k < 3; k++) {
      const v = triList[t * 3 + k];
      let arr = vToT.get(v);
      if (!arr) {
        arr = [];
        vToT.set(v, arr);
      }
      arr.push(t);
    }
  }

  const visited = new Uint8Array(nTris);
  const keepTris = [];

  for (let t = 0; t < nTris; t++) {
    if (visited[t]) continue;
    const comp = [];
    const stack = [t];
    visited[t] = 1;
    while (stack.length > 0) {
      const cur = stack.pop();
      comp.push(cur);
      for (let k = 0; k < 3; k++) {
        const v = triList[cur * 3 + k];
        const neighbors = vToT.get(v);
        if (!neighbors) continue;
        for (let n = 0; n < neighbors.length; n++) {
          const nt = neighbors[n];
          if (!visited[nt]) {
            visited[nt] = 1;
            stack.push(nt);
          }
        }
      }
    }
    if (comp.length >= minTris) {
      for (const ct of comp) {
        keepTris.push(triList[ct * 3], triList[ct * 3 + 1], triList[ct * 3 + 2]);
      }
    }
  }

  return keepTris.length > 0 ? keepTris : triList;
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

function main() {
  console.log('Reading MNI152_T1_1mm_brain.nii.gz and mask...');
  const brainGz = fs.readFileSync(path.join(SRC_DIR, 'MNI152_T1_1mm_brain.nii.gz'));
  const maskGz = fs.readFileSync(path.join(SRC_DIR, 'MNI152_T1_1mm_brain_mask.nii.gz'));
  const brainBuf = zlib.gunzipSync(brainGz);
  const maskBuf = zlib.gunzipSync(maskGz);

  const brainVol = new Int16Array(brainBuf.buffer, brainBuf.byteOffset + VOX_OFFSET, DIM_X * DIM_Y * DIM_Z);
  const maskVol = new Uint8Array(maskBuf.buffer, maskBuf.byteOffset + VOX_OFFSET, DIM_X * DIM_Y * DIM_Z);

  fs.mkdirSync(OUT_DIR, { recursive: true });

  // ==================== 1) Build 2x Downsampled T1 MRI Volume ====================
  console.log('Building 91x109x91 MRI T1 volume...');
  const vdx = DIM_X / 2; // 91
  const vdy = DIM_Y / 2; // 109
  const vdz = DIM_Z / 2; // 91
  const volOut = new Uint8Array(vdx * vdy * vdz);

  const LOW_INT = 2200;
  const HIGH_INT = 8100;
  for (let k = 0; k < vdz; k++) {
    for (let j = 0; j < vdy; j++) {
      for (let i = 0; i < vdx; i++) {
        let sum = 0;
        let maskCount = 0;
        for (let dk = 0; dk < 2; dk++) {
          for (let dj = 0; dj < 2; dj++) {
            for (let di = 0; di < 2; di++) {
              const id = idx1mm(i * 2 + di, j * 2 + dj, k * 2 + dk);
              if (maskVol[id] > 0) maskCount++;
              sum += brainVol[id];
            }
          }
        }
        const avg = sum / 8;
        let val = 0;
        if (maskCount >= 2 && avg > 400) {
          const t = Math.max(0, Math.min(1, (avg - LOW_INT) / (HIGH_INT - LOW_INT)));
          val = Math.round(18 + t * 237);
        }
        volOut[i + vdx * (j + vdy * k)] = val;
      }
    }
  }
  fs.writeFileSync(path.join(OUT_DIR, 'mni152_volume.bin'), volOut);
  console.log(`  Wrote mni152_volume.bin (${(volOut.byteLength / 1024).toFixed(1)} KB)`);

  // ==================== 2) Resample Isotropic Field & Blur ====================
  const STEP = 1.5;
  const I0 = 14, I1 = 167;
  const J0 = 16, J1 = 204;
  const K0 = 0, K1 = 158;

  const nx = Math.ceil((I1 - I0) / STEP) + 1;
  const ny = Math.ceil((J1 - J0) / STEP) + 1;
  const nz = Math.ceil((K1 - K0) / STEP) + 1;
  console.log(`Sampling ${nx}x${ny}x${nz} grid at ${STEP}mm spacing...`);

  const rawField = new Float32Array(nx * ny * nz);
  for (let z = 0; z < nz; z++) {
    const fk = K0 + z * STEP;
    for (let y = 0; y < ny; y++) {
      const fj = J0 + y * STEP;
      for (let x = 0; x < nx; x++) {
        const fi = I0 + x * STEP;
        const val = sampleTrilinear(brainVol, fi, fj, fk);
        const mVal = sampleTrilinear(maskVol, fi, fj, fk);
        rawField[x + nx * (y + ny * z)] = mVal > 0.25 ? val : 0;
      }
    }
  }

  const field = separableBlur3D(rawField, nx, ny, nz);
  const ISO = 4850;
  const filled = fillInteriorCavities(field, nx, ny, nz, ISO);
  console.log(`  Flood-filled ${filled} internal cavity voxels (ventricles).`);

  // ==================== 3) Extract Surface Nets Mesh ====================
  console.log(`Running Naive Surface Nets at ISO=${ISO}...`);
  const { verts: gridVerts, tris: rawTris } = surfaceNets(field, nx, ny, nz, ISO);
  const nVerts = gridVerts.length / 3;
  console.log(`  Raw mesh: ${nVerts} verts, ${rawTris.length / 3} tris`);

  // Transform grid vertices -> Scene space
  const sceneVerts = new Float32Array(nVerts * 3);
  for (let v = 0; v < nVerts; v++) {
    const fi = I0 + gridVerts[v * 3] * STEP;
    const fj = J0 + gridVerts[v * 3 + 1] * STEP;
    const fk = K0 + gridVerts[v * 3 + 2] * STEP;
    const mx = 90 - fi;
    const my = fj - 126;
    const mz = fk - 72;
    const [sx, sy, sz] = mniToScene(mx, my, mz);
    sceneVerts[v * 3] = sx;
    sceneVerts[v * 3 + 1] = sy;
    sceneVerts[v * 3 + 2] = sz;
  }

  // Verify and orient triangle winding outward
  const outwardBefore = computeOutwardRatio(sceneVerts, rawTris, 0, 0, 0);
  const orientedTris = new Uint32Array(rawTris.length);
  if (outwardBefore < 0.5) {
    for (let i = 0; i < rawTris.length; i += 3) {
      orientedTris[i] = rawTris[i];
      orientedTris[i + 1] = rawTris[i + 2];
      orientedTris[i + 2] = rawTris[i + 1];
    }
  } else {
    orientedTris.set(rawTris);
  }
  const outwardAfter = computeOutwardRatio(sceneVerts, orientedTris, 0, 0, 0);
  console.log(`  Outward normal ratio: ${(outwardBefore * 100).toFixed(1)}% -> ${(outwardAfter * 100).toFixed(1)}%`);

  // ==================== 4) Taubin Smoothing ====================
  console.log('Applying Taubin volume-preserving smoothing (4 iters)...');
  const adj = taubinSmooth(sceneVerts, orientedTris, 4, 0.5, -0.53);
  const globalNormals = computeNormals(sceneVerts, orientedTris);

  // ==================== 5) Compute Real Sulcal Depth ====================
  console.log('Computing 3D Chamfer distance transform for sulcal depth...');
  const maskDist = computeInwardMaskDistance(maskVol);
  const sulcusValues = new Float32Array(nVerts);

  for (let v = 0; v < nVerts; v++) {
    const sx = sceneVerts[v * 3];
    const sy = sceneVerts[v * 3 + 1];
    const sz = sceneVerts[v * 3 + 2];
    const [mx, my, mz] = sceneToMni(sx, sy, sz);
    const fi = 90 - mx;
    const fj = my + 126;
    const fk = mz + 72;

    // Inward distance in mm from outer brain mask envelope
    const depthMm = sampleTrilinear(maskDist, fi, fj, fk);

    // Local mean curvature proxy: projection of (neighborMean - v) onto vertex normal
    const nb = adj[v];
    let curvTerm = 0;
    if (nb.length > 0) {
      let ax = 0, ay = 0, az = 0;
      for (let k = 0; k < nb.length; k++) {
        const u = nb[k];
        ax += sceneVerts[u * 3];
        ay += sceneVerts[u * 3 + 1];
        az += sceneVerts[u * 3 + 2];
      }
      const dx = ax / nb.length - sx;
      const dy = ay / nb.length - sy;
      const dz = az / nb.length - sz;
      const dot = dx * globalNormals[v * 3] + dy * globalNormals[v * 3 + 1] + dz * globalNormals[v * 3 + 2];
      // dot < 0 means vertex protrudes outward (gyrus crest); dot > 0 means recessed valley (sulcus)
      curvTerm = dot * 16.0;
    }

    // Combine distance (0..12mm) + curvature so deep sulci are dark (0.05..0.35) and gyri are bright (0.85..1.0)
    const depthFactor = 1.0 - Math.max(0, Math.min(1, (depthMm - 0.8) / 9.5));
    const combined = depthFactor * 0.72 + (0.65 - curvTerm) * 0.28;
    sulcusValues[v] = Math.max(0.05, Math.min(1.0, combined));
  }

  // ==================== 6) Segment into 10 Regions & Cap Open Boundaries ====================
  console.log('Segmenting into 10 anatomical MNI152 regions...');
  const regionNames = [
    'frontal_l', 'frontal_r',
    'parietal_l', 'parietal_r',
    'temporal_l', 'temporal_r',
    'occipital_l', 'occipital_r',
    'cerebellum', 'brainstem',
  ];
  const regionTriBuckets = new Map(regionNames.map((n) => [n, []]));

  for (let i = 0; i < orientedTris.length; i += 3) {
    const a = orientedTris[i];
    const b = orientedTris[i + 1];
    const c = orientedTris[i + 2];
    const cx = (sceneVerts[a * 3] + sceneVerts[b * 3] + sceneVerts[c * 3]) / 3;
    const cy = (sceneVerts[a * 3 + 1] + sceneVerts[b * 3 + 1] + sceneVerts[c * 3 + 1]) / 3;
    const cz = (sceneVerts[a * 3 + 2] + sceneVerts[b * 3 + 2] + sceneVerts[c * 3 + 2]) / 3;
    const [mx, my, mz] = sceneToMni(cx, cy, cz);
    const region = classifyMniRegion(mx, my, mz);
    regionTriBuckets.get(region).push(a, b, c);
  }

  const binChunks = [];
  let byteCursor = 0;
  const manifestRegions = {};

  console.log('\nRegion summary:');
  console.log('ID             | Verts  | Tris   | Outward% | Centroid (scene x, y, z)      | Bounds X / Y / Z');
  console.log('---------------|--------|--------|----------|-------------------------------|------------------------------');

  for (const rName of regionNames) {
    const cleaned = removeTinyComponents(regionTriBuckets.get(rName), 150);

    // Remap global vertex indices to local indices
    const globalToLocal = new Map();
    const localVerts = [];
    const localSulcus = [];
    const localTris = [];
    const edgeCount = new Map();

    const getLocal = (gv) => {
      let lv = globalToLocal.get(gv);
      if (lv !== undefined) return lv;
      lv = localVerts.length / 3;
      localVerts.push(sceneVerts[gv * 3], sceneVerts[gv * 3 + 1], sceneVerts[gv * 3 + 2]);
      localSulcus.push(sulcusValues[gv]);
      globalToLocal.set(gv, lv);
      return lv;
    };

    for (let i = 0; i < cleaned.length; i += 3) {
      const a = getLocal(cleaned[i]);
      const b = getLocal(cleaned[i + 1]);
      const c = getLocal(cleaned[i + 2]);
      localTris.push(a, b, c);

      const edges = [[a, b], [b, c], [c, a]];
      for (const [u, v] of edges) {
        const key = u < v ? `${u}_${v}` : `${v}_${u}`;
        const rec = edgeCount.get(key);
        if (rec) rec.count++;
        else edgeCount.set(key, { u, v, count: 1 });
      }
    }

    const baseVertCount = localVerts.length / 3;

    // Collect boundary edges & compute region centroid
    const boundaryEdges = [];
    let sumX = 0, sumY = 0, sumZ = 0;
    for (const rec of edgeCount.values()) {
      if (rec.count === 1) {
        boundaryEdges.push([rec.u, rec.v]);
        sumX += localVerts[rec.u * 3];
        sumY += localVerts[rec.u * 3 + 1];
        sumZ += localVerts[rec.u * 3 + 2];
      }
    }

    // Use the exact real MNI152 cortical shell (DoubleSide in Three.js) without a
    // single-centroid triangle fan, which would otherwise bridge across concave fissures
    // (Sylvian/interhemispheric) with stretched triangles.
    const totalVertCount = baseVertCount;
    const posArr = new Float32Array(totalVertCount * 3);
    const sulcArr = new Uint8Array(totalVertCount);
    const intArr = new Uint8Array(totalVertCount);

    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
    let cX = 0, cY = 0, cZ = 0;

    for (let v = 0; v < baseVertCount; v++) {
      const x = localVerts[v * 3];
      const y = localVerts[v * 3 + 1];
      const z = localVerts[v * 3 + 2];
      posArr[v * 3] = x;
      posArr[v * 3 + 1] = y;
      posArr[v * 3 + 2] = z;
      sulcArr[v] = Math.round(localSulcus[v] * 255);
      intArr[v] = 0;

      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      cX += x; cY += y; cZ += z;
    }
    if (baseVertCount > 0) {
      cX /= baseVertCount;
      cY /= baseVertCount;
      cZ /= baseVertCount;
    }

    const idxArr = new Uint32Array(localTris.length);
    idxArr.set(localTris, 0);

    const normArr = computeNormals(posArr, idxArr);
    const outPct = computeOutwardRatio(posArr, localTris, cX, cY, cZ) * 100;

    // Align every chunk to 4-byte boundary for clean TypedArray views
    const alignPad = (len) => (4 - (len % 4)) % 4;
    const posBuf = Buffer.from(posArr.buffer);
    const normBuf = Buffer.from(normArr.buffer);
    const sulcBuf = Buffer.from(sulcArr.buffer);
    const sulcPad = Buffer.alloc(alignPad(sulcBuf.length));
    const intBuf = Buffer.from(intArr.buffer);
    const intPad = Buffer.alloc(alignPad(intBuf.length));
    const idxBuf = Buffer.from(idxArr.buffer);

    const posOffset = byteCursor; byteCursor += posBuf.length;
    const normOffset = byteCursor; byteCursor += normBuf.length;
    const sulcOffset = byteCursor; byteCursor += sulcBuf.length + sulcPad.length;
    const intOffset = byteCursor; byteCursor += intBuf.length + intPad.length;
    const idxOffset = byteCursor; byteCursor += idxBuf.length;

    binChunks.push(posBuf, normBuf, sulcBuf, sulcPad, intBuf, intPad, idxBuf);

    manifestRegions[rName] = {
      vertexCount: totalVertCount,
      indexCount: idxArr.length,
      posOffset,
      normOffset,
      sulcOffset,
      intOffset,
      idxOffset,
      centroid: [
        Number(cX.toFixed(3)),
        Number(cY.toFixed(3)),
        Number(cZ.toFixed(3)),
      ],
      bounds: {
        min: [Number(minX.toFixed(3)), Number(minY.toFixed(3)), Number(minZ.toFixed(3))],
        max: [Number(maxX.toFixed(3)), Number(maxY.toFixed(3)), Number(maxZ.toFixed(3))],
      },
    };

    console.log(
      `${rName.padEnd(14)} | ${String(totalVertCount).padStart(6)} | ${String(idxArr.length / 3).padStart(6)} | ${outPct.toFixed(1).padStart(7)}% | (${cX.toFixed(2).padStart(5)}, ${cY.toFixed(2).padStart(5)}, ${cZ.toFixed(2).padStart(5)})       | [${minX.toFixed(2)},${maxX.toFixed(2)}] [${minY.toFixed(2)},${maxY.toFixed(2)}] [${minZ.toFixed(2)},${maxZ.toFixed(2)}]`
    );
  }

  const fullBin = Buffer.concat(binChunks);
  fs.writeFileSync(path.join(OUT_DIR, 'mni152_brain.bin'), fullBin);

  const manifest = {
    source: 'MNI152_T1_1mm_brain.nii.gz',
    scale: SCALE,
    mniZOffset: MNI_Z_OFFSET,
    mniYOffset: MNI_Y_OFFSET,
    volume: {
      dims: [vdx, vdy, vdz],
      voxelSizeMm: 2,
      mniOrigin: [90, -126, -72], // i=0 -> +90, j=0 -> -126, k=0 -> -72
      file: 'mni152_volume.bin',
    },
    meshFile: 'mni152_brain.bin',
    totalBytes: fullBin.length,
    regions: manifestRegions,
  };
  fs.writeFileSync(
    path.join(OUT_DIR, 'mni152_manifest.json'),
    JSON.stringify(manifest, null, 2)
  );

  const totalMB = (fullBin.length + volOut.byteLength) / (1024 * 1024);
  console.log(`\nDone! Wrote mni152_brain.bin (${(fullBin.length / (1024 * 1024)).toFixed(2)} MB) + manifest. Total public/mni: ${totalMB.toFixed(2)} MB`);
}

main();
