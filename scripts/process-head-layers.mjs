import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const MNI_DIR = path.resolve('MNI_152-20260515T005738Z-3-001 (1)/MNI_152');
const ZANATOMY_EXTRACTED_DIR = path.resolve('Z-Anatomy/_extracted');
const OUT_LAYERS_DIR = path.resolve('public/layers');
const OUT_MNI_DIR = path.resolve('public/mni');

/**
 * Load a Blender-extracted Z-Anatomy binary mesh (.raw: u32 nV, u32 nI, f32[nV*3] pos, u32[nI] idx, u8[nV] pid)
 * and compute smooth area-weighted normals + local crevice AO + airbrushed anatomical vertex colors.
 */
function loadZAnatomyRaw(filename) {
  const fullPath = path.join(ZANATOMY_EXTRACTED_DIR, filename);
  const buf = fs.readFileSync(fullPath);
  const nV = buf.readUInt32LE(0);
  const nI = buf.readUInt32LE(4);
  const posOff = 8;
  const idxOff = posOff + nV * 3 * 4;
  const pidOff = idxOff + nI * 4;

  const positions = new Float32Array(nV * 3);
  for (let i = 0; i < nV * 3; i++) positions[i] = buf.readFloatLE(posOff + i * 4);
  const tris = new Uint32Array(nI);
  for (let i = 0; i < nI; i++) tris[i] = buf.readUInt32LE(idxOff + i * 4);
  const pids = new Uint8Array(nV);
  for (let i = 0; i < nV; i++) pids[i] = buf[pidOff + i];

  const normals = computeNormals(positions, tris);

  // Build vertex adjacency once for smooth curvature AO & color airbrushing
  const adj = Array.from({ length: nV }, () => []);
  for (let t = 0; t < nI; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2];
    adj[a].push(b, c);
    adj[b].push(a, c);
    adj[c].push(a, b);
  }

  // Local mean-curvature cavity AO: concave crevices (ear concha, nostrils, sutures, orbits, lip groove)
  // have neighbor-centroid displaced OUTWARD along normal -> dot(avgN - p, n) > 0 -> darken gently
  let ao = new Float32Array(nV);
  for (let v = 0; v < nV; v++) {
    const nb = adj[v];
    if (nb.length === 0) { ao[v] = 1.0; continue; }
    let ax = 0, ay = 0, az = 0;
    for (let k = 0; k < nb.length; k++) {
      const u = nb[k];
      ax += positions[u * 3]; ay += positions[u * 3 + 1]; az += positions[u * 3 + 2];
    }
    const inv = 1 / nb.length;
    const dx = ax * inv - positions[v * 3];
    const dy = ay * inv - positions[v * 3 + 1];
    const dz = az * inv - positions[v * 3 + 2];
    const concav = dx * normals[v * 3] + dy * normals[v * 3 + 1] + dz * normals[v * 3 + 2];
    // Positive concav = valley/crevice; negative = ridge/crest
    const shade = 1.0 - Math.max(-0.08, Math.min(0.32, concav * 5.2));
    ao[v] = Math.max(0.68, Math.min(1.06, shade));
  }
  // Smooth AO 2 passes for clean organic shading
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(nV);
    for (let v = 0; v < nV; v++) {
      const nb = adj[v];
      if (nb.length === 0) { next[v] = ao[v]; continue; }
      let s = ao[v] * 2;
      for (let k = 0; k < nb.length; k++) s += ao[nb[k]];
      next[v] = s / (nb.length + 2);
    }
    ao = next;
  }

  return { positions, normals, tris, pids, adj, ao };
}

function smoothVertexColors(colors, adj, nV, passes = 4) {
  let cur = colors;
  for (let p = 0; p < passes; p++) {
    const next = new Float32Array(nV * 3);
    for (let v = 0; v < nV; v++) {
      const nb = adj[v];
      if (nb.length === 0) {
        next[v * 3] = cur[v * 3]; next[v * 3 + 1] = cur[v * 3 + 1]; next[v * 3 + 2] = cur[v * 3 + 2];
        continue;
      }
      let r = cur[v * 3] * 2, g = cur[v * 3 + 1] * 2, b = cur[v * 3 + 2] * 2;
      for (let k = 0; k < nb.length; k++) {
        const u = nb[k];
        r += cur[u * 3]; g += cur[u * 3 + 1]; b += cur[u * 3 + 2];
      }
      const inv = 1 / (nb.length + 2);
      next[v * 3] = r * inv; next[v * 3 + 1] = g * inv; next[v * 3 + 2] = b * inv;
    }
    cur = next;
  }
  return cur;
}

function buildZAnatomyHeadSkin() {
  const { positions, normals, tris, pids, adj, ao } = loadZAnatomyRaw('head_skin.raw');
  const nV = positions.length / 3;
  const sulcus = new Float32Array(nV);
  const rawColors = new Float32Array(nV * 3);

  const TX = -0.02;
  for (let v = 0; v < nV; v++) {
    const x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
    const ax = Math.abs(x - TX);
    const pid = pids[v];

    // Warm natural anatomical sculpture skin tone (balanced against cool dark-mode rim lighting)
    let r = 0.92, g = 0.75, b = 0.64;

    // Gentle cheek & nose-bridge warmth
    const cheek = Math.exp(-Math.pow((ax - 1.15) / 0.85, 2) - Math.pow((y + 1.55) / 0.75, 2)) * (z > 1.5 ? 1 : 0);
    r += 0.03 * cheek; g -= 0.015 * cheek; b -= 0.015 * cheek;

    // Subtle soft eyebrow arch shading (localized precisely on Z-Anatomy brow ridge)
    const browX = Math.exp(-Math.pow((ax - 0.88) / 0.48, 2));
    const browArchY = -0.27 - 0.14 * Math.pow((ax - 0.88) / 0.55, 2);
    const brow = browX * Math.exp(-Math.pow((y - browArchY) / 0.12, 2)) * (z > 1.95 ? 1 : 0);
    r = r * (1 - 0.28 * brow) + 0.56 * (0.28 * brow);
    g = g * (1 - 0.30 * brow) + 0.42 * (0.30 * brow);
    b = b * (1 - 0.32 * brow) + 0.35 * (0.32 * brow);

    // Subtle lash-line & upper lid depth right around the open palpebral aperture (center ax=0.83, y=-0.92)
    const lidD = Math.hypot((ax - 0.83) * 0.75, (y + 0.92) * 1.45);
    const lidRim = Math.exp(-Math.pow((lidD - 0.32) / 0.12, 2)) * (z > 2.02 ? 1 : 0);
    r *= 1 - 0.14 * lidRim; g *= 1 - 0.16 * lidRim; b *= 1 - 0.16 * lidRim;

    // Soft natural rose-terracotta vermilion lip tint localized cleanly on upper & lower lips
    const lipWidth = Math.max(0, 1 - Math.pow(ax / 0.78, 2.2));
    const lipYCenter = -2.56 + 0.04 * Math.cos(ax * 3.8);
    const lipBand = z > 2.38 ? lipWidth * Math.exp(-Math.pow(Math.abs(y - lipYCenter) / 0.19, 2.4)) : 0;
    r = r * (1 - 0.62 * lipBand) + 0.80 * (0.62 * lipBand);
    g = g * (1 - 0.62 * lipBand) + 0.49 * (0.62 * lipBand);
    b = b * (1 - 0.62 * lipBand) + 0.46 * (0.62 * lipBand);

    // Lip parting line gentle shadow
    const lipLine = z > 2.4 ? lipWidth * Math.exp(-Math.pow(Math.abs(y - lipYCenter) / 0.045, 2)) : 0;
    r *= 1 - 0.22 * lipLine; g *= 1 - 0.26 * lipLine; b *= 1 - 0.26 * lipLine;

    // Nostril underside soft shadow
    const nostril = Math.exp(-Math.pow((ax - 0.22) / 0.16, 2) - Math.pow((y + 2.02) / 0.12, 2)) * (normals[v * 3 + 1] < -0.35 && z > 2.4 ? 1 : 0);
    r *= 1 - 0.26 * nostril; g *= 1 - 0.30 * nostril; b *= 1 - 0.30 * nostril;

    // Ears gentle warm vascular hue
    if (pid === 4) {
      r += 0.015; g -= 0.018; b -= 0.018;
    }

    // Gentle shading toward bottom neck bust edge for sculptural grounding
    const neckFade = y < -4.2 ? Math.max(0.86, 1.0 - (-4.2 - y) * 0.18) : 1.0;

    rawColors[v * 3] = Math.max(0, Math.min(1, r * neckFade));
    rawColors[v * 3 + 1] = Math.max(0, Math.min(1, g * neckFade));
    rawColors[v * 3 + 2] = Math.max(0, Math.min(1, b * neckFade));
    sulcus[v] = Math.max(0.35, Math.min(1.0, ao[v] * 0.88));
  }

  // Airbrush-smooth vertex colors 4 passes across mesh graph, then apply crisp local crevice AO
  const smoothCol = smoothVertexColors(rawColors, adj, nV, 4);
  for (let v = 0; v < nV; v++) {
    const shade = 0.25 + 0.75 * ao[v];
    smoothCol[v * 3] = Math.max(0, Math.min(1, smoothCol[v * 3] * shade));
    smoothCol[v * 3 + 1] = Math.max(0, Math.min(1, smoothCol[v * 3 + 1] * shade));
    smoothCol[v * 3 + 2] = Math.max(0, Math.min(1, smoothCol[v * 3 + 2] * shade));
  }

  return { positions, normals, sulcus, tris, colors: smoothCol, parcelIds: pids };
}

function buildZAnatomyCranium() {
  const { positions, normals, tris, pids, ao } = loadZAnatomyRaw('cranium.raw');
  const nV = positions.length / 3;
  const sulcus = new Float32Array(nV);
  const colors = new Float32Array(nV * 3);

  for (let v = 0; v < nV; v++) {
    const pid = pids[v];
    // 0 = Neurocranium ivory, 1 = Facial bones cream-ivory, 2 = Mandible, 3 = Dental enamel pearl-white
    let r = 0.91, g = 0.87, b = 0.77;
    if (pid === 1) { r = 0.89; g = 0.84; b = 0.73; }
    else if (pid === 2) { r = 0.87; g = 0.82; b = 0.71; }
    else if (pid === 3) { r = 0.96; g = 0.95; b = 0.90; }

    // Apply strong anatomical crevice AO so cranial sutures, deep orbits, nasal aperture, and teeth pop cleanly
    const shade = 0.16 + 0.84 * ao[v];
    colors[v * 3] = Math.max(0, Math.min(1, r * shade));
    colors[v * 3 + 1] = Math.max(0, Math.min(1, g * shade));
    colors[v * 3 + 2] = Math.max(0, Math.min(1, b * shade));
    sulcus[v] = Math.max(0.25, Math.min(1.0, ao[v] * 0.86));
  }

  return { positions, normals, sulcus, tris, colors };
}

function buildZAnatomyPeriosteum() {
  const { positions, normals, tris, ao } = loadZAnatomyRaw('periosteum.raw');
  const nV = positions.length / 3;
  const sulcus = new Float32Array(nV);
  for (let v = 0; v < nV; v++) {
    const sx = positions[v * 3], sy = positions[v * 3 + 1], sz = positions[v * 3 + 2];
    sulcus[v] = Math.max(0.4, Math.min(1.0, ao[v] * (0.82 + 0.06 * Math.sin(sx * 9 + sz * 9 + sy * 7))));
  }
  return { positions, normals, sulcus, tris };
}

// Verified MNI152 1mm volume dimensions & RAS affine
const DIM_X = 182;
const DIM_Y = 218;
const DIM_Z = 182;
const VOX_OFFSET = 352;

// Exact same MNI mm -> Scene transform used by Brainder & MNI152 brain
const SCALE = 0.0245;
const MNI_Z_OFFSET = -8;
const MNI_Y_OFFSET = 16;

function mniToScene(mx, my, mz) {
  return [-mx * SCALE, (mz + MNI_Z_OFFSET) * SCALE, (my + MNI_Y_OFFSET) * SCALE];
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
  return c00 + (c10 - c00) * ty + (c01 + (c11 - c01) * ty - (c00 + (c10 - c00) * ty)) * tz;
}

function separableBlur3D(field, nx, ny, nz, passes = 1) {
  let cur = field;
  const w0 = 0.22, w1 = 0.56, w2 = 0.22;
  const at = (x, y, z) => x + nx * (y + ny * z);

  for (let p = 0; p < passes; p++) {
    const t1 = new Float32Array(cur.length);
    const t2 = new Float32Array(cur.length);
    const out = new Float32Array(cur.length);

    for (let z = 0; z < nz; z++) {
      for (let y = 0; y < ny; y++) {
        for (let x = 0; x < nx; x++) {
          const xm = x > 0 ? x - 1 : 0;
          const xp = x < nx - 1 ? x + 1 : nx - 1;
          t1[at(x, y, z)] = w0 * cur[at(xm, y, z)] + w1 * cur[at(x, y, z)] + w2 * cur[at(xp, y, z)];
        }
      }
    }
    for (let z = 0; z < nz; z++) {
      for (let y = 0; y < ny; y++) {
        const ym = y > 0 ? y - 1 : 0;
        const yp = y < ny - 1 ? y + 1 : ny - 1;
        for (let x = 0; x < nx; x++) {
          t2[at(x, y, z)] = w0 * t1[at(x, ym, z)] + w1 * t1[at(x, y, z)] + w2 * t1[at(x, yp, z)];
        }
      }
    }
    for (let z = 0; z < nz; z++) {
      const zm = z > 0 ? z - 1 : 0;
      const zp = z < nz - 1 ? z + 1 : nz - 1;
      for (let y = 0; y < ny; y++) {
        for (let x = 0; x < nx; x++) {
          out[at(x, y, z)] = w0 * t2[at(x, y, zm)] + w1 * t2[at(x, y, z)] + w2 * t2[at(x, y, zp)];
        }
      }
    }
    cur = out;
  }
  return cur;
}

/**
 * 2-pass Chamfer 3D Euclidean distance transform in voxel units.
 * If invert=false: distance OUTWARD from solid (solid=0, air>0).
 * If invert=true:  distance INWARD from air (air=0, solid>0).
 */
function chamferDistance3D(binary, nx, ny, nz, invert = false) {
  const total = nx * ny * nz;
  const INF = 1e5;
  const dist = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const isSeed = invert ? binary[i] === 0 : binary[i] > 0;
    dist[i] = isSeed ? 0 : INF;
  }
  const sY = nx;
  const sZ = nx * ny;
  const D2 = 1.4142;

  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const idx = x + sY * y + sZ * z;
        let d = dist[idx];
        if (d === 0) continue;
        if (x > 0) d = Math.min(d, dist[idx - 1] + 1);
        if (y > 0) d = Math.min(d, dist[idx - sY] + 1);
        if (z > 0) d = Math.min(d, dist[idx - sZ] + 1);
        if (x > 0 && y > 0) d = Math.min(d, dist[idx - 1 - sY] + D2);
        if (x < nx - 1 && y > 0) d = Math.min(d, dist[idx + 1 - sY] + D2);
        if (x > 0 && z > 0) d = Math.min(d, dist[idx - 1 - sZ] + D2);
        if (x < nx - 1 && z > 0) d = Math.min(d, dist[idx + 1 - sZ] + D2);
        if (y > 0 && z > 0) d = Math.min(d, dist[idx - sY - sZ] + D2);
        if (y < ny - 1 && z > 0) d = Math.min(d, dist[idx + sY - sZ] + D2);
        dist[idx] = d;
      }
    }
  }
  for (let z = nz - 1; z >= 0; z--) {
    for (let y = ny - 1; y >= 0; y--) {
      for (let x = nx - 1; x >= 0; x--) {
        const idx = x + sY * y + sZ * z;
        let d = dist[idx];
        if (d === 0) continue;
        if (x < nx - 1) d = Math.min(d, dist[idx + 1] + 1);
        if (y < ny - 1) d = Math.min(d, dist[idx + sY] + 1);
        if (z < nz - 1) d = Math.min(d, dist[idx + sZ] + 1);
        if (x < nx - 1 && y < ny - 1) d = Math.min(d, dist[idx + 1 + sY] + D2);
        if (x > 0 && y < ny - 1) d = Math.min(d, dist[idx - 1 + sY] + D2);
        if (x < nx - 1 && z < nz - 1) d = Math.min(d, dist[idx + 1 + sZ] + D2);
        if (x > 0 && z < nz - 1) d = Math.min(d, dist[idx - 1 + sZ] + D2);
        if (y < ny - 1 && z < nz - 1) d = Math.min(d, dist[idx + sY + sZ] + D2);
        if (y > 0 && z < nz - 1) d = Math.min(d, dist[idx - sY + sZ] + D2);
        dist[idx] = d;
      }
    }
  }
  return dist;
}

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

  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) { push(at(0, y, z)); push(at(nx - 1, y, z)); }
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { push(at(x, 0, z)); push(at(x, ny - 1, z)); }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { push(at(x, y, 0)); push(at(x, y, nz - 1)); }

  const sY = nx;
  const sZ = nx * ny;
  while (head < tail) {
    const idx = queue[head++];
    const z = Math.floor(idx / sZ);
    const rem = idx - z * sZ;
    const y = Math.floor(rem / sY);
    const x = rem - y * sY;
    if (x > 0) push(idx - 1);
    if (x < nx - 1) push(idx + 1);
    if (y > 0) push(idx - sY);
    if (y < ny - 1) push(idx + sY);
    if (z > 0) push(idx - sZ);
    if (z < nz - 1) push(idx + sZ);
  }

  for (let i = 0; i < total; i++) {
    if (field[i] < iso && !visited[i]) {
      field[i] = iso + 1;
    }
  }
}

function surfaceNets(field, nx, ny, nz, iso) {
  const CUBE_EDGES = [
    [0, 1], [1, 3], [3, 2], [2, 0],
    [4, 5], [5, 7], [7, 6], [6, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const CORNERS = [
    [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
    [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
  ];
  const at = (x, y, z) => x + nx * (y + ny * z);
  const cellVert = new Int32Array(nx * ny * nz).fill(-1);
  const verts = [];
  const corners = new Float32Array(8);

  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const [dx, dy, dz] = CORNERS[c];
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
          sx += CORNERS[a][0] + (CORNERS[b][0] - CORNERS[a][0]) * t;
          sy += CORNERS[a][1] + (CORNERS[b][1] - CORNERS[a][1]) * t;
          sz += CORNERS[a][2] + (CORNERS[b][2] - CORNERS[a][2]) * t;
          count++;
        }
        if (count > 0) {
          cellVert[at(x, y, z)] = verts.length / 3;
          verts.push(x + sx / count, y + sy / count, z + sz / count);
        }
      }
    }
  }

  const tris = [];
  const emitQuad = (v0, v1, v2, v3, flip) => {
    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return;
    if (flip) tris.push(v0, v1, v2, v0, v2, v3);
    else tris.push(v0, v2, v1, v0, v3, v2);
  };

  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const s0 = field[at(x, y, z)] >= iso;
        if (x < nx - 1 && (field[at(x + 1, y, z)] >= iso) !== s0) {
          emitQuad(cellVert[at(x, y - 1, z - 1)], cellVert[at(x, y, z - 1)], cellVert[at(x, y, z)], cellVert[at(x, y - 1, z)], !s0);
        }
        if (y < ny - 1 && (field[at(x, y + 1, z)] >= iso) !== s0) {
          emitQuad(cellVert[at(x - 1, y, z - 1)], cellVert[at(x - 1, y, z)], cellVert[at(x, y, z)], cellVert[at(x, y, z - 1)], !s0);
        }
        if (z < nz - 1 && (field[at(x, y, z + 1)] >= iso) !== s0) {
          emitQuad(cellVert[at(x - 1, y - 1, z)], cellVert[at(x, y - 1, z)], cellVert[at(x, y, z)], cellVert[at(x - 1, y, z)], !s0);
        }
      }
    }
  }
  return { verts: new Float32Array(verts), tris: new Uint32Array(tris) };
}

function buildAdjacency(nVerts, tris) {
  const sets = Array.from({ length: nVerts }, () => new Set());
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i], b = tris[i + 1], c = tris[i + 2];
    sets[a].add(b); sets[a].add(c);
    sets[b].add(a); sets[b].add(c);
    sets[c].add(a); sets[c].add(b);
  }
  return sets.map((s) => Int32Array.from(s));
}

function taubinSmooth(verts, adj, iters = 5, lambda = 0.5, mu = -0.52) {
  const nV = verts.length / 3;
  const tmp = new Float32Array(verts.length);
  const step = (f) => {
    for (let v = 0; v < nV; v++) {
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
      tmp[v * 3] = verts[v * 3] + f * (sx / len - verts[v * 3]);
      tmp[v * 3 + 1] = verts[v * 3 + 1] + f * (sy / len - verts[v * 3 + 1]);
      tmp[v * 3 + 2] = verts[v * 3 + 2] + f * (sz / len - verts[v * 3 + 2]);
    }
    verts.set(tmp);
  };
  for (let it = 0; it < iters; it++) {
    step(lambda);
    step(mu);
  }
}

function computeNormals(positions, indices) {
  const nV = positions.length / 3;
  const normals = new Float32Array(nV * 3);
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 3, i1 = indices[i + 1] * 3, i2 = indices[i + 2] * 3;
    const ax = positions[i1] - positions[i0], ay = positions[i1 + 1] - positions[i0 + 1], az = positions[i1 + 2] - positions[i0 + 2];
    const bx = positions[i2] - positions[i0], by = positions[i2 + 1] - positions[i0 + 1], bz = positions[i2 + 2] - positions[i0 + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    normals[i0] += nx; normals[i0 + 1] += ny; normals[i0 + 2] += nz;
    normals[i1] += nx; normals[i1 + 1] += ny; normals[i1 + 2] += nz;
    normals[i2] += nx; normals[i2 + 1] += ny; normals[i2 + 2] += nz;
  }
  for (let v = 0; v < nV; v++) {
    const len = Math.hypot(normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]) || 1;
    normals[v * 3] /= len;
    normals[v * 3 + 1] /= len;
    normals[v * 3 + 2] /= len;
  }
  return normals;
}

function computeOutwardRatio(positions, indices, cx, cy, cz) {
  let out = 0;
  const nT = indices.length / 3;
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 3, i1 = indices[i + 1] * 3, i2 = indices[i + 2] * 3;
    const ax = positions[i1] - positions[i0], ay = positions[i1 + 1] - positions[i0 + 1], az = positions[i1 + 2] - positions[i0 + 2];
    const bx = positions[i2] - positions[i0], by = positions[i2 + 1] - positions[i0 + 1], bz = positions[i2 + 2] - positions[i0 + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const mx = (positions[i0] + positions[i1] + positions[i2]) / 3 - cx;
    const my = (positions[i0 + 1] + positions[i1 + 1] + positions[i2 + 1]) / 3 - cy;
    const mz = (positions[i0 + 2] + positions[i1 + 2] + positions[i2 + 2]) / 3 - cz;
    if (nx * mx + ny * my + nz * mz > 0) out++;
  }
  return nT > 0 ? out / nT : 0;
}

function flipWinding(tris) {
  for (let i = 0; i < tris.length; i += 3) {
    const t = tris[i + 1];
    tris[i + 1] = tris[i + 2];
    tris[i + 2] = t;
  }
}

/**
 * Extracts only the largest connected component to keep every shell razor-clean.
 */
function keepLargestComponent(positions, tris) {
  const nT = tris.length / 3;
  if (nT === 0) return { positions, tris };

  const vToT = new Map();
  for (let t = 0; t < nT; t++) {
    for (let k = 0; k < 3; k++) {
      const v = tris[t * 3 + k];
      let arr = vToT.get(v);
      if (!arr) { arr = []; vToT.set(v, arr); }
      arr.push(t);
    }
  }

  const visited = new Uint8Array(nT);
  let bestComp = [];

  for (let t = 0; t < nT; t++) {
    if (visited[t]) continue;
    const comp = [];
    const stack = [t];
    visited[t] = 1;
    while (stack.length > 0) {
      const cur = stack.pop();
      comp.push(cur);
      for (let k = 0; k < 3; k++) {
        const nb = vToT.get(tris[cur * 3 + k]);
        if (!nb) continue;
        for (let n = 0; n < nb.length; n++) {
          const nt = nb[n];
          if (!visited[nt]) { visited[nt] = 1; stack.push(nt); }
        }
      }
    }
    if (comp.length > bestComp.length) bestComp = comp;
  }

  // Remap kept vertices tightly
  const vMap = new Map();
  const outPos = [];
  const outTris = new Uint32Array(bestComp.length * 3);
  const getV = (oldV) => {
    let nv = vMap.get(oldV);
    if (nv !== undefined) return nv;
    nv = outPos.length / 3;
    outPos.push(positions[oldV * 3], positions[oldV * 3 + 1], positions[oldV * 3 + 2]);
    vMap.set(oldV, nv);
    return nv;
  };
  for (let i = 0; i < bestComp.length; i++) {
    const ct = bestComp[i];
    outTris[i * 3] = getV(tris[ct * 3]);
    outTris[i * 3 + 1] = getV(tris[ct * 3 + 1]);
    outTris[i * 3 + 2] = getV(tris[ct * 3 + 2]);
  }
  return { positions: new Float32Array(outPos), tris: outTris };
}

/**
 * Generates an anatomical dural falx cerebri (midline sickle) + tentorium cerebelli
 * merged with the outer dura mater shell.
 */
function buildFalxAndTentorium() {
  const verts = [];
  const tris = [];
  const sulcus = [];

  // 1) Falx cerebri: sickle-shaped sheet at mniX = 0 from crista galli (+64, -8) arcing over corpus callosum to internal occipital protuberance (-86, -8)
  const segs = 28;
  const outerArc = [];
  const innerArc = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs; // 0 = anterior frontal, 1 = posterior occipital
    const angle = Math.PI * (0.04 + 0.92 * t);
    const myOut = Math.cos(angle) * 73 - 15;
    const mzOut = Math.sin(angle) * 78 + 4;
    // Inner margin clears the corpus callosum nicely (narrow anteriorly, deeper posteriorly)
    const depth = 16 + 24 * Math.sin(t * Math.PI * 0.85);
    const myIn = myOut * 0.62 - 6;
    const mzIn = Math.max(mzOut - depth, 28 * Math.sin(angle) + 8);
    outerArc.push(mniToScene(0, myOut, mzOut));
    innerArc.push(mniToScene(0, myIn, mzIn));
  }

  // Thin double-sided sheet (two layers separated by 0.015 scene units)
  for (const halfX of [-0.008, 0.008]) {
    const base = verts.length / 3;
    for (let i = 0; i <= segs; i++) {
      verts.push(outerArc[i][0] + halfX, outerArc[i][1], outerArc[i][2]);
      sulcus.push(0.82);
      verts.push(innerArc[i][0] + halfX, innerArc[i][1], innerArc[i][2]);
      sulcus.push(0.55);
    }
    for (let i = 0; i < segs; i++) {
      const a = base + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (halfX > 0) tris.push(a, b, c, b, d, c);
      else tris.push(a, c, b, b, c, d);
    }
  }

  // 2) Tentorium cerebelli: bilateral tent-like shelf separating occipital lobes & cerebellum
  const tentU = 18;
  const tentV = 10;
  const baseT = verts.length / 3;
  for (let iv = 0; iv <= tentV; iv++) {
    const v = iv / tentV; // 0 = anterior tentorial notch (around midbrain), 1 = posterior occipital margin
    for (let iu = 0; iu <= tentU; iu++) {
      const u = (iu / tentU) * 2 - 1; // -1 = left, +1 = right
      const absU = Math.abs(u);
      const rInner = 19; // brainstem notch
      const rOuter = 54 * Math.sqrt(Math.max(0.05, 1 - 0.15 * u * u));
      const rad = rInner + (rOuter - rInner) * v;
      const theta = u * (Math.PI * 0.48);
      const mx = Math.sin(theta) * rad;
      const my = -34 - Math.cos(theta) * rad * 0.92;
      // Tent ridge highest at midline anteriorly, sloping gently down posteriorly & laterally
      const mz = -4 - 16 * v - 8 * absU * (1 - 0.3 * v);
      const [sx, sy, sz] = mniToScene(mx, my, mz);
      verts.push(sx, sy, sz);
      sulcus.push(0.75 - 0.2 * v);
    }
  }
  for (let iv = 0; iv < tentV; iv++) {
    for (let iu = 0; iu < tentU; iu++) {
      const a = baseT + iv * (tentU + 1) + iu;
      const b = a + 1;
      const c = a + (tentU + 1);
      const d = c + 1;
      tris.push(a, c, b, b, c, d);
    }
  }

  return {
    positions: new Float32Array(verts),
    tris: new Uint32Array(tris),
    sulcus: new Float32Array(sulcus),
  };
}

function mergeMeshParts(a, b) {
  const nVa = a.positions.length / 3;
  const nVb = b.positions.length / 3;
  const positions = new Float32Array((nVa + nVb) * 3);
  positions.set(a.positions, 0);
  positions.set(b.positions, nVa * 3);

  const sulcus = new Float32Array(nVa + nVb);
  sulcus.set(a.sulcus, 0);
  sulcus.set(b.sulcus, nVa);

  const tris = new Uint32Array(a.tris.length + b.tris.length);
  tris.set(a.tris, 0);
  for (let i = 0; i < b.tris.length; i++) {
    tris[a.tris.length + i] = b.tris[i] + nVa;
  }
  return { positions, tris, sulcus };
}

function extractLayerFromField(field, nx, ny, nz, iso, gridToMni, smoothIters, extraNormalOffsetScene = 0, shadeFn = null) {
  const { verts: gVerts, tris: rawTris } = surfaceNets(field, nx, ny, nz, iso);
  const nV = gVerts.length / 3;
  const sceneVerts = new Float32Array(nV * 3);

  for (let v = 0; v < nV; v++) {
    const [mx, my, mz] = gridToMni(gVerts[v * 3], gVerts[v * 3 + 1], gVerts[v * 3 + 2]);
    const [sx, sy, sz] = mniToScene(mx, my, mz);
    sceneVerts[v * 3] = sx;
    sceneVerts[v * 3 + 1] = sy;
    sceneVerts[v * 3 + 2] = sz;
  }

  const kept = keepLargestComponent(sceneVerts, rawTris);
  const kNV = kept.positions.length / 3;

  // Center of kept mesh
  let cx = 0, cy = 0, cz = 0;
  for (let v = 0; v < kNV; v++) {
    cx += kept.positions[v * 3];
    cy += kept.positions[v * 3 + 1];
    cz += kept.positions[v * 3 + 2];
  }
  cx /= kNV; cy /= kNV; cz /= kNV;

  if (computeOutwardRatio(kept.positions, kept.tris, cx, cy, cz) < 0.5) {
    flipWinding(kept.tris);
  }

  const adj = buildAdjacency(kNV, kept.tris);
  if (smoothIters > 0) {
    taubinSmooth(kept.positions, adj, smoothIters, 0.48, -0.5);
  }

  const normals = computeNormals(kept.positions, kept.tris);
  if (extraNormalOffsetScene !== 0) {
    for (let v = 0; v < kNV; v++) {
      kept.positions[v * 3] += normals[v * 3] * extraNormalOffsetScene;
      kept.positions[v * 3 + 1] += normals[v * 3 + 1] * extraNormalOffsetScene;
      kept.positions[v * 3 + 2] += normals[v * 3 + 2] * extraNormalOffsetScene;
    }
  }

  const sulcus = new Float32Array(kNV);
  for (let v = 0; v < kNV; v++) {
    const sx = kept.positions[v * 3];
    const sy = kept.positions[v * 3 + 1];
    const sz = kept.positions[v * 3 + 2];
    if (shadeFn) {
      sulcus[v] = shadeFn(sx, sy, sz, normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]);
    } else {
      sulcus[v] = 0.78;
    }
  }

  return { positions: kept.positions, normals, tris: kept.tris, sulcus };
}

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function gauss(d, sigma) {
  const r = d / sigma;
  return Math.exp(-r * r);
}

/**
 * High-detail sculpted complete human head bust aligned to exact MNI152 stereotactic
 * craniometry (eyeballs at mniX=+-32, mniY=+62, mniZ=-24; brain vault X[-70,72] Y[-106,73] Z[-71,81]).
 *
 * Uses classical anatomical cephalometric proportions (Ricketts E-line profile, serene
 * open eyelids framing the eyeballs, soft rounded nose & alae, natural philtrum/lips/mouth,
 * rounded anatomical ears, full mandible & chin, and clean head-only base with ZERO neck/body)
 * guaranteed strictly outside periosteum/cranium everywhere so no inner layers poke through!
 */
function buildDetailedCompleteHead() {
  // Exact almond-shaped palpebral eye aperture in pre-sculpted (mx, mz) coordinates.
  // Returns < 0 strictly inside the open eye; serene natural opening: 9.2mm tall x 27mm wide.
  const eyeApertureField = (mx, my, mz) => {
    if (my < 35) return 50;
    const ax = Math.abs(mx);
    const u = (ax - 32.0) / 13.4; // medial canthus ~18.6mm, lateral canthus ~45.4mm
    const uC = clamp(u, -1, 1);
    const arch = Math.pow(Math.max(0, 1 - uC * uC), 0.85);
    const tilt = 1.2 * uC;
    const zMid = -24.2 + tilt;
    const zUp = zMid + 4.8 * arch;   // naturally drapes over upper edge of iris (serene gaze!)
    const zLo = zMid - 4.4 * arch;   // softly cradles lower edge of iris
    const dV = Math.max(mz - zUp, zLo - mz);
    const dH = (Math.abs(u) - 1.0) * 13.4;
    if (Math.abs(u) < 1.0) return dV;
    return Math.hypot(Math.max(0, dH), Math.max(0, dV));
  };

  const evalHeadPoint = (theta, phi) => {
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const dx = sinP * Math.sin(theta); // +right, -left
    const dy = sinP * Math.cos(theta); // +anterior (face), -posterior (occiput)
    const dz = cosP;                   // +superior (crown), -inferior (chin)

    const axDir = Math.abs(dx);
    const front = smoothstep(-0.15, 0.45, dy);
    const strongFront = smoothstep(0.15, 0.72, dy);
    const lower = smoothstep(0.12, -0.58, dz);
    const back = smoothstep(0.1, -0.45, dy);

    // 1) Classical smooth cranial & facial base envelope (strictly clears periosteum everywhere!)
    // Width: 88mm bi-parietal tapering cleanly through cheekbones (74mm) -> jaw (58mm) -> chin (24mm)
    let rx = 88.0;
    // Slight parietal fullness above ears
    rx += 3.0 * gauss(dz - 0.18, 0.34) * (1 - 0.5 * strongFront);
    // Subtle temple plane narrowing above outer brows (stays well outside periosteum ~81mm)
    rx -= 4.0 * gauss(dz - 0.16, 0.22) * gauss(dy - 0.48, 0.28);
    // Graceful taper down lower face toward jaw & chin
    const lowerFrontTaper = smoothstep(-0.08, -0.82, dz) * (0.48 + 0.52 * front);
    rx *= 1.0 - 0.38 * lowerFrontTaper;
    // Defined zygomatic cheekbone arch
    rx += 4.5 * gauss(dz + 0.25, 0.15) * gauss(dy - 0.46, 0.28) * smoothstep(0.35, 0.72, axDir);
    // Mandibular gonial jaw angle laterally
    rx += 6.5 * gauss(dz + 0.58, 0.2) * gauss(dy + 0.05, 0.32) * smoothstep(0.4, 0.75, axDir);

    // Depth (Anterior-Posterior): forehead +87mm, occiput -118mm, jaw/chin aligned forward!
    let ry = dy >= 0 ? 96.0 : 111.0;
    // Smooth classical forehead contour sloping gently back above brow
    if (dy > 0 && dz > 0.1) {
      ry -= 8.0 * smoothstep(0.1, 0.85, dz) * front;
    }
    // Keep lower face (lips & chin) cleanly forward along the classical vertical facial plane!
    if (dy > 0 && dz < -0.1) {
      ry += 15.5 * smoothstep(-0.15, -0.78, dz) * strongFront;
    }
    // Full rounded posterior occiput & upper-posterior parietal crown (strictly clears periosteum everywhere!)
    if (dy < 0) {
      ry += 6.5 * gauss(dz - 0.05, 0.36) + 9.5 * gauss(dz - 0.56, 0.34);
      // Smooth clean taper under sub-occiput (head only, no neck stump)
      ry *= 1.0 - 0.22 * smoothstep(-0.22, -0.78, dz) * back;
    }

    // Height: Vertex +106mm, Chin bottom (Menton) -125mm (classical equal facial thirds!)
    let rz = dz >= 0 ? 112.0 : 122.0;
    if (dz > 0) {
      rz += 5.5 * smoothstep(0.1, -0.5, dy) * smoothstep(0.2, 0.78, dz);
    }
    // Posterior base rises gracefully from chin (-125mm) up to sub-occipital base (-80mm, zero neck!)
    if (dz < 0) {
      rz -= 42.0 * smoothstep(0.08, -0.52, dy) * smoothstep(-0.12, -0.68, dz);
    }

    let mx = dx * rx;
    let my = -8.0 + dy * ry;
    let mz = -6.0 + dz * rz;

    // Gentle clean underside floor beneath the chin & jawline (complete head only, zero neck/body)
    const floorZ = -124.0 + 44.0 * smoothstep(55, -68, my);
    if (mz < floorZ) {
      mz = floorZ + (mz - floorZ) * 0.16;
    }

    // Track per-vertex natural anatomical shading & facial parcel
    // 0=cranium/face, 1=eyelids, 2=nose, 3=mouth, 4=ears, 5=jaw/chin
    let parcelIdx = 0;
    let ao = 1.0;
    let lipMask = 0.0;
    let browMask = 0.0;
    let lidEdgeMask = 0.0;

    const ax = Math.abs(mx);
    const faceMask = smoothstep(32, 62, my);

    if (faceMask > 0.001) {
      // ==================== 2) SUPRAORBITAL BROW & ORBITAL CONTOUR ====================
      const browZ = -8.0 + 2.6 * gauss(ax - 32, 16) - 1.8 * smoothstep(40, 56, ax);
      const brow = gauss(mz - browZ, 4.8) * smoothstep(54, 44, ax) * smoothstep(4, 13, ax);
      const glabella = gauss(ax, 11.0) * gauss(mz + 9.0, 6.0);
      my += (brow * 3.8 + glabella * 2.5) * faceMask;
      browMask = clamp(brow * smoothstep(10, 16, ax) * smoothstep(50, 42, ax), 0, 1);

      // Gentle orbital recession around eyeballs so eyes sit naturally beneath the brow ridge
      const orbR = Math.hypot((ax - 32.0) / 18.5, (mz + 24.0) / 13.5);
      const orbDip = Math.exp(-orbR * orbR * 1.6);
      my -= orbDip * 8.5 * faceMask;

      // Soft cheekbone fullness below outer orbit
      const malar = gauss(ax - 46.0, 16.0) * gauss(mz + 42.0, 12.5);
      my += malar * 4.5 * faceMask;

      // ==================== 3) SMOOTH SERENE UPPER & LOWER EYELIDS ====================
      const fEye = eyeApertureField(mx, my, mz);
      if (ax > 11 && ax < 54 && mz > -40 && mz < -7) {
        const eyeCx = mx >= 0 ? 32.0 : -32.0;
        const eyeCy = 62.0;
        const eyeCz = -24.0;
        const r2d = Math.hypot(mx - eyeCx, mz - eyeCz);

        // Smooth lid cushion hugging the eyeball sphere (+1.9mm outside 11.8mm eyeball = 13.7mm radius)
        // Guarantees ZERO eyeball poke-through and ZERO eyelid tearing!
        const lidBlend = smoothstep(9.5, 1.2, fEye) * smoothstep(23.0, 13.5, r2d);
        if (lidBlend > 0.001) {
          const lidRad = 13.9;
          const under = Math.max(4.0, lidRad * lidRad - Math.min(r2d * r2d, lidRad * lidRad - 4.0));
          const sphereY = eyeCy + Math.sqrt(under);
          const marginThick = gauss(fEye - 1.1, 1.7) * 1.1;
          my = my * (1 - lidBlend) + (sphereY + marginThick) * lidBlend;

          // Subtle upper eyelid crease (pliegue palpebral)
          const isUpper = mz > -24.2 + 1.2 * clamp((ax - 32) / 13.4, -1, 1);
          if (isUpper) {
            const crease = gauss(fEye - 4.2, 1.4) * smoothstep(45, 39, ax) * smoothstep(18, 24, ax);
            my -= crease * 1.7;
            ao -= crease * 0.2;
          } else {
            const lowFold = gauss(fEye - 3.8, 1.7) * smoothstep(44, 37, ax) * smoothstep(19, 25, ax);
            my -= lowFold * 0.8;
            ao -= lowFold * 0.08;
          }

          lidEdgeMask = clamp(gauss(fEye - 0.5, 1.5), 0, 1);
          ao -= lidEdgeMask * 0.14;
          if (fEye < 6.0) parcelIdx = 1;
        }
      }

      // ==================== 4) CLASSICAL SCULPTED HUMAN NOSE (SOFT ROUNDED TIP) ====================
      if (ax < 28 && mz > -62 && mz < -6) {
        // Gentle nasion saddle between eyes (z = -15)
        const nasion = gauss(ax, 8.5) * gauss(mz + 15.0, 5.0);
        my -= nasion * 2.4 * faceMask;

        // Straight-organic classical nasal bridge descending to soft rounded tip at z = -47.5
        const tNose = clamp((-14.0 - mz) / 34.0, 0, 1);
        // Smooth rounded vertical envelope (soft falloff underneath tip into philtrum!)
        const zEnv = smoothstep(-10.0, -18.5, mz) * smoothstep(-57.5, -46.5, mz);
        const bridgeHalfW = 5.6 + 4.8 * Math.pow(tNose, 1.3);
        const bridgeX = Math.exp(-Math.pow(ax / bridgeHalfW, 2.1));
        const bridgeProj = (3.5 + 11.2 * Math.sin(tNose * Math.PI * 0.52)) * zEnv;

        // Soft rounded nasal tip ball (z = -48, adds smooth rounded curve instead of sharp beak!)
        const tipBall = gauss(ax, 7.8) * gauss(mz + 48.0, 6.4) * 5.2;

        // Rounded nasal alae (wings) flanking the tip (ax = 12, mz = -51)
        const ala = gauss(ax - 11.8, 4.9) * gauss(mz + 51.0, 4.8) * 5.8;
        const alarCrease = gauss(ax - 16.8, 2.3) * gauss(mz + 50.0, 5.8) * 2.1;

        // Recessed nostrils & central columella gently sculpted under tip (z = -54.8)
        const nostril = gauss(ax - 6.6, 2.9) * gauss(mz + 54.8, 2.3) * 4.8;
        const columella = gauss(ax, 2.8) * gauss(mz + 54.0, 3.2) * 2.0;

        my += (bridgeX * bridgeProj + tipBall + ala + columella - alarCrease - nostril) * faceMask;
        ao -= clamp(nostril * 0.1 + alarCrease * 0.08, 0, 0.5);

        if (bridgeX * zEnv > 0.22 || tipBall > 1.2 || ala > 1.3 || nostril > 1.0) {
          parcelIdx = 2;
        }
      }

      // Very subtle nasolabial plane transition
      const nlfX = 18.0 + clamp((-52 - mz) / 28, 0, 1) * 12.0;
      const nlf = gauss(ax - nlfX, 3.6) * smoothstep(-47, -55, mz) * smoothstep(-84, -70, mz);
      my -= nlf * 1.1 * faceMask;
      ao -= nlf * 0.06;

      // ==================== 5) CLASSICAL PHILTRUM, MOUTH, LIPS & CHIN ====================
      if (ax < 36 && mz > -124 && mz < -53) {
        // Gentle philtrum ridges & central dimple between nose (-55) and upper lip (-68)
        const philZ = smoothstep(-54.5, -59.0, mz) * smoothstep(-69.0, -64.5, mz);
        const philDimple = gauss(ax, 3.2) * philZ;
        const philCols = gauss(ax - 5.2, 2.5) * philZ;
        my += (philCols * 1.1 - philDimple * 1.4) * faceMask;
        ao -= philDimple * 0.07;

        // Mouth centered at z = -77.0mm, classical width +-23.5mm
        const uM = ax / 23.5;
        if (uM < 1.3) {
          const uC = Math.min(1, uM);
          const archM = Math.pow(Math.max(0, 1 - uC * uC), 0.78);

          // Gentle serene horizontal oral fissure
          const zLine = -77.0 + 0.9 * (1 - uC * uC) - 0.5 * gauss(ax, 5.2) - 0.6 * Math.pow(uC, 2.0);
          // Natural Cupid's bow on upper lip
          const cupids = 1.4 * gauss(ax - 5.2, 4.2) - 0.8 * gauss(ax, 3.5);
          const zUpTop = zLine + (7.4 * archM + cupids * smoothstep(13, 5, ax));
          // Full softly rounded lower lip
          const zLoBot = zLine - 9.0 * Math.pow(Math.max(0, 1 - uC * uC * 1.05), 0.78);

          if (mz >= zLine - 0.6 && mz <= zUpTop + 1.8) {
            const vU = (mz - zLine) / Math.max(1.2, zUpTop - zLine);
            const uShape = Math.sin(clamp(vU, 0, 1) * Math.PI) * smoothstep(1.05, 0.82, uM);
            const tubercle = gauss(ax, 5.0) * gauss(vU - 0.35, 0.32) * 1.1;
            my += (uShape * 4.5 + tubercle) * faceMask;
            lipMask = Math.max(lipMask, clamp(uShape * 1.25, 0, 1));
          }

          if (mz <= zLine + 0.6 && mz >= zLoBot - 1.8) {
            const vL = (zLine - mz) / Math.max(1.2, zLine - zLoBot);
            const lShape = Math.sin(clamp(vL, 0, 1) * Math.PI) * smoothstep(1.02, 0.8, uM);
            my += lShape * 4.8 * faceMask;
            lipMask = Math.max(lipMask, clamp(lShape * 1.25, 0, 1));
          }

          // Clean calm lip parting crease + soft modiolus corners
          const fissure = gauss(mz - zLine, 1.4) * smoothstep(1.04, 0.78, uM);
          const corner = gauss(ax - 23.8, 3.2) * gauss(mz - zLine, 3.2);
          my -= (fissure * 2.6 + corner * 1.1) * faceMask;
          ao -= fissure * 0.36 + corner * 0.1;

          if (lipMask > 0.16 || fissure > 0.25) {
            parcelIdx = 3;
          }
        }

        // Classical labiomental groove (-94mm) & dignified sculpted chin (-110mm)
        const mentoGroove = gauss(mx, 21.0) * gauss(mz + 94.0, 5.8);
        const chinPad = gauss(mx, 22.0) * gauss(mz + 109.0, 12.5);
        my += (chinPad * 8.5 - mentoGroove * 4.2) * faceMask;
        ao -= mentoGroove * 0.1;
      }
    }

    // ==================== 6) ROUNDED ANATOMICAL EARS (NO POINTED TIPS) ====================
    if (ax > 70 && my > -44 && my < 6 && mz > -62 && mz < -4) {
      const ey = my + 18.0;
      const ez = mz + 31.0;
      // Smooth rotated ellipse tilted ~15 deg back
      const uE = (ey * 0.96 - ez * 0.26) / 14.0;
      const vE = (ey * 0.26 + ez * 0.96) / 25.5;
      const rE = Math.hypot(uE, vE);

      if (rE < 1.22) {
        const env = smoothstep(1.2, 0.72, rE);
        // Smooth rounded C-shaped outer helix
        const helix = gauss(rE - 0.82, 0.2) * smoothstep(0.55, -0.15, uE) * smoothstep(-0.78, -0.25, vE);
        // Inner antihelix & concha bowl
        const antihelix = gauss(rE - 0.52, 0.18) * smoothstep(0.28, -0.35, uE) * smoothstep(-0.5, 0.1, vE);
        const concha = gauss(uE - 0.08, 0.34) * gauss(vE + 0.06, 0.36);
        const tragus = gauss(uE - 0.62, 0.22) * gauss(vE + 0.14, 0.24);
        const lobe = gauss(uE + 0.02, 0.4) * gauss(vE + 0.78, 0.26);

        // Smooth posterior flare so ear never forms a sharp crease
        const flare = smoothstep(0.85, -0.2, uE);
        const latPush = (env * 3.8 + helix * 6.8 + antihelix * 3.6 + tragus * 3.4 + lobe * 4.2 - concha * 3.8) * flare;
        mx += (mx >= 0 ? 1 : -1) * latPush;
        ao -= concha * 0.28;
        if (env > 0.35) parcelIdx = 4;
      }
    }

    if (parcelIdx === 0 && mz < -84 && my > 4) {
      parcelIdx = 5;
    }

    // Warm classical anatomical skin + rosy lips + subtle eyebrows + crevice AO
    let r = 0.87;
    let g = 0.72;
    let b = 0.63;

    if (lipMask > 0.01) {
      const lm = lipMask * 0.85;
      r = r * (1 - lm) + 0.77 * lm;
      g = g * (1 - lm) + 0.46 * lm;
      b = b * (1 - lm) + 0.46 * lm;
    }
    if (browMask > 0.01) {
      const bm = browMask * 0.38;
      r = r * (1 - bm) + 0.38 * bm;
      g = g * (1 - bm) + 0.28 * bm;
      b = b * (1 - bm) + 0.23 * bm;
    }
    if (lidEdgeMask > 0.01) {
      const em = lidEdgeMask * 0.26;
      r = r * (1 - em) + 0.55 * em;
      g = g * (1 - em) + 0.38 * em;
      b = b * (1 - em) + 0.36 * em;
    }

    const aoClamped = clamp(ao, 0.38, 1.0);
    r *= aoClamped;
    g *= aoClamped;
    b *= aoClamped;

    return {
      mni: [mx, my, mz],
      scene: mniToScene(mx, my, mz),
      rgb: [r, g, b],
      sulcus: clamp(aoClamped * 0.86, 0.25, 0.96),
      parcelIdx,
      eyeF: eyeApertureField(mx, my, mz),
    };
  };

  // High-resolution non-uniform grid focused on facial detail (~0.8mm resolution on eyelids/nose/lips)
  const N_LON = 220;
  const N_LAT = 164;
  const gridPts = [];

  for (let ilat = 0; ilat <= N_LAT; ilat++) {
    const v = ilat / N_LAT;
    const vWarped = v - 0.06 * Math.sin(v * Math.PI * 2);
    const phi = clamp(vWarped, 0.002, 0.998) * Math.PI;

    for (let ilon = 0; ilon < N_LON; ilon++) {
      const u = (ilon / N_LON) * Math.PI * 2 - Math.PI;
      const theta = u - 0.42 * Math.sin(u);
      gridPts.push(evalHeadPoint(theta, phi));
    }
  }

  const outPos = [];
  const outCol = [];
  const outSulc = [];
  const outParcel = [];
  const outTris = [];

  const gridToOut = new Int32Array(gridPts.length).fill(-1);
  const getGridVert = (idx) => {
    let ov = gridToOut[idx];
    if (ov >= 0) return ov;
    const p = gridPts[idx];
    ov = outPos.length / 3;
    outPos.push(p.scene[0], p.scene[1], p.scene[2]);
    outCol.push(p.rgb[0], p.rgb[1], p.rgb[2]);
    outSulc.push(p.sulcus);
    outParcel.push(p.parcelIdx);
    gridToOut[idx] = ov;
    return ov;
  };

  // Deduplicate exact edge crossings using pure linear interpolation on the already-sculpted eyelid surface
  // (guarantees zero discontinuous jump or overlapping mesh flap around the medial canthus!)
  const edgeCrossMap = new Map();
  const rimEdges = [];
  const getCrossingVert = (ia, ib, pa, pb, t) => {
    const k = ia < ib ? `${ia}_${ib}` : `${ib}_${ia}`;
    const existing = edgeCrossMap.get(k);
    if (existing !== undefined) return existing;

    const ov = outPos.length / 3;
    outPos.push(
      pa.scene[0] + (pb.scene[0] - pa.scene[0]) * t,
      pa.scene[1] + (pb.scene[1] - pa.scene[1]) * t,
      pa.scene[2] + (pb.scene[2] - pa.scene[2]) * t
    );
    outCol.push(0.62, 0.44, 0.41); // clean dark-rose eyelid rim
    outSulc.push(0.55);
    outParcel.push(1);
    edgeCrossMap.set(k, ov);
    return ov;
  };

  const emitClippedTri = (i0, i1, i2) => {
    const p0 = gridPts[i0], p1 = gridPts[i1], p2 = gridPts[i2];
    const d0 = p0.eyeF, d1 = p1.eyeF, d2 = p2.eyeF;
    const k0 = d0 >= 0, k1 = d1 >= 0, k2 = d2 >= 0;

    if (k0 && k1 && k2) {
      outTris.push(getGridVert(i0), getGridVert(i1), getGridVert(i2));
      return;
    }
    if (!k0 && !k1 && !k2) return;

    let ia, ib, ic, pa, pb, pc, da, db, dc, aKept;
    if (k0 !== k1 && k0 !== k2) {
      ia = i0; ib = i1; ic = i2; pa = p0; pb = p1; pc = p2; da = d0; db = d1; dc = d2; aKept = k0;
    } else if (k1 !== k0 && k1 !== k2) {
      ia = i1; ib = i2; ic = i0; pa = p1; pb = p2; pc = p0; da = d1; db = d2; dc = d0; aKept = k1;
    } else {
      ia = i2; ib = i0; ic = i1; pa = p2; pb = p0; pc = p1; da = d2; db = d0; dc = d1; aKept = k2;
    }

    const vAB = getCrossingVert(ia, ib, pa, pb, da / (da - db));
    const vAC = getCrossingVert(ia, ic, pa, pc, da / (da - dc));

    if (aKept) {
      outTris.push(getGridVert(ia), vAB, vAC);
      rimEdges.push([vAB, vAC]);
    } else {
      const vb = getGridVert(ib), vc = getGridVert(ic);
      outTris.push(vAB, vb, vc, vAB, vc, vAC);
      rimEdges.push([vAC, vAB]);
    }
  };

  for (let ilat = 0; ilat < N_LAT; ilat++) {
    for (let ilon = 0; ilon < N_LON; ilon++) {
      const nextLon = (ilon + 1) % N_LON;
      const a = ilat * N_LON + ilon;
      const b = ilat * N_LON + nextLon;
      const c = (ilat + 1) * N_LON + ilon;
      const d = (ilat + 1) * N_LON + nextLon;
      emitClippedTri(a, b, c);
      emitClippedTri(b, d, c);
    }
  }

  // Extrude a smooth radial inward tarsal eyelid thickness bevel directly toward each eyeball center
  const eyeCenterL = mniToScene(-32, 62, -24);
  const eyeCenterR = mniToScene(32, 62, -24);
  const innerRimMap = new Map();
  const getInnerRimVert = (outerV) => {
    const ex = innerRimMap.get(outerV);
    if (ex !== undefined) return ex;
    const sx = outPos[outerV * 3];
    const sy = outPos[outerV * 3 + 1];
    const sz = outPos[outerV * 3 + 2];
    const ec = sx >= 0 ? eyeCenterL : eyeCenterR;
    const dx = ec[0] - sx, dy = ec[1] - sy, dz = ec[2] - sz;
    const dLen = Math.hypot(dx, dy, dz) || 1;
    const iv = outPos.length / 3;
    // Tuck cleanly 0.045 scene units (~1.8mm) radially inward toward the eyeball center
    outPos.push(sx + (dx / dLen) * 0.045, sy + (dy / dLen) * 0.045, sz + (dz / dLen) * 0.045);
    outCol.push(0.54, 0.36, 0.34);
    outSulc.push(0.45);
    outParcel.push(1);
    innerRimMap.set(outerV, iv);
    return iv;
  };
  for (const [u, v] of rimEdges) {
    const iu = getInnerRimVert(u);
    const iv = getInnerRimVert(v);
    outTris.push(u, iv, v, u, iu, iv);
  }

  const positions = new Float32Array(outPos);
  const tris = new Uint32Array(outTris);
  const colors = new Float32Array(outCol);
  const sulcus = new Float32Array(outSulc);
  const parcelIds = new Uint8Array(outParcel);

  if (computeOutwardRatio(positions, tris, 0, -0.3, -0.1) < 0.5) {
    flipWinding(tris);
  }

  // 2 gentle Taubin passes over non-rim vertices for silky marble-like classical sculpting smoothness!
  const rimSet = new Set([...edgeCrossMap.values(), ...innerRimMap.values()]);
  const adj = buildAdjacency(positions.length / 3, tris);
  const savedRimPos = new Map();
  for (const rv of rimSet) {
    savedRimPos.set(rv, [positions[rv * 3], positions[rv * 3 + 1], positions[rv * 3 + 2]]);
  }
  taubinSmooth(positions, adj, 2, 0.42, -0.44);
  for (const [rv, p] of savedRimPos.entries()) {
    positions[rv * 3] = p[0];
    positions[rv * 3 + 1] = p[1];
    positions[rv * 3 + 2] = p[2];
  }

  const normals = computeNormals(positions, tris);
  return { positions, normals, tris, sulcus, colors, parcelIds };
}

function main() {
  console.log('Loading MNI152 full head, brain, and brain_mask NIfTI volumes...');
  const headBuf = zlib.gunzipSync(fs.readFileSync(path.join(MNI_DIR, 'MNI152_T1_1mm.nii.gz')));
  const brainBuf = zlib.gunzipSync(fs.readFileSync(path.join(MNI_DIR, 'MNI152_T1_1mm_brain.nii.gz')));
  const maskBuf = zlib.gunzipSync(fs.readFileSync(path.join(MNI_DIR, 'MNI152_T1_1mm_brain_mask.nii.gz')));

  const headVol = new Int16Array(headBuf.buffer, headBuf.byteOffset + VOX_OFFSET, DIM_X * DIM_Y * DIM_Z);
  const brainVol = new Int16Array(brainBuf.buffer, brainBuf.byteOffset + VOX_OFFSET, DIM_X * DIM_Y * DIM_Z);
  const maskVol = new Uint8Array(maskBuf.buffer, maskBuf.byteOffset + VOX_OFFSET, DIM_X * DIM_Y * DIM_Z);

  fs.mkdirSync(OUT_LAYERS_DIR, { recursive: true });
  fs.mkdirSync(OUT_MNI_DIR, { recursive: true });

  // ==================== 1) Build Full-Head T1 MRI Volume (91x109x91, head only: mniZ >= -66mm) ====================
  console.log('Building 91x109x91 full-head T1 MRI volume (mni152_head_volume.bin)...');
  const vdx = DIM_X / 2; // 91
  const vdy = DIM_Y / 2; // 109
  const vdz = DIM_Z / 2; // 91
  const headMriOut = new Uint8Array(vdx * vdy * vdz);

  for (let k = 0; k < vdz; k++) {
    const mz = (k * 2 + 0.5) - 72;
    if (mz < -66) continue; // Head only — omit neck/body below chin/skull base
    for (let j = 0; j < vdy; j++) {
      for (let i = 0; i < vdx; i++) {
        let sum = 0;
        let nonZero = 0;
        for (let dk = 0; dk < 2; dk++) {
          for (let dj = 0; dj < 2; dj++) {
            for (let di = 0; di < 2; di++) {
              const v = headVol[idx1mm(i * 2 + di, j * 2 + dj, k * 2 + dk)];
              if (v > 650) nonZero++;
              sum += v;
            }
          }
        }
        const avg = sum / 8;
        let val = 0;
        if (nonZero >= 3 && avg > 650) {
          // Wide dynamic range capturing dark bone (700..1800), gray/white matter (3500..7800), and bright subcutaneous scalp
          const t = Math.max(0, Math.min(1, (avg - 650) / 7200));
          val = Math.round(16 + Math.pow(t, 0.85) * 239);
        }
        headMriOut[i + vdx * (j + vdy * k)] = val;
      }
    }
  }
  fs.writeFileSync(path.join(OUT_MNI_DIR, 'mni152_head_volume.bin'), headMriOut);
  console.log(`  Wrote public/mni/mni152_head_volume.bin (${(headMriOut.byteLength / 1024).toFixed(1)} KB)`);

  // ==================== 2) Sample Unified 2.7mm Grid covering Full Head ====================
  const STEP = 2.7;
  const I0 = 0, I1 = 181;
  const J0 = 0, J1 = 217;
  const K0 = 0, K1 = 181;
  const nx = Math.ceil((I1 - I0) / STEP) + 1;
  const ny = Math.ceil((J1 - J0) / STEP) + 1;
  const nz = Math.ceil((K1 - K0) / STEP) + 1;
  const total = nx * ny * nz;
  console.log(`Sampling ${nx}x${ny}x${nz} full-head grid at ${STEP}mm spacing...`);

  const gridToMni = (gx, gy, gz) => [
    90 - (I0 + gx * STEP),
    (J0 + gy * STEP) - 126,
    (K0 + gz * STEP) - 72,
  ];

  const maskBin = new Uint8Array(total);
  const headBin = new Uint8Array(total);
  const headScalar = new Float32Array(total);
  const brainScalar = new Float32Array(total);

  for (let z = 0; z < nz; z++) {
    const fk = K0 + z * STEP;
    const mz = fk - 72;
    for (let y = 0; y < ny; y++) {
      const fj = J0 + y * STEP;
      const my = fj - 126;
      for (let x = 0; x < nx; x++) {
        const fi = I0 + x * STEP;
        const idx = x + nx * (y + ny * z);
        const hv = sampleTrilinear(headVol, fi, fj, fk);
        const bv = sampleTrilinear(brainVol, fi, fj, fk);
        const mv = sampleTrilinear(maskVol, fi, fj, fk);

        // Trim head cleanly below chin/occipital base (gentle organic curve: lower anteriorly for jaw, higher posteriorly to omit neck)
        const baseCutoffZ = -63 + Math.max(0, (-22 - my) * 0.25);
        const inHeadCap = mz >= baseCutoffZ && z > 1 && z < nz - 2 && x > 1 && x < nx - 2 && y > 1 && y < ny - 2;

        if (mv > 0.45) maskBin[idx] = 1;
        if (inHeadCap && hv > 1050) headBin[idx] = 1;
        headScalar[idx] = inHeadCap ? hv : 0;
        brainScalar[idx] = mv > 0.3 ? bv : 0;
      }
    }
  }

  // Distance transforms in mm!
  console.log('Computing 3D distance transforms (brain outward & head inward)...');
  const distOutBrainMm = chamferDistance3D(maskBin, nx, ny, nz, false);
  for (let i = 0; i < total; i++) distOutBrainMm[i] *= STEP;

  // Seal the cranial/bone interior (<= 13mm from brain) inside headBin so exterior BFS
  // NEVER leaks through thin scalp skin into the dark T1 skull-bone band!
  for (let z = 0; z < nz; z++) {
    const mz = (K0 + z * STEP) - 72;
    for (let y = 0; y < ny; y++) {
      const my = (J0 + y * STEP) - 126;
      const baseCutoffZ = -63 + Math.max(0, (-22 - my) * 0.25);
      const inCap = mz >= baseCutoffZ && z > 1 && z < nz - 2 && y > 1 && y < ny - 2;
      if (!inCap) continue;
      for (let x = 2; x < nx - 2; x++) {
        const idx = x + nx * (y + ny * z);
        if (distOutBrainMm[idx] <= 13.0) headBin[idx] = 1;
      }
    }
  }

  // Fill any remaining nasal/oral airway pockets inside headBin before computing inward skin distance
  const headFillField = new Float32Array(total);
  for (let i = 0; i < total; i++) headFillField[i] = headBin[i];
  fillInteriorCavities(headFillField, nx, ny, nz, 0.5);
  const headSolidBin = new Uint8Array(total);
  for (let i = 0; i < total; i++) headSolidBin[i] = headFillField[i] >= 0.5 ? 1 : 0;

  const distInSkinMm = chamferDistance3D(headSolidBin, nx, ny, nz, true);
  for (let i = 0; i < total; i++) distInSkinMm[i] *= STEP;

  const layers = new Map();

  // -------------------- LAYER 1: PIAMADRE (conformal over brain surface) --------------------
  console.log('Extracting Layer 1: pia_mater...');
  const piaField = separableBlur3D(brainScalar, nx, ny, nz, 1);
  fillInteriorCavities(piaField, nx, ny, nz, 4200);
  const piaLayer = extractLayerFromField(
    piaField, nx, ny, nz, 4200, gridToMni, 3, 0.036,
    (sx, sy, sz) => 0.72 + 0.16 * Math.sin(sx * 14 + sz * 11) * Math.cos(sy * 13)
  );
  layers.set('pia_mater', piaLayer);

  // -------------------- LAYER 2: ARACNOIDES (bridges smoothly over sulci) --------------------
  console.log('Extracting Layer 2: arachnoid_mater...');
  const arachRaw = new Float32Array(total);
  for (let i = 0; i < total; i++) arachRaw[i] = 2.6 - distOutBrainMm[i];
  const arachField = separableBlur3D(arachRaw, nx, ny, nz, 2);
  const arachLayer = extractLayerFromField(
    arachField, nx, ny, nz, 0.0, gridToMni, 5, 0.012,
    (sx, sy, sz) => 0.7 + 0.18 * Math.sin(sx * 22 + sy * 18) * Math.sin(sz * 22 - sy * 15)
  );
  layers.set('arachnoid_mater', arachLayer);

  // -------------------- LAYER 3: DURAMADRE (+ Falx cerebri & Tentorium) --------------------
  console.log('Extracting Layer 3: dura_mater (+ Falx cerebri & Tentorium)...');
  const duraRaw = new Float32Array(total);
  for (let i = 0; i < total; i++) duraRaw[i] = 4.6 - distOutBrainMm[i];
  const duraField = separableBlur3D(duraRaw, nx, ny, nz, 2);
  const duraOuter = extractLayerFromField(
    duraField, nx, ny, nz, 0.0, gridToMni, 5, 0.012,
    (sx, sy, sz) => 0.8 - 0.12 * Math.abs(Math.sin(sz * 6 + sx * 5))
  );
  const falxTent = buildFalxAndTentorium();
  const duraMerged = mergeMeshParts(duraOuter, falxTent);
  duraMerged.normals = computeNormals(duraMerged.positions, duraMerged.tris);
  layers.set('dura_mater', duraMerged);

  // -------------------- LAYER 4: CRÁNEO REAL Z-ANATOMY (Neurocráneo, Viscerocráneo, Mandíbula y Dentadura) --------------------
  console.log('Packing Layer 4: cranium (Z-Anatomy complete anatomical skull)...');
  const craniumLayer = buildZAnatomyCranium();
  layers.set('cranium', craniumLayer);

  // -------------------- LAYER 5: PERIOSTIO (Pericráneo ajustado a la bóveda Z-Anatomy) --------------------
  console.log('Packing Layer 5: periosteum (Z-Anatomy cranial vault membrane)...');
  const periLayer = buildZAnatomyPeriosteum();
  layers.set('periosteum', periLayer);

  // -------------------- LAYER 6: CABEZA HUMANA SIMÉTRICA COMPLETA Z-ANATOMY (Piel, Párpados, Nariz, Boca, Orejas, Mentón) --------------------
  console.log('Packing Layer 6: head_skin (Z-Anatomy symmetrical craniofacial head bust)...');
  const headLayer = buildZAnatomyHeadSkin();
  layers.set('head_skin', headLayer);

  const HEAD_PARCELS = [
    'head_cranium',
    'head_eyelids',
    'head_nose',
    'head_mouth',
    'head_ears',
    'head_jaw',
  ];

  // ==================== 3) Quantize, Pack & Gzip to public/layers/head_layers.zbin ====================
  const chunks = [];
  let byteCursor = 0;
  const manifestRegions = {};
  let totalVerts = 0;
  let totalTris = 0;
  const align4 = (n) => (4 - (n % 4)) % 4;

  console.log('\nHead & Meninges Layer Summary:');
  console.log('ID              | Verts  | Tris   | Idx | Bounds X / Y / Z');
  console.log('----------------|--------|--------|-----|----------------------------------------');

  for (const [id, data] of layers.entries()) {
    const nV = data.positions.length / 3;
    const nIdx = data.tris.length;
    totalVerts += nV;
    totalTris += nIdx / 3;

    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
    let cx = 0, cy = 0, cz = 0;
    for (let v = 0; v < nV; v++) {
      const x = data.positions[v * 3], y = data.positions[v * 3 + 1], z = data.positions[v * 3 + 2];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      cx += x; cy += y; cz += z;
    }
    cx /= nV; cy /= nV; cz /= nV;

    const spanX = Math.max(1e-5, maxX - minX);
    const spanY = Math.max(1e-5, maxY - minY);
    const spanZ = Math.max(1e-5, maxZ - minZ);
    const posQ = new Int16Array(nV * 3);
    const normQ = new Int8Array(nV * 3);
    const sulcU8 = new Uint8Array(nV);

    for (let v = 0; v < nV; v++) {
      posQ[v * 3] = Math.round(Math.max(-1, Math.min(1, ((data.positions[v * 3] - minX) / spanX) * 2 - 1)) * 32767);
      posQ[v * 3 + 1] = Math.round(Math.max(-1, Math.min(1, ((data.positions[v * 3 + 1] - minY) / spanY) * 2 - 1)) * 32767);
      posQ[v * 3 + 2] = Math.round(Math.max(-1, Math.min(1, ((data.positions[v * 3 + 2] - minZ) / spanZ) * 2 - 1)) * 32767);

      normQ[v * 3] = Math.round(Math.max(-1, Math.min(1, data.normals[v * 3])) * 127);
      normQ[v * 3 + 1] = Math.round(Math.max(-1, Math.min(1, data.normals[v * 3 + 1])) * 127);
      normQ[v * 3 + 2] = Math.round(Math.max(-1, Math.min(1, data.normals[v * 3 + 2])) * 127);

      sulcU8[v] = Math.round(Math.max(0, Math.min(1, data.sulcus[v])) * 255);
    }

    const useU16 = nV <= 65535;
    const idxTyped = useU16 ? new Uint16Array(data.tris) : new Uint32Array(data.tris);

    const posBuf = Buffer.from(posQ.buffer);
    const posPad = Buffer.alloc(align4(posBuf.length));
    const normBuf = Buffer.from(normQ.buffer);
    const normPad = Buffer.alloc(align4(normBuf.length));
    const sulcBuf = Buffer.from(sulcU8.buffer);
    const sulcPad = Buffer.alloc(align4(sulcBuf.length));
    const idxBuf = Buffer.from(idxTyped.buffer);
    const idxPad = Buffer.alloc(align4(idxBuf.length));

    const posOffset = byteCursor; byteCursor += posBuf.length + posPad.length;
    const normOffset = byteCursor; byteCursor += normBuf.length + normPad.length;
    const sulcOffset = byteCursor; byteCursor += sulcBuf.length + sulcPad.length;
    const idxOffset = byteCursor; byteCursor += idxBuf.length + idxPad.length;

    chunks.push(posBuf, posPad, normBuf, normPad, sulcBuf, sulcPad, idxBuf, idxPad);

    let colorOffset = -1;
    if (data.colors) {
      const colU8 = new Uint8Array(nV * 3);
      for (let i = 0; i < nV * 3; i++) {
        colU8[i] = Math.round(Math.max(0, Math.min(1, data.colors[i])) * 255);
      }
      const colBuf = Buffer.from(colU8.buffer);
      const colPad = Buffer.alloc(align4(colBuf.length));
      colorOffset = byteCursor; byteCursor += colBuf.length + colPad.length;
      chunks.push(colBuf, colPad);
    }

    let parcelOffset = -1;
    if (data.parcelIds) {
      const pBuf = Buffer.from(data.parcelIds.buffer);
      const pPad = Buffer.alloc(align4(pBuf.length));
      parcelOffset = byteCursor; byteCursor += pBuf.length + pPad.length;
      chunks.push(pBuf, pPad);
    }

    manifestRegions[id] = {
      vertexCount: nV,
      indexCount: nIdx,
      indexType: useU16 ? 'u16' : 'u32',
      posOffset,
      normOffset,
      sulcOffset,
      idxOffset,
      colorOffset,
      parcelOffset,
      bounds: {
        min: [Number(minX.toFixed(4)), Number(minY.toFixed(4)), Number(minZ.toFixed(4))],
        max: [Number(maxX.toFixed(4)), Number(maxY.toFixed(4)), Number(maxZ.toFixed(4))],
      },
      centroid: [Number(cx.toFixed(3)), Number(cy.toFixed(3)), Number(cz.toFixed(3))],
    };

    console.log(
      `${id.padEnd(15)} | ${String(nV).padStart(6)} | ${String(nIdx / 3).padStart(6)} | ${useU16 ? 'u16' : 'u32'} | [${minX.toFixed(2)},${maxX.toFixed(2)}] [${minY.toFixed(2)},${maxY.toFixed(2)}] [${minZ.toFixed(2)},${maxZ.toFixed(2)}]`
    );
  }

  const rawBin = Buffer.concat(chunks);
  const gzBin = zlib.gzipSync(rawBin, { level: 6 });
  fs.writeFileSync(path.join(OUT_LAYERS_DIR, 'head_layers.zbin'), gzBin);

  const manifest = {
    source: 'MNI152_T1_1mm.nii.gz (Meninges) + Z-Anatomy CC BY-SA 4.0 (Cranium, Periosteum & Symmetrical Head)',
    totalVertices: totalVerts,
    totalTriangles: totalTris,
    rawBytes: rawBin.length,
    compressedBytes: gzBin.length,
    meshFile: 'head_layers.zbin',
    parcels: HEAD_PARCELS,
    regions: manifestRegions,
  };
  fs.writeFileSync(
    path.join(OUT_LAYERS_DIR, 'head_layers_manifest.json'),
    JSON.stringify(manifest, null, 2)
  );

  console.log(
    `\nDone! ${totalVerts.toLocaleString()} verts, ${totalTris.toLocaleString()} tris. Raw ${(rawBin.length / 1048576).toFixed(2)} MB -> head_layers.zbin ${(gzBin.length / 1048576).toFixed(2)} MB`
  );
}

main();
