import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  BRAIN_REGIONS,
  BrainRegionInfo,
  FUNCTIONAL_SCENARIOS,
  FunctionalScenario,
  NEURAL_PATHWAYS,
  REGION_MAP,
} from '../data/brainData';
import {
  RegionGeometryResult,
  applyParcelVertexColors,
  applyRegionVertexColors,
  buildBrainstemGeometry,
  buildCerebellumGeometry,
  buildCorpusCallosumGeometry,
  buildHemisphereLobes,
  buildHippocampusGeometry,
  buildHypothalamusGeometry,
  buildThalamusGeometry,
} from './brainGeometry';
import { getParcelColor } from '../data/dkParcels';
import { loadBrainderData } from './brainderLoader';
import { loadHeadLayersData } from './headLayersLoader';
import {
  OPTIC_PARCELS,
  buildChoroidPlexus,
  buildCircleOfWillis,
  buildEyesAndOpticPathway,
  buildFornixAndMammillary,
  buildOlfactorySystem,
  buildPinealGland,
  buildPituitaryGland,
} from './encephalicOrgans';
import {
  MniSliceAxis,
  MniVolumeData,
  loadMni152Data,
} from './mniLoader';

export type RenderMode = 'functional' | 'atlas' | 'anatomical' | 'xray' | 'wireframe';
export type SliceAxis = 'none' | 'sagittal' | 'coronal' | 'axial';
export type CameraPreset =
  | 'lateral-left'
  | 'lateral-right'
  | 'frontal'
  | 'posterior'
  | 'superior'
  | 'inferior'
  | 'reset';

interface RegionEntry {
  info: BrainRegionInfo;
  geoResult: RegionGeometryResult;
  mesh: THREE.Mesh;
  material: THREE.MeshPhysicalMaterial;
  holoMaterial: THREE.ShaderMaterial;
  visible: boolean;
  targetPos: THREE.Vector3;
}

interface TractPulse {
  mesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  pathwayId: string;
  phase: number;
  speed: number;
}

interface PathwayEntry {
  id: string;
  fromRegion: string;
  toRegion: string;
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  curve: THREE.CatmullRomCurve3;
  baseColor: THREE.Color;
}

export interface MniSliceUpdate {
  axis: SliceAxis;
  canvas: HTMLCanvasElement | null;
  mniMm: number;
}

export interface BrainSceneCallbacks {
  onHoverRegion: (
    region: BrainRegionInfo | null,
    parcelKey: string | null,
    x: number,
    y: number
  ) => void;
  onSelectRegion: (region: BrainRegionInfo | null, parcelKey: string | null) => void;
  onAtlasLoaded?: (info: { label: string; isBrainder: boolean; triangleCount: number }) => void;
  onSliceUpdated?: (update: MniSliceUpdate) => void;
}

export class BrainScene {
  private container: HTMLElement;
  private labelsLayer: HTMLElement;
  private callbacks: BrainSceneCallbacks;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private brainRoot: THREE.Group;
  private tractsGroup: THREE.Group;
  private sliceRingMesh: THREE.Mesh;
  private mriSliceMesh: THREE.Mesh;
  private mriSliceMaterial: THREE.MeshBasicMaterial;
  private mriSliceTexture: THREE.CanvasTexture | null = null;
  private mniVolume: MniVolumeData | null = null;
  private mniHeadVolume: MniVolumeData | null = null;
  private showMriPlane = true;
  private protectiveOpacityScale = 0.68;
  private layerPeelLevel = 0;

  private regions = new Map<string, RegionEntry>();
  private parcelTable: string[] = [];
  private pathways: PathwayEntry[] = [];
  private pulses: TractPulse[] = [];
  private labelElements = new Map<string, HTMLButtonElement>();
  private lastHoverRaycastTime = 0;
  private scratchBox = new THREE.Box3();

  // State
  private renderMode: RenderMode = 'functional';
  private explodeAmount = 0;
  private cortexOpacity = 1;
  private sliceAxis: SliceAxis = 'none';
  private slicePosition = 0;
  private sliceInvert = false;
  private clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
  private showLabels = false;
  private showTracts = true;
  private autoRotate = true;

  private hoveredId: string | null = null;
  private selectedId: string | null = null;
  private activeScenario: FunctionalScenario = FUNCTIONAL_SCENARIOS[0];
  private isolatedId: string | null = null;
  private holoTimeUniform = { value: 0 };

  // Camera animation state
  private camAnim: {
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    elapsed: number;
    duration: number;
  } | null = null;

  // Pointer tracking for distinguishing click vs drag
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private isPointerDown = false;

  // Background particles
  private particles!: THREE.Points;

  private clock = new THREE.Clock();
  private animFrameId = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    labelsLayer: HTMLElement,
    callbacks: BrainSceneCallbacks
  ) {
    this.container = container;
    this.labelsLayer = labelsLayer;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x060913, 0.032);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    this.camera.position.set(6.4, 2.0, 4.6);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.localClippingEnabled = true;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 2.2;
    this.controls.maxDistance = 17.5;
    this.controls.autoRotate = this.autoRotate;
    this.controls.autoRotateSpeed = 0.55;
    this.controls.target.set(0, -0.08, 0);

    // Cancel camera animation when user manually interacts
    this.controls.addEventListener('start', () => {
      this.camAnim = null;
    });

    this.brainRoot = new THREE.Group();
    this.scene.add(this.brainRoot);

    this.tractsGroup = new THREE.Group();
    this.brainRoot.add(this.tractsGroup);

    this.setupLighting();
    this.setupBackgroundParticles();
    this.sliceRingMesh = this.createSliceIndicator();
    this.scene.add(this.sliceRingMesh);

    this.mriSliceMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
      depthWrite: true,
    });
    this.mriSliceMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mriSliceMaterial);
    this.mriSliceMesh.visible = false;
    this.mriSliceMesh.renderOrder = 5;
    this.scene.add(this.mriSliceMesh);

    this.buildBrainMeshes();
    this.buildNeuralPathways();
    this.createLabelElements();

    // Load ultra-HD FreeSurfer Brainder atlas (68 DK cortical areas + real subcortical) + MNI152 T1 MRI volume
    void this.initAtlasUpgrade();

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.animate();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.85);
    this.scene.add(hemi);

    // Main warm-white studio key light
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.65);
    keyLight.position.set(6, 8, 7);
    this.scene.add(keyLight);

    // Cool scientific rim light from opposite side to accentuate gyri contours
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(-7, 4, -6);
    this.scene.add(rimLight);

    // Subtle magenta-violet under-fill to reveal cerebellum & brainstem cleanly
    const underLight = new THREE.DirectionalLight(0xc084fc, 0.45);
    underLight.position.set(1, -6, 3);
    this.scene.add(underLight);

    // Soft front camera-axis fill
    const fillLight = new THREE.PointLight(0x93c5fd, 0.55, 22);
    fillLight.position.set(0, 1.5, 6.5);
    this.scene.add(fillLight);
  }

  private setupBackgroundParticles(): void {
    const count = 240;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c1 = new THREE.Color('#38bdf8');
    const c2 = new THREE.Color('#a78bfa');
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const r = 6.5 + Math.random() * 14;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      tmp.copy(c1).lerp(c2, Math.random());
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.055,
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.particles = new THREE.Points(geo, mat);
    this.scene.add(this.particles);
  }

  private createHoloMaterial(info: BrainRegionInfo): THREE.ShaderMaterial {
    const baseHex = info.isCortex ? '#0ea5e9' : info.functionalColor;
    const rimHex = info.isCortex ? '#7dd3fc' : '#f8fafc';
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.holoTimeUniform,
        uBaseColor: { value: new THREE.Color(baseHex) },
        uRimColor: { value: new THREE.Color(rimHex) },
        uAccentColor: { value: new THREE.Color(0x000000) },
        uAccentStrength: { value: 0 },
        uOpacity: { value: info.isCortex ? 0.58 : 0.86 },
        uIsCortex: { value: info.isCortex ? 1.0 : 0.0 },
      },
      vertexShader: /* glsl */ `
        #include <common>
        #include <clipping_planes_pars_vertex>
        varying vec3 vWorldPos;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        varying float vShade;
        void main() {
          #include <begin_vertex>
          vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
          vWorldPos = worldPosition.xyz;
          vec4 mvPosition = viewMatrix * worldPosition;
          vViewNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPosition.xyz);
          vShade = dot(color.rgb, vec3(0.299, 0.587, 0.114));
          gl_Position = projectionMatrix * mvPosition;
          #include <clipping_planes_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <clipping_planes_pars_fragment>
        uniform float uTime;
        uniform vec3 uBaseColor;
        uniform vec3 uRimColor;
        uniform vec3 uAccentColor;
        uniform float uAccentStrength;
        uniform float uOpacity;
        uniform float uIsCortex;
        varying vec3 vWorldPos;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        varying float vShade;
        void main() {
          #include <clipping_planes_fragment>
          vec3 N = normalize(vViewNormal);
          if (!gl_FrontFacing) N = -N;
          vec3 V = normalize(vViewDir);
          float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
          float fresnel = pow(1.0 - ndotv, 2.0);

          // Procedural crisp holographic scanlines + subtle contour grid (zero GL_LINES overhead!)
          float lineY = smoothstep(0.41, 0.49, abs(fract(vWorldPos.y * 13.0) - 0.5));
          float lineXZ = smoothstep(0.43, 0.495, abs(fract((vWorldPos.x + vWorldPos.z) * 8.5) - 0.5));
          float grid = max(lineY * 0.55, lineXZ * 0.35);

          // Gentle animated scan beam sweeping vertically
          float scanWave = pow(0.5 + 0.5 * sin(vWorldPos.y * 5.2 - uTime * 2.4), 10.0) * 0.42;

          // Combine base depth + sulcal detail + Fresnel rim + holographic grid
          float sulcBoost = mix(0.42, 1.15, clamp(vShade * 1.4, 0.0, 1.0));
          vec3 col = uBaseColor * (0.35 + 0.55 * sulcBoost);
          col = mix(col, uRimColor, clamp(fresnel * 0.85 + grid * 0.45 + scanWave, 0.0, 1.0));
          col = mix(col, uAccentColor * 1.35 + vec3(0.18), clamp(uAccentStrength, 0.0, 0.88));

          float alphaBase = mix(0.24, 0.52, 1.0 - uIsCortex);
          float alpha = clamp((alphaBase + fresnel * 0.62 + grid * 0.24 + scanWave * 0.3 + uAccentStrength * 0.32) * uOpacity, 0.08, 0.96);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      clipping: true,
      clippingPlanes: this.sliceAxis === 'none' ? [] : [this.clipPlane],
    });
  }

  private createRegionEntry(info: BrainRegionInfo, geoResult: RegionGeometryResult): RegionEntry {
    applyRegionVertexColors(
      geoResult,
      info.functionalColor,
      this.darkenHex(info.functionalColor, 0.36)
    );

    const isEye = info.id === 'eyes_optic';
    const isProt = Boolean(info.isProtectiveLayer);

    const material = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: info.isFluid ? 0.16 : isEye ? 0.18 : isProt ? 0.42 : info.isCortex ? 0.5 : 0.44,
      metalness: 0.04,
      clearcoat: info.isFluid ? 0.75 : isEye ? 0.92 : isProt ? 0.32 : info.isCortex ? 0.28 : 0.22,
      clearcoatRoughness: info.isFluid || isEye ? 0.12 : 0.42,
      side: THREE.DoubleSide,
      transparent: Boolean(info.isFluid || isProt),
      opacity: info.isFluid ? 0.56 : isProt ? (info.defaultOpacity ?? 0.38) : 1,
      depthWrite: !info.isFluid && !isProt,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      clippingPlanes: this.sliceAxis === 'none' ? [] : [this.clipPlane],
    });

    const holoMaterial = this.createHoloMaterial(info);
    const initialVisible = info.defaultVisible !== undefined ? info.defaultVisible : true;

    const mesh = new THREE.Mesh(
      geoResult.geometry,
      this.renderMode === 'wireframe' ? holoMaterial : material
    );
    mesh.userData.regionId = info.id;
    mesh.visible = initialVisible;
    mesh.renderOrder = isProt ? 10 + (info.layerOrder ?? 0) : info.isCortex ? 2 : 1;

    const [ox, oy, oz] = info.explodeOffset;
    const targetPos = new THREE.Vector3(
      ox * this.explodeAmount * 1.15,
      oy * this.explodeAmount * 1.15,
      oz * this.explodeAmount * 1.15
    );
    mesh.position.copy(targetPos);

    this.brainRoot.add(mesh);
    const entry: RegionEntry = {
      info,
      geoResult,
      mesh,
      material,
      holoMaterial,
      visible: initialVisible,
      targetPos,
    };
    this.regions.set(info.id, entry);
    return entry;
  }

  private async initAtlasUpgrade(): Promise<void> {
    // Load protective head/skull/meninges layers + full-head MRI volume in parallel
    const headPromise = loadHeadLayersData().catch((err) => {
      console.warn('Head & meninges layers unavailable.', err);
      return null;
    });

    let loadedMain = false;
    try {
      const brainder = await loadBrainderData();
      this.parcelTable = brainder.parcelTable;
      this.mniVolume = brainder.volume;

      for (const [id, geoResult] of Object.entries(brainder.geometries)) {
        const info = REGION_MAP[id];
        if (!info) continue;

        const existing = this.regions.get(id);
        if (existing) {
          const oldGeo = existing.mesh.geometry;
          existing.geoResult = geoResult;
          existing.mesh.geometry = geoResult.geometry;
          oldGeo.dispose();
        } else {
          this.createRegionEntry(info, geoResult);
        }
      }

      const headData = await headPromise;
      if (headData) {
        this.mniHeadVolume = headData.headVolume;
        const parcelOffset = this.parcelTable.length;
        if (headData.parcels.length > 0) {
          this.parcelTable = [...this.parcelTable, ...headData.parcels];
        }
        for (const [id, geoResult] of Object.entries(headData.geometries)) {
          const info = REGION_MAP[id];
          if (!info) continue;
          if (geoResult.parcelIdAttr && parcelOffset > 0) {
            for (let k = 0; k < geoResult.parcelIdAttr.length; k++) {
              geoResult.parcelIdAttr[k] = geoResult.parcelIdAttr[k] + parcelOffset;
            }
          }
          const existing = this.regions.get(id);
          if (existing) {
            const oldGeo = existing.mesh.geometry;
            existing.geoResult = geoResult;
            existing.mesh.geometry = geoResult.geometry;
            oldGeo.dispose();
          } else {
            this.createRegionEntry(info, geoResult);
          }
        }
      }

      // Register optic pathway interactive sub-parcels (Eyeball, Optic Nerve, Chiasm, Tract, LGN, Colliculus, Radiations)
      const eyesEntry = this.regions.get('eyes_optic');
      if (eyesEntry?.geoResult.parcelIdAttr) {
        const opticOffset = this.parcelTable.length;
        this.parcelTable = [...this.parcelTable, ...OPTIC_PARCELS];
        for (let k = 0; k < eyesEntry.geoResult.parcelIdAttr.length; k++) {
          eyesEntry.geoResult.parcelIdAttr[k] = eyesEntry.geoResult.parcelIdAttr[k] + opticOffset;
        }
      }

      this.refreshMaterials();
      if (this.sliceAxis !== 'none') {
        this.updateMriSlicePlane();
      }
      this.callbacks.onAtlasLoaded?.({
        label: headData
          ? 'FreeSurfer · Z-Anatomy + T1'
          : brainder.volume
            ? 'FreeSurfer · 68 Áreas + T1'
            : 'FreeSurfer · 68 Áreas',
        isBrainder: true,
        triangleCount: brainder.manifest.totalTriangles + (headData?.manifest.totalTriangles ?? 0),
      });
      loadedMain = true;
    } catch (err) {
      console.warn('FreeSurfer Brainder assets unavailable; falling back to MNI152.', err);
    }

    if (loadedMain) return;

    try {
      const mni = await loadMni152Data();
      this.mniVolume = mni.volume;

      for (const [id, geoResult] of Object.entries(mni.geometries)) {
        const entry = this.regions.get(id);
        if (!entry) continue;

        const oldGeo = entry.mesh.geometry;
        entry.geoResult = geoResult;
        entry.mesh.geometry = geoResult.geometry;
        oldGeo.dispose();
      }

      this.refreshMaterials();
      if (this.sliceAxis !== 'none') {
        this.updateMriSlicePlane();
      }
      this.callbacks.onAtlasLoaded?.({
        label: 'MNI152 · 1 mm T1',
        isBrainder: false,
        triangleCount: 198000,
      });
    } catch (err) {
      console.warn('MNI152 atlas assets unavailable; continuing with procedural fallback.', err);
    }
  }

  private createSliceIndicator(): THREE.Mesh {
    const geo = new THREE.RingGeometry(2.26, 2.31, 72);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.visible = false;
    return ring;
  }

  private buildBrainMeshes(): void {
    const leftLobes = buildHemisphereLobes(1);
    const rightLobes = buildHemisphereLobes(-1);

    const geometries: Record<string, RegionGeometryResult> = {
      ...leftLobes,
      ...rightLobes,
      cerebellum: buildCerebellumGeometry(),
      brainstem: buildBrainstemGeometry(),
      corpus_callosum: buildCorpusCallosumGeometry(),
      thalamus: buildThalamusGeometry(),
      hippocampus: buildHippocampusGeometry(),
      hypothalamus: buildHypothalamusGeometry(),
      // Missing encephalic & cranial neuro-sensory organs (aligned to Brainder/MNI152 + Z-Anatomy orbits)
      eyes_optic: buildEyesAndOpticPathway(),
      pituitary_gland: buildPituitaryGland(),
      pineal_gland: buildPinealGland(),
      olfactory_system: buildOlfactorySystem(),
      fornix_mammillary: buildFornixAndMammillary(),
      circle_of_willis: buildCircleOfWillis(),
      choroid_plexus: buildChoroidPlexus(),
    };

    for (const info of BRAIN_REGIONS) {
      const geoResult = geometries[info.id];
      if (!geoResult) continue;
      this.createRegionEntry(info, geoResult);
    }
  }

  private buildNeuralPathways(): void {
    const pulseGeo = new THREE.SphereGeometry(0.052, 12, 12);

    for (const pInfo of NEURAL_PATHWAYS) {
      const vecs = pInfo.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const curve = new THREE.CatmullRomCurve3(vecs);
      const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.017, 8, false);
      const baseColor = new THREE.Color(pInfo.color);

      const mat = new THREE.MeshBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(tubeGeo, mat);
      mesh.renderOrder = 3;
      this.tractsGroup.add(mesh);

      this.pathways.push({
        id: pInfo.id,
        fromRegion: pInfo.fromRegion,
        toRegion: pInfo.toRegion,
        mesh,
        material: mat,
        curve,
        baseColor,
      });

      // Spawn 3 traveling synaptic impulse orbs per pathway
      for (let k = 0; k < 3; k++) {
        const pMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const orb = new THREE.Mesh(pulseGeo, pMat);
        orb.renderOrder = 4;
        this.tractsGroup.add(orb);
        this.pulses.push({
          mesh: orb,
          curve,
          pathwayId: pInfo.id,
          phase: k / 3 + Math.random() * 0.15,
          speed: 0.25 + Math.random() * 0.12,
        });
      }
    }
  }

  private createLabelElements(): void {
    this.labelsLayer.innerHTML = '';
    this.labelElements.clear();

    for (const info of BRAIN_REGIONS) {
      const btn = document.createElement('button');
      btn.className = 'label-pin';
      btn.type = 'button';
      btn.innerHTML = `<span class="pin-dot" style="background:${info.functionalColor}"></span><span>${info.shortName}</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectRegion(info.id, true);
      });
      this.labelsLayer.appendChild(btn);
      this.labelElements.set(info.id, btn);
    }
  }

  private darkenHex(hex: string, factor: number): string {
    const c = new THREE.Color(hex);
    c.multiplyScalar(factor);
    return `#${c.getHexString()}`;
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      this.isPointerDown = true;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    dom.addEventListener('pointermove', (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (!this.isPointerDown) {
        const now = performance.now();
        if (now - this.lastHoverRaycastTime < 45) return;
        this.lastHoverRaycastTime = now;

        const hit = this.raycastRegion();
        const hitId = hit?.regionId ?? null;
        if (hitId !== this.hoveredId) {
          this.hoveredId = hitId;
          dom.style.cursor = hitId ? 'pointer' : 'grab';
        }
        const region = hitId ? REGION_MAP[hitId] : null;
        this.callbacks.onHoverRegion(region, hit?.parcelKey ?? null, e.clientX, e.clientY);
      }
    });

    dom.addEventListener('pointerup', (e) => {
      const dist = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      this.isPointerDown = false;
      if (dist < 6) {
        const rect = dom.getBoundingClientRect();
        this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        const hit = this.raycastRegion();
        if (hit) {
          this.selectRegion(hit.regionId, false, hit.parcelKey);
        } else {
          this.selectRegion(null, false, null);
        }
      }
    });

    dom.addEventListener('pointerleave', () => {
      this.hoveredId = null;
      this.callbacks.onHoverRegion(null, null, 0, 0);
    });
  }

  private raycastRegion(): { regionId: string; parcelKey: string | null } | null {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const candidateMeshes: THREE.Object3D[] = [];

    // Fast AABB pre-culling so raycasting stays silky smooth even at 845k triangles
    for (const entry of this.regions.values()) {
      if (!entry.visible || !entry.mesh.visible) continue;
      const bb = entry.mesh.geometry.boundingBox;
      if (bb) {
        this.scratchBox.copy(bb).translate(entry.mesh.position);
        if (!this.raycaster.ray.intersectsBox(this.scratchBox)) continue;
      }
      candidateMeshes.push(entry.mesh);
    }

    if (candidateMeshes.length === 0) return null;

    const hits = this.raycaster.intersectObjects(candidateMeshes, false);
    if (hits.length === 0) return null;

    // Filter out points clipped away by the active anatomical slicing plane
    const validHits = hits.filter((h) => {
      if (this.sliceAxis === 'none') return true;
      return this.clipPlane.distanceToPoint(h.point) >= -0.005;
    });

    if (validHits.length === 0) return null;

    let chosen = validHits[0];

    // Allow clicking smoothly through ghosted/translucent outer protective layers (< 55% opacity)
    // to pick the eyeballs or brain regions inside, while still clicking solid outer layers directly!
    const chosenId = chosen.object.userData.regionId as string | undefined;
    if (chosenId && REGION_MAP[chosenId]?.isProtectiveLayer && this.protectiveOpacityScale < 0.78) {
      const innerHit = validHits.find((h) => {
        const id = h.object.userData.regionId as string;
        return id && !REGION_MAP[id]?.isProtectiveLayer;
      });
      if (innerHit) {
        chosen = innerHit;
      }
    }

    // In X-Ray or very low cortex opacity, allow clicking directly through translucent cortex to pick deep structures!
    const cortexTranslucent = this.renderMode === 'xray' || this.cortexOpacity < 0.36;
    if (cortexTranslucent) {
      const deepHit = validHits.find((h) => {
        const id = h.object.userData.regionId as string;
        const r = id ? REGION_MAP[id] : undefined;
        return r && !r.isCortex && !r.isProtectiveLayer;
      });
      if (deepHit) {
        chosen = deepHit;
      }
    }

    const regionId = chosen.object.userData.regionId as string | undefined;
    if (!regionId) return null;

    let parcelKey: string | null = null;
    const entry = this.regions.get(regionId);
    if (entry?.geoResult.parcelIdAttr && chosen.face) {
      const pid = entry.geoResult.parcelIdAttr[chosen.face.a];
      parcelKey = this.parcelTable[pid] ?? null;
    }

    return { regionId, parcelKey };
  }

  // ==================== PUBLIC API ====================

  public selectRegion(
    id: string | null,
    focusCamera = false,
    parcelKey: string | null = null
  ): void {
    const prev = this.selectedId;
    this.selectedId = id;
    const region = id ? REGION_MAP[id] : null;
    this.callbacks.onSelectRegion(region, parcelKey);

    if (prev !== id && (this.cortexOpacity < 0.99 || this.renderMode === 'xray' || this.renderMode === 'wireframe')) {
      this.refreshMaterials();
    }

    if (region && focusCamera) {
      this.focusOnRegion(region.id);
    }
  }

  public getSelectedRegionId(): string | null {
    return this.selectedId;
  }

  public focusOnRegion(id: string): void {
    const entry = this.regions.get(id);
    if (!entry) return;
    const info = entry.info;
    const offset = new THREE.Vector3(...info.explodeOffset).multiplyScalar(
      this.explodeAmount * 1.15
    );
    const endTarget = new THREE.Vector3(...info.cameraTarget).add(offset);
    const endPos = new THREE.Vector3(...info.cameraPosition).add(offset);
    this.animateCameraTo(endPos, endTarget, 0.78);
  }

  public setCameraPreset(preset: CameraPreset): void {
    const headOn = this.hasOuterHeadLayerVisible();
    const d = headOn ? 1.56 : 1.0;
    const ty = headOn ? -1.08 : -0.08;
    const presets: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
      'lateral-left': { pos: [7.4 * d, ty + 0.25, 0.1], target: [0, ty, 0] },
      'lateral-right': { pos: [-7.4 * d, ty + 0.25, 0.1], target: [0, ty, 0] },
      frontal: { pos: [0.0, ty + 0.15, 7.6 * d], target: [0, ty, 0] },
      posterior: { pos: [0.0, ty + 0.25, -7.4 * d], target: [0, ty, 0] },
      superior: { pos: [0.0, 7.6 * d, 0.35], target: [0, 0, 0] },
      inferior: { pos: [0.0, -7.4 * d, 0.75], target: [0, -0.35, 0] },
      reset: { pos: [6.8 * d, headOn ? 0.8 : 1.5, 5.4 * d], target: [0, ty, 0] },
    };
    const p = presets[preset];
    this.animateCameraTo(
      new THREE.Vector3(...p.pos),
      new THREE.Vector3(...p.target),
      0.72
    );
  }

  private animateCameraTo(
    endPos: THREE.Vector3,
    endTarget: THREE.Vector3,
    duration = 0.75
  ): void {
    this.camAnim = {
      startPos: this.camera.position.clone(),
      endPos,
      startTarget: this.controls.target.clone(),
      endTarget,
      elapsed: 0,
      duration,
    };
  }

  public setRenderMode(mode: RenderMode): void {
    this.renderMode = mode;
    this.refreshMaterials();
  }

  public setExplode(normalized: number): void {
    this.explodeAmount = Math.max(0, Math.min(1, normalized));
    for (const entry of this.regions.values()) {
      const [ox, oy, oz] = entry.info.explodeOffset;
      entry.targetPos.set(
        ox * this.explodeAmount * 1.15,
        oy * this.explodeAmount * 1.15,
        oz * this.explodeAmount * 1.15
      );
    }
    this.updateMriSlicePlane();
  }

  public setShowMriPlane(show: boolean): void {
    this.showMriPlane = show;
    this.updateMriSlicePlane();
  }

  public setCortexOpacity(opacity: number): void {
    this.cortexOpacity = Math.max(0.08, Math.min(1, opacity));
    this.refreshMaterials();
  }

  public setProtectiveOpacity(scale: number): void {
    this.protectiveOpacityScale = Math.max(0.15, Math.min(1, scale));
    this.refreshMaterials();
  }

  public setLayerPeelLevel(level: number): void {
    this.layerPeelLevel = Math.max(0, Math.min(6, Math.round(level)));
    for (const entry of this.regions.values()) {
      if (entry.info.isProtectiveLayer && entry.info.layerOrder !== undefined) {
        const vis = entry.info.layerOrder <= this.layerPeelLevel;
        entry.visible = vis;
        entry.mesh.visible = vis;
      }
    }
    this.updateSliceRingScale();
    if (this.sliceAxis !== 'none') {
      this.updateMriSlicePlane();
    }
  }

  public getLayerPeelLevel(): number {
    return this.layerPeelLevel;
  }

  private hasOuterHeadLayerVisible(): boolean {
    for (const id of ['dura_mater', 'cranium', 'periosteum', 'head_skin']) {
      if (this.regions.get(id)?.visible) return true;
    }
    return false;
  }

  private updateSliceRingScale(): void {
    const s = this.hasOuterHeadLayerVisible() ? 1.18 : 1.0;
    this.sliceRingMesh.scale.setScalar(s);
  }

  public setSlice(axis: SliceAxis, normalizedPos: number, invert: boolean): void {
    this.sliceAxis = axis;
    this.slicePosition = normalizedPos * 2.25; // world units range [-2.25, +2.25]
    this.sliceInvert = invert;

    const sign = invert ? 1 : -1;
    if (axis === 'sagittal') {
      this.clipPlane.normal.set(sign, 0, 0);
      this.clipPlane.constant = -sign * this.slicePosition;
      this.sliceRingMesh.visible = true;
      this.sliceRingMesh.rotation.set(0, Math.PI / 2, 0);
      this.sliceRingMesh.position.set(this.slicePosition, -0.1, 0);
    } else if (axis === 'coronal') {
      this.clipPlane.normal.set(0, 0, sign);
      this.clipPlane.constant = -sign * this.slicePosition;
      this.sliceRingMesh.visible = true;
      this.sliceRingMesh.rotation.set(0, 0, 0);
      this.sliceRingMesh.position.set(0, -0.1, this.slicePosition);
    } else if (axis === 'axial') {
      this.clipPlane.normal.set(0, sign, 0);
      this.clipPlane.constant = -sign * this.slicePosition;
      this.sliceRingMesh.visible = true;
      this.sliceRingMesh.rotation.set(Math.PI / 2, 0, 0);
      this.sliceRingMesh.position.set(0, this.slicePosition, 0);
    } else {
      this.sliceRingMesh.visible = false;
    }

    const planes = axis === 'none' ? [] : [this.clipPlane];
    for (const entry of this.regions.values()) {
      entry.material.clippingPlanes = planes;
      entry.material.needsUpdate = true;
      entry.holoMaterial.clippingPlanes = planes;
      entry.holoMaterial.needsUpdate = true;
    }

    this.updateMriSlicePlane();
  }

  private updateMriSlicePlane(): void {
    const activeVolume =
      this.hasOuterHeadLayerVisible() && this.mniHeadVolume ? this.mniHeadVolume : this.mniVolume;

    if (this.sliceAxis === 'none' || !activeVolume) {
      this.mriSliceMesh.visible = false;
      this.callbacks.onSliceUpdated?.({ axis: this.sliceAxis, canvas: null, mniMm: 0 });
      return;
    }

    this.updateSliceRingScale();
    const slice = activeVolume.renderSlice(this.sliceAxis as MniSliceAxis, this.slicePosition);
    this.callbacks.onSliceUpdated?.({
      axis: this.sliceAxis,
      canvas: slice.canvas,
      mniMm: slice.mniMm,
    });

    if (!this.showMriPlane || this.explodeAmount > 0.15) {
      this.mriSliceMesh.visible = false;
      return;
    }

    // Update CanvasTexture in place (recreate only if dimensions change)
    if (
      !this.mriSliceTexture ||
      this.mriSliceTexture.image.width !== slice.canvas.width ||
      this.mriSliceTexture.image.height !== slice.canvas.height
    ) {
      this.mriSliceTexture?.dispose();
      this.mriSliceTexture = new THREE.CanvasTexture(slice.canvas);
      this.mriSliceTexture.colorSpace = THREE.SRGBColorSpace;
      this.mriSliceTexture.minFilter = THREE.LinearFilter;
      this.mriSliceTexture.magFilter = THREE.LinearFilter;
      this.mriSliceMaterial.map = this.mriSliceTexture;
      this.mriSliceMaterial.needsUpdate = true;
    } else {
      this.mriSliceTexture.image = slice.canvas;
      this.mriSliceTexture.needsUpdate = true;
    }

    // Place the MRI plane right on the outer cutaway face (opposite clipPlane.normal)
    // so clipped 3D mesh edges never z-fight or poke through the T1 slice texture.
    const inset = this.sliceInvert ? -0.015 : 0.015;
    const [cx, cy, cz] = slice.worldCenter;
    const ox = this.sliceAxis === 'sagittal' ? cx + inset : cx;
    const oy = this.sliceAxis === 'axial' ? cy + inset : cy;
    const oz = this.sliceAxis === 'coronal' ? cz + inset : cz;

    this.mriSliceMesh.position.set(ox, oy, oz);
    this.mriSliceMesh.rotation.set(slice.rotation[0], slice.rotation[1], slice.rotation[2]);
    this.mriSliceMesh.scale.set(slice.worldWidth, slice.worldHeight, 1);
    this.mriSliceMesh.visible = true;
  }

  public setRegionVisibility(id: string, visible: boolean): void {
    const entry = this.regions.get(id);
    if (!entry) return;
    entry.visible = visible;
    entry.mesh.visible = visible;
    if (!visible && this.isolatedId === id) {
      this.isolatedId = null;
    }
    if (entry.info.isProtectiveLayer && this.sliceAxis !== 'none') {
      this.updateMriSlicePlane();
    }
  }

  public getRegionVisibility(id: string): boolean {
    return this.regions.get(id)?.visible ?? false;
  }

  public showAllRegions(includeProtectiveLayers = false): void {
    this.isolatedId = null;
    for (const entry of this.regions.values()) {
      const vis = entry.info.isProtectiveLayer ? includeProtectiveLayers : true;
      entry.visible = vis;
      entry.mesh.visible = vis;
    }
    if (!includeProtectiveLayers) {
      this.layerPeelLevel = 0;
    }
    this.updateSliceRingScale();
    if (this.sliceAxis !== 'none') {
      this.updateMriSlicePlane();
    }
  }

  public toggleCortexVisibility(hide: boolean): void {
    this.isolatedId = null;
    for (const entry of this.regions.values()) {
      if (entry.info.isProtectiveLayer) continue;
      if (entry.info.isCortex) {
        entry.visible = !hide;
        entry.mesh.visible = !hide;
      } else {
        entry.visible = true;
        entry.mesh.visible = true;
      }
    }
  }

  public toggleHemisphereVisibility(hemi: 'Izquierdo' | 'Derecho'): boolean {
    this.isolatedId = null;
    const hemiEntries = [...this.regions.values()].filter((e) => e.info.hemisphere === hemi);
    const anyVisible = hemiEntries.some((e) => e.visible);
    const nextVis = !anyVisible;
    for (const e of hemiEntries) {
      e.visible = nextVis;
      e.mesh.visible = nextVis;
    }
    return nextVis;
  }

  public isolateRegion(id: string): boolean {
    if (this.isolatedId === id) {
      this.showAllRegions();
      return false;
    }
    this.isolatedId = id;
    for (const [rId, entry] of this.regions.entries()) {
      const vis = rId === id;
      entry.visible = vis;
      entry.mesh.visible = vis;
    }
    this.focusOnRegion(id);
    return true;
  }

  public isIsolated(id: string): boolean {
    return this.isolatedId === id;
  }

  public setShowLabels(show: boolean): void {
    this.showLabels = show;
    this.labelsLayer.classList.toggle('visible', show);
  }

  public setShowTracts(show: boolean): void {
    this.showTracts = show;
    this.tractsGroup.visible = show;
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
    this.controls.autoRotate = enabled;
  }

  public setScenario(scenarioId: string): void {
    const found = FUNCTIONAL_SCENARIOS.find((s) => s.id === scenarioId);
    if (found) {
      this.activeScenario = found;
    }
  }

  public flashRegion(id: string, colorHex: string): void {
    const entry = this.regions.get(id);
    if (!entry) return;
    entry.material.emissive.set(colorHex);
    entry.material.emissiveIntensity = 1.1;
    entry.holoMaterial.uniforms.uAccentColor.value.set(colorHex);
    entry.holoMaterial.uniforms.uAccentStrength.value = 1.0;
  }

  private refreshMaterials(): void {
    const isHolo = this.renderMode === 'wireframe';

    for (const entry of this.regions.values()) {
      const { info, geoResult, material, holoMaterial, mesh } = entry;

      if (this.renderMode === 'anatomical') {
        applyRegionVertexColors(geoResult, info.anatomicalColor, info.sulcusColor);
      } else if (this.renderMode === 'atlas' && geoResult.parcelIdAttr && this.parcelTable.length > 0) {
        if ((info.id === 'head_skin' || info.id === 'eyes_optic' || info.id === 'cranium') && geoResult.customColors) {
          applyRegionVertexColors(geoResult, info.anatomicalColor, info.sulcusColor);
        } else {
          applyParcelVertexColors(geoResult, this.parcelTable, getParcelColor);
        }
      } else if (isHolo) {
        applyRegionVertexColors(
          { ...geoResult, customColors: undefined },
          '#38bdf8',
          '#0c4a6e'
        );
      } else if (this.renderMode === 'xray') {
        if (info.isCortex || info.isProtectiveLayer) {
          applyRegionVertexColors(
            { ...geoResult, customColors: undefined },
            '#7dd3fc',
            '#0c4a6e'
          );
        } else {
          applyRegionVertexColors(
            geoResult,
            info.functionalColor,
            this.darkenHex(info.functionalColor, 0.42)
          );
        }
      } else {
        // functional
        applyRegionVertexColors(
          geoResult,
          info.functionalColor,
          this.darkenHex(info.functionalColor, 0.36)
        );
      }

      if (isHolo) {
        mesh.material = holoMaterial;
        const holoOpacity = info.isProtectiveLayer
          ? Math.min(0.42, (info.defaultOpacity ?? 0.35) * this.protectiveOpacityScale)
          : info.isCortex
            ? Math.min(this.cortexOpacity, 0.65)
            : info.isFluid
              ? 0.55
              : 0.92;
        holoMaterial.uniforms.uOpacity.value =
          info.id === this.selectedId ? Math.max(holoOpacity, 0.95) : holoOpacity;
        continue;
      }

      mesh.material = material;
      material.wireframe = false;

      let targetOpacity = 1;
      if (info.isProtectiveLayer) {
        // Scale protective layer opacity smoothly: translucent showcase by default, fully solid at 100%
        const baseOp = info.defaultOpacity ?? 0.36;
        if (this.protectiveOpacityScale >= 0.95 && (info.id === 'cranium' || info.id === 'head_skin' || info.id === 'dura_mater')) {
          targetOpacity = 1.0;
        } else {
          targetOpacity = Math.min(0.95, baseOp * (0.35 + this.protectiveOpacityScale * 1.35));
        }
        if (this.renderMode === 'xray') {
          targetOpacity = Math.min(targetOpacity, 0.22);
        }
      } else if (info.isFluid) {
        targetOpacity = this.renderMode === 'xray' ? 0.44 : 0.56;
      } else if (this.renderMode === 'xray') {
        targetOpacity = info.isCortex ? Math.min(this.cortexOpacity, 0.14) : 0.96;
      } else {
        targetOpacity = info.isCortex ? this.cortexOpacity : 1;
      }

      if (info.id === this.selectedId && !info.isFluid && !info.isProtectiveLayer) {
        targetOpacity = Math.max(targetOpacity, 0.96);
      }

      material.opacity = targetOpacity;
      material.transparent = targetOpacity < 0.99;
      material.depthWrite = targetOpacity >= 0.88;
      material.roughness = info.isFluid
        ? 0.16
        : info.id === 'eyes_optic'
          ? 0.2
          : info.id === 'head_skin'
            ? 0.58
            : info.id === 'cranium'
              ? 0.52
              : info.isProtectiveLayer
                ? 0.42
                : this.renderMode === 'anatomical'
                  ? 0.46
                  : 0.5;
      material.clearcoat = info.isFluid
        ? 0.78
        : info.id === 'eyes_optic'
          ? 0.85
          : info.id === 'head_skin'
            ? 0.08
            : info.id === 'cranium'
              ? 0.14
              : info.id === 'pia_mater'
                ? 0.75
                : this.renderMode === 'anatomical'
                  ? 0.4
                  : 0.25;
      material.needsUpdate = true;
    }
  }

  // ==================== RENDER LOOP ====================

  private animate = (): void => {
    this.animFrameId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    // 1) Camera smooth fly-to interpolation
    if (this.camAnim) {
      this.camAnim.elapsed += dt;
      const t = Math.min(1, this.camAnim.elapsed / this.camAnim.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this.camAnim.startPos, this.camAnim.endPos, ease);
      this.controls.target.lerpVectors(this.camAnim.startTarget, this.camAnim.endTarget, ease);
      if (t >= 1) {
        this.camAnim = null;
      }
    }

    this.controls.update();

    // 2) Smoothly interpolate explode offsets & emissive neural highlights
    this.holoTimeUniform.value = elapsed;
    const isHoloMode = this.renderMode === 'wireframe';
    const activeRegionSet = new Set(this.activeScenario.activeRegions);
    const activePathwaySet = new Set(this.activeScenario.activePathways);
    const pulseWave = 0.5 + 0.5 * Math.sin(elapsed * 3.4);

    for (const [id, entry] of this.regions.entries()) {
      entry.mesh.position.lerp(entry.targetPos, Math.min(1, dt * 8.5));

      let targetEmissiveHex = 0x000000;
      let targetIntensity = 0;

      if (id === this.selectedId) {
        targetEmissiveHex = new THREE.Color(entry.info.functionalColor).getHex();
        targetIntensity = 0.42 + 0.14 * pulseWave;
      } else if (id === this.hoveredId) {
        targetEmissiveHex = 0x7dd3fc;
        targetIntensity = 0.28;
      } else if (this.showTracts && activeRegionSet.has(id) && this.activeScenario.id !== 'rest') {
        targetEmissiveHex = new THREE.Color(this.activeScenario.pulseColor).getHex();
        targetIntensity = 0.14 + 0.24 * (0.5 + 0.5 * Math.sin(elapsed * 4.2 + id.length));
      } else if (this.renderMode === 'xray' && !entry.info.isCortex) {
        targetEmissiveHex = new THREE.Color(entry.info.functionalColor).getHex();
        targetIntensity = 0.22;
      }

      const targetColor = new THREE.Color(targetEmissiveHex);
      if (isHoloMode) {
        const uAccent = entry.holoMaterial.uniforms.uAccentColor.value as THREE.Color;
        uAccent.lerp(targetColor, Math.min(1, dt * 7));
        entry.holoMaterial.uniforms.uAccentStrength.value = THREE.MathUtils.lerp(
          entry.holoMaterial.uniforms.uAccentStrength.value as number,
          targetIntensity * 1.45,
          Math.min(1, dt * 7)
        );
      } else {
        entry.material.emissive.lerp(targetColor, Math.min(1, dt * 7));
        entry.material.emissiveIntensity = THREE.MathUtils.lerp(
          entry.material.emissiveIntensity,
          targetIntensity,
          Math.min(1, dt * 7)
        );
      }
    }

    // 3) Animate neural pathways & synaptic action potential orbs
    if (this.showTracts) {
      const scenarioSpeed = this.activeScenario.pulseSpeed;
      const pulseTint = new THREE.Color(this.activeScenario.pulseColor);

      for (const pw of this.pathways) {
        const isScenarioActive = activePathwaySet.has(pw.id);
        const isConnectedToSelected =
          this.selectedId !== null &&
          (pw.fromRegion === this.selectedId || pw.toRegion === this.selectedId);

        const baseOpacity =
          isConnectedToSelected
            ? 0.72
            : isScenarioActive
              ? 0.55
              : this.renderMode === 'xray'
                ? 0.24
                : 0.14;

        pw.material.opacity = THREE.MathUtils.lerp(pw.material.opacity, baseOpacity, Math.min(1, dt * 6));
      }

      for (const p of this.pulses) {
        const isScenarioActive = activePathwaySet.has(p.pathwayId);
        const pw = this.pathways.find((x) => x.id === p.pathwayId);
        const isSelectedConnected =
          this.selectedId !== null &&
          pw !== undefined &&
          (pw.fromRegion === this.selectedId || pw.toRegion === this.selectedId);

        const speedMult = isScenarioActive || isSelectedConnected ? scenarioSpeed * 2.1 : 0.28;
        p.phase = (p.phase + dt * p.speed * speedMult) % 1;

        const pt = p.curve.getPointAt(p.phase);
        p.mesh.position.copy(pt);

        const visible = isScenarioActive || isSelectedConnected || this.renderMode === 'xray';
        p.mesh.visible = visible;
        if (visible) {
          const scale = isSelectedConnected || isScenarioActive ? 1.05 + 0.35 * Math.sin(p.phase * Math.PI) : 0.55;
          p.mesh.scale.setScalar(scale);
          const mat = p.mesh.material as THREE.MeshBasicMaterial;
          mat.color.copy(isScenarioActive ? pulseTint : new THREE.Color('#e0f2fe')).lerp(new THREE.Color('#ffffff'), 0.45);
        }
      }
    }

    // 4) Gentle drift for ambient background dust
    this.particles.rotation.y = elapsed * 0.018;

    // 5) Render scene
    this.renderer.render(this.scene, this.camera);

    // 6) Update projected 3D anatomical labels
    if (this.showLabels) {
      this.updateLabels();
    }
  };

  private updateLabels(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const vec = new THREE.Vector3();

    for (const [id, el] of this.labelElements.entries()) {
      const entry = this.regions.get(id);
      if (!entry || !entry.visible) {
        el.style.display = 'none';
        continue;
      }

      vec.set(...entry.info.labelAnchor).add(entry.mesh.position);
      vec.project(this.camera);

      if (vec.z > 1) {
        el.style.display = 'none';
        continue;
      }

      const x = (vec.x * 0.5 + 0.5) * width;
      const y = (-vec.y * 0.5 + 0.5) * height;
      el.style.display = 'inline-flex';
      el.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      el.classList.toggle('active', id === this.selectedId);
    }
  }

  private handleResize(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public dispose(): void {
    cancelAnimationFrame(this.animFrameId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
  }
}
