import * as THREE from 'three';
import type { RegionGeometryResult } from './brainGeometry';
import { MniManifest, MniVolumeData } from './mniLoader';

export interface HeadLayerMeta {
  vertexCount: number;
  indexCount: number;
  indexType: 'u16' | 'u32';
  posOffset: number;
  normOffset: number;
  sulcOffset: number;
  idxOffset: number;
  colorOffset?: number;
  parcelOffset?: number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
  centroid: [number, number, number];
}

export interface HeadLayersManifest {
  source: string;
  totalVertices: number;
  totalTriangles: number;
  rawBytes: number;
  compressedBytes: number;
  meshFile: string;
  parcels?: string[];
  regions: Record<string, HeadLayerMeta>;
}

export interface LoadedHeadLayersData {
  manifest: HeadLayersManifest;
  geometries: Record<string, RegionGeometryResult>;
  parcels: string[];
  headVolume: MniVolumeData | null;
}

async function gunzipResponse(res: Response): Promise<ArrayBuffer> {
  if (!res.body || typeof DecompressionStream === 'undefined') {
    throw new Error('Browser does not support DecompressionStream("gzip")');
  }
  const stream = res.body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

export async function loadHeadLayersData(): Promise<LoadedHeadLayersData> {
  const base = import.meta.env.BASE_URL;
  const [manifestRes, zbinRes, mniManRes, headVolRes] = await Promise.all([
    fetch(`${base}layers/head_layers_manifest.json`),
    fetch(`${base}layers/head_layers.zbin`),
    fetch(`${base}mni/mni152_manifest.json`).catch(() => null),
    fetch(`${base}mni/mni152_head_volume.bin`).catch(() => null),
  ]);

  if (!manifestRes.ok || !zbinRes.ok) {
    throw new Error('Failed to load head & meninges layer assets from /layers/');
  }

  const [manifest, rawBuf] = await Promise.all([
    manifestRes.json() as Promise<HeadLayersManifest>,
    gunzipResponse(zbinRes),
  ]);

  let headVolume: MniVolumeData | null = null;
  if (mniManRes && mniManRes.ok && headVolRes && headVolRes.ok) {
    const [mniMan, volBuf] = await Promise.all([
      mniManRes.json() as Promise<MniManifest>,
      headVolRes.arrayBuffer(),
    ]);
    headVolume = new MniVolumeData(mniMan, new Uint8Array(volBuf));
  }

  const geometries: Record<string, RegionGeometryResult> = {};

  for (const [id, meta] of Object.entries(manifest.regions)) {
    const nV = meta.vertexCount;
    const posQ = new Int16Array(rawBuf, meta.posOffset, nV * 3);
    const normQ = new Int8Array(rawBuf, meta.normOffset, nV * 3);
    const sulcU8 = new Uint8Array(rawBuf, meta.sulcOffset, nV);

    const positions = new Float32Array(nV * 3);
    const normals = new Float32Array(nV * 3);
    const sulcusAttr = new Float32Array(nV);
    const interiorAttr = new Float32Array(nV);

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

    let customColors: Float32Array | undefined;
    if (meta.colorOffset !== undefined && meta.colorOffset >= 0) {
      const colU8 = new Uint8Array(rawBuf, meta.colorOffset, nV * 3);
      customColors = new Float32Array(nV * 3);
      for (let i = 0; i < nV * 3; i++) {
        customColors[i] = colU8[i] / 255;
      }
    }

    let parcelIdAttr: Uint8Array | undefined;
    if (meta.parcelOffset !== undefined && meta.parcelOffset >= 0) {
      parcelIdAttr = new Uint8Array(new Uint8Array(rawBuf, meta.parcelOffset, nV));
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    geometries[id] = { geometry, sulcusAttr, interiorAttr, customColors, parcelIdAttr };
  }

  return { manifest, geometries, parcels: manifest.parcels ?? [], headVolume };
}
