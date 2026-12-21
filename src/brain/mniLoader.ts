import * as THREE from 'three';
import type { RegionGeometryResult } from './brainGeometry';

export interface MniRegionMeta {
  vertexCount: number;
  indexCount: number;
  posOffset: number;
  normOffset: number;
  sulcOffset: number;
  intOffset: number;
  idxOffset: number;
  centroid: [number, number, number];
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

export interface MniManifest {
  source: string;
  scale: number;
  mniZOffset: number;
  mniYOffset: number;
  volume: {
    dims: [number, number, number];
    voxelSizeMm: number;
    mniOrigin: [number, number, number];
    file: string;
  };
  meshFile: string;
  totalBytes: number;
  regions: Record<string, MniRegionMeta>;
}

export type MniSliceAxis = 'sagittal' | 'coronal' | 'axial';

export interface MniSliceResult {
  canvas: HTMLCanvasElement;
  mniMm: number;
  worldWidth: number;
  worldHeight: number;
  worldCenter: [number, number, number];
  rotation: [number, number, number];
}

export class MniVolumeData {
  public readonly dims: [number, number, number];
  public readonly voxelSizeMm: number;
  public readonly mniOrigin: [number, number, number];
  public readonly scale: number;
  public readonly mniYOffset: number;
  public readonly mniZOffset: number;
  public readonly data: Uint8Array;

  private canvasCache = new Map<MniSliceAxis, HTMLCanvasElement>();

  constructor(manifest: MniManifest, data: Uint8Array) {
    this.dims = manifest.volume.dims;
    this.voxelSizeMm = manifest.volume.voxelSizeMm;
    this.mniOrigin = manifest.volume.mniOrigin;
    this.scale = manifest.scale;
    this.mniYOffset = manifest.mniYOffset;
    this.mniZOffset = manifest.mniZOffset;
    this.data = data;
  }

  private getCanvas(axis: MniSliceAxis, width: number, height: number): HTMLCanvasElement {
    let canvas = this.canvasCache.get(axis);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      this.canvasCache.set(axis, canvas);
    } else if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return canvas;
  }

  /**
   * Maps a voxel center index along each axis to MNI mm, matching process-mni152.mjs.
   */
  private voxelToMniX(i: number): number {
    return this.mniOrigin[0] - (i * this.voxelSizeMm + 0.5);
  }
  private voxelToMniY(j: number): number {
    return this.mniOrigin[1] + (j * this.voxelSizeMm + 0.5);
  }
  private voxelToMniZ(k: number): number {
    return this.mniOrigin[2] + (k * this.voxelSizeMm + 0.5);
  }

  /**
   * Renders a real MNI152 T1 MRI slice aligned in millimeters to the 3D scene clip plane.
   */
  public renderSlice(axis: MniSliceAxis, scenePos: number): MniSliceResult {
    const [dx, dy, dz] = this.dims;
    const S = this.scale;
    const strideY = dx;
    const strideZ = dx * dy;

    const minSceneX = -this.voxelToMniX(0) * S;
    const maxSceneX = -this.voxelToMniX(dx - 1) * S;
    const minSceneY = (this.voxelToMniZ(0) + this.mniZOffset) * S;
    const maxSceneY = (this.voxelToMniZ(dz - 1) + this.mniZOffset) * S;
    const minSceneZ = (this.voxelToMniY(0) + this.mniYOffset) * S;
    const maxSceneZ = (this.voxelToMniY(dy - 1) + this.mniYOffset) * S;

    const spanX = maxSceneX - minSceneX;
    const spanY = maxSceneY - minSceneY;
    const spanZ = maxSceneZ - minSceneZ;

    // Add 1 voxel edge padding to world width/height so edge pixels match full cell centers
    const vWorld = this.voxelSizeMm * S;

    let width = 0;
    let height = 0;
    let mniMm = 0;
    let worldWidth = 0;
    let worldHeight = 0;
    let worldCenter: [number, number, number] = [0, 0, 0];
    let rotation: [number, number, number] = [0, 0, 0];

    let canvas: HTMLCanvasElement;
    if (axis === 'sagittal') {
      // Fixed X (voxel i). Plane R_y(-90°): local +X -> world +Z (anterior right), local +Y -> world +Y (superior up)
      mniMm = -scenePos / S;
      const fi = (this.mniOrigin[0] - mniMm - 0.5) / this.voxelSizeMm;
      const i = Math.max(0, Math.min(dx - 1, Math.round(fi)));
      width = dy;
      height = dz;
      canvas = this.getCanvas(axis, width, height);
      const ctx = canvas.getContext('2d')!;
      const img = ctx.createImageData(width, height);
      const px = img.data;

      for (let py = 0; py < height; py++) {
        const k = dz - 1 - py;
        const kOff = k * strideZ;
        for (let x = 0; x < width; x++) {
          const j = x;
          const v = this.data[i + j * strideY + kOff];
          const p = (py * width + x) * 4;
          if (v > 0) {
            // Subtle crisp medical T1 ramp with cool tint in bright white matter
            px[p] = Math.min(255, Math.round(v * 0.98));
            px[p + 1] = Math.min(255, Math.round(v * 1.0));
            px[p + 2] = Math.min(255, Math.round(v * 1.05));
            px[p + 3] = 255;
          } else {
            px[p + 3] = 0;
          }
        }
      }
      ctx.putImageData(img, 0, 0);

      worldWidth = spanZ + vWorld;
      worldHeight = spanY + vWorld;
      worldCenter = [scenePos, (minSceneY + maxSceneY) * 0.5, (minSceneZ + maxSceneZ) * 0.5];
      rotation = [0, -Math.PI / 2, 0];
    } else if (axis === 'coronal') {
      // Fixed Z (voxel j). Plane unrotated: local +X -> world +X, local +Y -> world +Y (superior up)
      mniMm = scenePos / S - this.mniYOffset;
      const fj = (mniMm - this.mniOrigin[1] - 0.5) / this.voxelSizeMm;
      const j = Math.max(0, Math.min(dy - 1, Math.round(fj)));
      width = dx;
      height = dz;
      canvas = this.getCanvas(axis, width, height);
      const ctx = canvas.getContext('2d')!;
      const img = ctx.createImageData(width, height);
      const px = img.data;
      const jOff = j * strideY;

      for (let py = 0; py < height; py++) {
        const k = dz - 1 - py;
        const kOff = k * strideZ;
        for (let x = 0; x < width; x++) {
          const i = x;
          const v = this.data[i + jOff + kOff];
          const p = (py * width + x) * 4;
          if (v > 0) {
            px[p] = Math.min(255, Math.round(v * 0.98));
            px[p + 1] = Math.min(255, Math.round(v * 1.0));
            px[p + 2] = Math.min(255, Math.round(v * 1.05));
            px[p + 3] = 255;
          } else {
            px[p + 3] = 0;
          }
        }
      }
      ctx.putImageData(img, 0, 0);

      worldWidth = spanX + vWorld;
      worldHeight = spanY + vWorld;
      worldCenter = [(minSceneX + maxSceneX) * 0.5, (minSceneY + maxSceneY) * 0.5, scenePos];
      rotation = [0, 0, 0];
    } else {
      // Axial: fixed Y (voxel k). Plane R_x(+90°): local +X -> world +X, local +Y -> world +Z (anterior up)
      mniMm = scenePos / S - this.mniZOffset;
      const fk = (mniMm - this.mniOrigin[2] - 0.5) / this.voxelSizeMm;
      const k = Math.max(0, Math.min(dz - 1, Math.round(fk)));
      width = dx;
      height = dy;
      canvas = this.getCanvas(axis, width, height);
      const ctx = canvas.getContext('2d')!;
      const img = ctx.createImageData(width, height);
      const px = img.data;
      const kOff = k * strideZ;

      for (let py = 0; py < height; py++) {
        const j = dy - 1 - py;
        const jOff = j * strideY;
        for (let x = 0; x < width; x++) {
          const i = x;
          const v = this.data[i + jOff + kOff];
          const p = (py * width + x) * 4;
          if (v > 0) {
            px[p] = Math.min(255, Math.round(v * 0.98));
            px[p + 1] = Math.min(255, Math.round(v * 1.0));
            px[p + 2] = Math.min(255, Math.round(v * 1.05));
            px[p + 3] = 255;
          } else {
            px[p + 3] = 0;
          }
        }
      }
      ctx.putImageData(img, 0, 0);

      worldWidth = spanX + vWorld;
      worldHeight = spanZ + vWorld;
      worldCenter = [(minSceneX + maxSceneX) * 0.5, scenePos, (minSceneZ + maxSceneZ) * 0.5];
      rotation = [Math.PI / 2, 0, 0];
    }

    return {
      canvas,
      mniMm: Math.round(mniMm),
      worldWidth,
      worldHeight,
      worldCenter,
      rotation,
    };
  }
}

export interface LoadedMni152Data {
  manifest: MniManifest;
  geometries: Record<string, RegionGeometryResult>;
  volume: MniVolumeData;
}

export async function loadMni152Data(): Promise<LoadedMni152Data> {
  const base = import.meta.env.BASE_URL;
  const [manifestRes, meshRes, volRes] = await Promise.all([
    fetch(`${base}mni/mni152_manifest.json`),
    fetch(`${base}mni/mni152_brain.bin`),
    fetch(`${base}mni/mni152_volume.bin`),
  ]);

  if (!manifestRes.ok || !meshRes.ok || !volRes.ok) {
    throw new Error('Failed to load MNI152 atlas assets from /mni/');
  }

  const [manifest, meshBuf, volBuf] = await Promise.all([
    manifestRes.json() as Promise<MniManifest>,
    meshRes.arrayBuffer(),
    volRes.arrayBuffer(),
  ]);

  const geometries: Record<string, RegionGeometryResult> = {};

  for (const [id, meta] of Object.entries(manifest.regions)) {
    const posSlice = new Float32Array(meshBuf, meta.posOffset, meta.vertexCount * 3);
    const normSlice = new Float32Array(meshBuf, meta.normOffset, meta.vertexCount * 3);
    const sulcU8 = new Uint8Array(meshBuf, meta.sulcOffset, meta.vertexCount);
    const intU8 = new Uint8Array(meshBuf, meta.intOffset, meta.vertexCount);
    const idxSlice = new Uint32Array(meshBuf, meta.idxOffset, meta.indexCount);

    // Copy into standalone TypedArrays so geometry owns its buffers cleanly
    const positions = new Float32Array(posSlice);
    const normals = new Float32Array(normSlice);
    const indices = new Uint32Array(idxSlice);
    const sulcusAttr = new Float32Array(meta.vertexCount);
    const interiorAttr = new Float32Array(meta.vertexCount);

    for (let i = 0; i < meta.vertexCount; i++) {
      sulcusAttr[i] = sulcU8[i] / 255;
      interiorAttr[i] = intU8[i];
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    geometries[id] = { geometry, sulcusAttr, interiorAttr };
  }

  const volume = new MniVolumeData(manifest, new Uint8Array(volBuf));

  return { manifest, geometries, volume };
}
