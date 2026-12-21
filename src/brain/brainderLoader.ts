import * as THREE from 'three';
import type { RegionGeometryResult } from './brainGeometry';
import { MniManifest, MniVolumeData } from './mniLoader';

export interface BrainderRegionMeta {
  vertexCount: number;
  indexCount: number;
  indexType: 'u16' | 'u32';
  posOffset: number;
  normOffset: number;
  sulcOffset: number;
  parcelOffset: number;
  idxOffset: number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
  centroid: [number, number, number];
}

export interface BrainderManifest {
  source: string;
  totalVertices: number;
  totalTriangles: number;
  rawBytes: number;
  compressedBytes: number;
  meshFile: string;
  parcels: string[];
  regions: Record<string, BrainderRegionMeta>;
}

export interface LoadedBrainderData {
  manifest: BrainderManifest;
  geometries: Record<string, RegionGeometryResult>;
  parcelTable: string[];
  volume: MniVolumeData | null;
}

async function gunzipResponse(res: Response): Promise<ArrayBuffer> {
  if (!res.body || typeof DecompressionStream === 'undefined') {
    throw new Error('Browser does not support DecompressionStream("gzip")');
  }
  const stream = res.body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

export async function loadBrainderData(): Promise<LoadedBrainderData> {
  const base = import.meta.env.BASE_URL;
  const [manifestRes, zbinRes, mniManRes, mniVolRes] = await Promise.all([
    fetch(`${base}brainder/brainder_manifest.json`),
    fetch(`${base}brainder/brainder_brain.zbin`),
    fetch(`${base}mni/mni152_manifest.json`).catch(() => null),
    fetch(`${base}mni/mni152_volume.bin`).catch(() => null),
  ]);

  if (!manifestRes.ok || !zbinRes.ok) {
    throw new Error('Failed to load FreeSurfer Brainder atlas assets from /brainder/');
  }

  const [manifest, rawBuf] = await Promise.all([
    manifestRes.json() as Promise<BrainderManifest>,
    gunzipResponse(zbinRes),
  ]);

  let volume: MniVolumeData | null = null;
  if (mniManRes && mniManRes.ok && mniVolRes && mniVolRes.ok) {
    const [mniMan, volBuf] = await Promise.all([
      mniManRes.json() as Promise<MniManifest>,
      mniVolRes.arrayBuffer(),
    ]);
    volume = new MniVolumeData(mniMan, new Uint8Array(volBuf));
  }

  const geometries: Record<string, RegionGeometryResult> = {};

  for (const [id, meta] of Object.entries(manifest.regions)) {
    const nV = meta.vertexCount;
    const posQ = new Int16Array(rawBuf, meta.posOffset, nV * 3);
    const normQ = new Int8Array(rawBuf, meta.normOffset, nV * 3);
    const sulcU8 = new Uint8Array(rawBuf, meta.sulcOffset, nV);
    const parcelU8 = new Uint8Array(rawBuf, meta.parcelOffset, nV);

    const positions = new Float32Array(nV * 3);
    const normals = new Float32Array(nV * 3);
    const sulcusAttr = new Float32Array(nV);
    const interiorAttr = new Float32Array(nV); // 0 everywhere for real FreeSurfer surfaces
    const parcelIdAttr = new Uint8Array(parcelU8);

    const [minX, minY, minZ] = meta.bounds.min;
    const [maxX, maxY, maxZ] = meta.bounds.max;
    const halfX = (maxX - minX) * 0.5;
    const halfY = (maxY - minY) * 0.5;
    const halfZ = (maxZ - minZ) * 0.5;
    const midX = minX + halfX;
    const midY = minY + halfY;
    const midZ = minZ + halfZ;

    for (let v = 0; v < nV; v++) {
      positions[v * 3] = midX + (posQ[v * 3] / 32767) * halfX;
      positions[v * 3 + 1] = midY + (posQ[v * 3 + 1] / 32767) * halfY;
      positions[v * 3 + 2] = midZ + (posQ[v * 3 + 2] / 32767) * halfZ;

      const nx = normQ[v * 3] / 127;
      const ny = normQ[v * 3 + 1] / 127;
      const nz = normQ[v * 3 + 2] / 127;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      normals[v * 3] = nx / nLen;
      normals[v * 3 + 1] = ny / nLen;
      normals[v * 3 + 2] = nz / nLen;

      sulcusAttr[v] = sulcU8[v] / 255;
    }

    const indices =
      meta.indexType === 'u16'
        ? new Uint16Array(new Uint16Array(rawBuf, meta.idxOffset, meta.indexCount))
        : new Uint32Array(new Uint32Array(rawBuf, meta.idxOffset, meta.indexCount));

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    geometries[id] = { geometry, sulcusAttr, interiorAttr, parcelIdAttr };
  }

  return {
    manifest,
    geometries,
    parcelTable: manifest.parcels,
    volume,
  };
}
