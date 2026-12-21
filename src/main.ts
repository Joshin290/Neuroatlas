import './styles.css';
import {
  BRAIN_REGIONS,
  BrainRegionInfo,
  FUNCTIONAL_SCENARIOS,
  QUIZ_QUESTIONS,
  REGION_MAP,
  RegionCategory,
} from './data/brainData';
import { getParcelInfo } from './data/dkParcels';
import {
  BrainScene,
  CameraPreset,
  RenderMode,
  SliceAxis,
} from './brain/BrainScene';

// ==================== DOM REFERENCES ====================
const canvasContainer = document.getElementById('canvas-container') as HTMLElement;
const labelsLayer = document.getElementById('labels-layer') as HTMLElement;
const hoverTooltip = document.getElementById('hover-tooltip') as HTMLElement;
const tooltipDot = hoverTooltip.querySelector('.tooltip-dot') as HTMLElement;
const tooltipTitle = hoverTooltip.querySelector('.tooltip-title') as HTMLElement;
const tooltipParcel = hoverTooltip.querySelector('.tooltip-parcel') as HTMLElement;
const tooltipSub = hoverTooltip.querySelector('.tooltip-sub') as HTMLElement;

const leftPanel = document.getElementById('left-panel') as HTMLElement;
const rightPanel = document.getElementById('right-panel') as HTMLElement;
const structureListEl = document.getElementById('structure-list') as HTMLElement;
const structureSearchInput = document.getElementById('structure-search') as HTMLInputElement;

// Sliders & Controls
const sliderLayerPeel = document.getElementById('slider-layer-peel') as HTMLInputElement;
const valLayerPeel = document.getElementById('val-layer-peel') as HTMLElement;
const sliderLayerOpacity = document.getElementById('slider-layer-opacity') as HTMLInputElement;
const valLayerOpacity = document.getElementById('val-layer-opacity') as HTMLElement;
const btnToggleHead = document.getElementById('btn-toggle-head') as HTMLButtonElement;
const sliderExplode = document.getElementById('slider-explode') as HTMLInputElement;
const valExplode = document.getElementById('val-explode') as HTMLElement;
const sliderCortexOpacity = document.getElementById('slider-cortex-opacity') as HTMLInputElement;
const valCortexOpacity = document.getElementById('val-cortex-opacity') as HTMLElement;
const sliceSliderWrap = document.getElementById('slice-slider-wrap') as HTMLElement;
const sliderSlicePos = document.getElementById('slider-slice-pos') as HTMLInputElement;
const valSlicePos = document.getElementById('val-slice-pos') as HTMLElement;
const chkSliceInvert = document.getElementById('chk-slice-invert') as HTMLInputElement;
const chkMriPlane = document.getElementById('chk-mri-plane') as HTMLInputElement;
const mniBadge = document.getElementById('mni-badge') as HTMLElement;
const mriPreviewBox = document.getElementById('mri-preview-box') as HTMLElement;
const mriCoordLabel = document.getElementById('mri-coord-label') as HTMLElement;
const mriPreviewCanvas = document.getElementById('mri-preview-canvas') as HTMLCanvasElement;

const chkLabels = document.getElementById('chk-labels') as HTMLInputElement;
const chkTracts = document.getElementById('chk-tracts') as HTMLInputElement;
const chkAutoRotate = document.getElementById('chk-autorotate') as HTMLInputElement;

// Inspector
const inspectorCategory = document.getElementById('inspector-category') as HTMLElement;
const inspectorHemi = document.getElementById('inspector-hemi') as HTMLElement;
const inspectorTitle = document.getElementById('inspector-title') as HTMLElement;
const inspectorLatin = document.getElementById('inspector-latin') as HTMLElement;
const inspectorParcelBox = document.getElementById('inspector-parcel-box') as HTMLElement;
const inspectorParcelName = document.getElementById('inspector-parcel-name') as HTMLElement;
const inspectorParcelBa = document.getElementById('inspector-parcel-ba') as HTMLElement;
const inspectorParcelFn = document.getElementById('inspector-parcel-fn') as HTMLElement;
const inspectorDesc = document.getElementById('inspector-desc') as HTMLElement;
const inspectorFunctions = document.getElementById('inspector-functions') as HTMLElement;
const inspectorBrodmann = document.getElementById('inspector-brodmann') as HTMLElement;
const inspectorConnections = document.getElementById('inspector-connections') as HTMLElement;
const inspectorClinical = document.getElementById('inspector-clinical') as HTMLElement;
const btnFocusRegion = document.getElementById('btn-focus-region') as HTMLButtonElement;
const btnIsolateRegion = document.getElementById('btn-isolate-region') as HTMLButtonElement;
const btnToggleRegionVis = document.getElementById('btn-toggle-region-vis') as HTMLButtonElement;
const btnCloseInspector = document.getElementById('btn-close-inspector') as HTMLButtonElement;

// Scenarios
const scenarioListEl = document.getElementById('scenario-list') as HTMLElement;
const scenarioDetailEl = document.getElementById('scenario-detail') as HTMLElement;

// Quiz
const btnQuiz = document.getElementById('btn-quiz') as HTMLButtonElement;
const quizBanner = document.getElementById('quiz-banner') as HTMLElement;
const quizPromptEl = document.getElementById('quiz-prompt') as HTMLElement;
const quizFeedbackEl = document.getElementById('quiz-feedback') as HTMLElement;
const quizScoreEl = document.getElementById('quiz-score') as HTMLElement;
const btnQuizHint = document.getElementById('btn-quiz-hint') as HTMLButtonElement;
const btnQuizNext = document.getElementById('btn-quiz-next') as HTMLButtonElement;
const btnExitQuiz = document.getElementById('btn-exit-quiz') as HTMLButtonElement;

// References Modal
const btnReferences = document.getElementById('btn-references') as HTMLButtonElement;
const referencesModal = document.getElementById('references-modal') as HTMLElement;
const btnCloseReferences = document.getElementById('btn-close-references') as HTMLButtonElement;
const btnCloseReferencesFoot = document.getElementById('btn-close-references-foot') as HTMLButtonElement;
const btnCopyRefs = document.getElementById('btn-copy-refs') as HTMLButtonElement;
const refsCopyStatus = document.getElementById('refs-copy-status') as HTMLElement;

// ==================== APPLICATION STATE ====================
let currentSliceAxis: SliceAxis = 'none';
let cortexHidden = false;
let quizActive = false;
let quizIndex = 0;
let quizCorrect = 0;
let quizAnswered = 0;
let quizCurrentSolved = false;
let activeScenarioId = FUNCTIONAL_SCENARIOS[0].id;

// ==================== INITIALIZE 3D SCENE ====================
const brainScene = new BrainScene(canvasContainer, labelsLayer, {
  onHoverRegion: (region, parcelKey, x, y) => {
    if (!region || quizActive) {
      hoverTooltip.classList.add('hidden');
      return;
    }
    const pInfo = getParcelInfo(parcelKey);
    const dotColor = pInfo ? pInfo.color : region.functionalColor;
    tooltipDot.style.background = dotColor;
    tooltipDot.style.color = dotColor;
    tooltipTitle.textContent = region.name;
    if (pInfo) {
      tooltipParcel.textContent = `↳ ${pInfo.name} (${pInfo.brodmann})`;
      tooltipParcel.classList.remove('hidden');
      tooltipSub.textContent = pInfo.function;
    } else {
      tooltipParcel.classList.add('hidden');
      tooltipSub.textContent = region.summary;
    }
    hoverTooltip.style.left = `${Math.min(x, window.innerWidth - 310)}px`;
    hoverTooltip.style.top = `${Math.min(y, window.innerHeight - 105)}px`;
    hoverTooltip.classList.remove('hidden');
  },
  onSelectRegion: (region, parcelKey) => {
    if (quizActive && region) {
      handleQuizClick(region);
      return;
    }
    updateInspector(region, parcelKey);
    renderStructureList(structureSearchInput.value);
  },
  onAtlasLoaded: ({ label, triangleCount }) => {
    mniBadge.textContent = label;
    mniBadge.title = `Atlas 3D real cargado (${triangleCount.toLocaleString()} triángulos)`;
    mniBadge.classList.remove('hidden');
    renderStructureList(structureSearchInput.value);
  },
  onSliceUpdated: ({ axis, canvas, mniMm }) => {
    if (axis === 'none' || !canvas) {
      mriPreviewBox.classList.add('hidden');
      return;
    }
    mriPreviewBox.classList.remove('hidden');
    const axisInfo =
      axis === 'sagittal'
        ? `Sagital · X = ${mniMm} mm`
        : axis === 'coronal'
          ? `Coronal · Y = ${mniMm} mm`
          : `Axial · Z = ${mniMm} mm`;
    mriCoordLabel.textContent = axisInfo;

    const ctx = mriPreviewCanvas.getContext('2d');
    if (ctx) {
      if (mriPreviewCanvas.width !== canvas.width || mriPreviewCanvas.height !== canvas.height) {
        mriPreviewCanvas.width = canvas.width;
        mriPreviewCanvas.height = canvas.height;
      }
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, mriPreviewCanvas.width, mriPreviewCanvas.height);
      ctx.drawImage(canvas, 0, 0);
    }
  },
});

const LAYER_LEVEL_LABELS = [
  'Solo encéfalo',
  '+ Piamadre',
  '+ Aracnoides',
  '+ Duramadre',
  '+ Cráneo',
  '+ Periostio',
  '+ Piel y Cabeza',
];

function applyLayerPeelUI(level: number): void {
  sliderLayerPeel.value = String(level);
  valLayerPeel.textContent = LAYER_LEVEL_LABELS[level] ?? 'Solo encéfalo';
  btnToggleHead.classList.toggle('active', level > 0);
  btnToggleHead.textContent = level > 0 ? '👤 Ocultar cabeza' : '👤 Cabeza y capas';
  brainScene.setLayerPeelLevel(level);
  renderStructureList(structureSearchInput.value);
}

// ==================== RENDER STRUCTURES LIST ====================
function renderStructureList(filter = ''): void {
  const q = filter.trim().toLowerCase();
  const categories: RegionCategory[] = [
    'Corteza Cerebral',
    'Estructuras Profundas',
    'Órganos y Vías Encefálicas',
    'Cerebelo y Tronco',
    'Meninges, Cráneo y Cabeza',
  ];

  const selectedId = brainScene.getSelectedRegionId();
  structureListEl.innerHTML = '';

  for (const cat of categories) {
    const items = BRAIN_REGIONS.filter(
      (r) =>
        r.category === cat &&
        (q === '' ||
          r.name.toLowerCase().includes(q) ||
          r.latinName.toLowerCase().includes(q) ||
          r.summary.toLowerCase().includes(q) ||
          (r.searchKeywords ?? '').toLowerCase().includes(q))
    );
    if (items.length === 0) continue;

    const groupEl = document.createElement('div');
    const heading = document.createElement('div');
    heading.className = 'category-heading';
    heading.textContent = cat;
    groupEl.appendChild(heading);

    const listWrap = document.createElement('div');
    listWrap.className = 'category-items';

    for (const r of items) {
      const visible = brainScene.getRegionVisibility(r.id);
      const row = document.createElement('div');
      row.className = `structure-row${selectedId === r.id ? ' selected' : ''}${visible ? '' : ' hidden-region'}`;
      row.innerHTML = `
        <span class="region-swatch" style="background:${r.functionalColor}"></span>
        <span class="region-row-label">${r.name}</span>
        <button class="vis-eye-btn" type="button" title="${visible ? 'Ocultar' : 'Mostrar'}" aria-label="Alternar visibilidad de ${r.name}">
          ${visible ? '👁' : '🚫'}
        </button>
      `;

      row.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('.vis-eye-btn')) return;
        if (!brainScene.getRegionVisibility(r.id)) {
          brainScene.setRegionVisibility(r.id, true);
        }
        // If deep structure or hidden cortical region (insula/cingulate/pituitary/pineal/fornix/willis) selected while cortex is opaque, make cortex translucent
        const isHiddenInside =
          r.category === 'Estructuras Profundas' ||
          r.id.startsWith('insula_') ||
          r.id.startsWith('cingulate_') ||
          r.id === 'pituitary_gland' ||
          r.id === 'pineal_gland' ||
          r.id === 'fornix_mammillary' ||
          r.id === 'circle_of_willis';
        if (isHiddenInside && Number(sliderCortexOpacity.value) > 35) {
          sliderCortexOpacity.value = '22';
          valCortexOpacity.textContent = '22%';
          brainScene.setCortexOpacity(0.22);
        }
        brainScene.selectRegion(r.id, true);
      });

      const eyeBtn = row.querySelector('.vis-eye-btn') as HTMLButtonElement;
      eyeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextVis = !brainScene.getRegionVisibility(r.id);
        brainScene.setRegionVisibility(r.id, nextVis);
        renderStructureList(structureSearchInput.value);
        if (brainScene.getSelectedRegionId() === r.id) {
          updateInspector(REGION_MAP[r.id]);
        }
      });

      listWrap.appendChild(row);
    }

    groupEl.appendChild(listWrap);
    structureListEl.appendChild(groupEl);
  }
}

// ==================== INSPECTOR PANEL ====================
function updateInspector(
  region: BrainRegionInfo | null,
  parcelKey: string | null = null
): void {
  if (!region) {
    rightPanel.classList.add('collapsed');
    return;
  }

  inspectorCategory.textContent = region.category;
  inspectorHemi.textContent =
    region.hemisphere === 'Bilateral'
      ? 'Bilateral / Línea media'
      : `Hemisferio ${region.hemisphere}`;
  inspectorTitle.textContent = region.name;
  inspectorLatin.textContent = region.latinName;

  const pInfo = getParcelInfo(parcelKey);
  if (pInfo) {
    inspectorParcelName.textContent = pInfo.name;
    inspectorParcelBa.textContent = pInfo.brodmann;
    inspectorParcelFn.textContent = pInfo.function;
    inspectorParcelBox.classList.remove('hidden');
  } else {
    inspectorParcelBox.classList.add('hidden');
  }

  inspectorDesc.textContent = region.description;

  inspectorFunctions.innerHTML = '';
  for (const fn of region.functions) {
    const li = document.createElement('li');
    li.textContent = fn;
    inspectorFunctions.appendChild(li);
  }

  inspectorBrodmann.textContent = region.brodmannAreas;
  inspectorClinical.textContent = region.clinicalNote;

  inspectorConnections.innerHTML = '';
  for (const connId of region.connections) {
    const target = REGION_MAP[connId];
    if (!target) continue;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'conn-chip';
    chip.innerHTML = `<span class="pin-dot" style="background:${target.functionalColor}"></span>${target.shortName}`;
    chip.addEventListener('click', () => {
      if (!brainScene.getRegionVisibility(target.id)) {
        brainScene.setRegionVisibility(target.id, true);
      }
      if (!target.isCortex && target.category === 'Estructuras Profundas' && Number(sliderCortexOpacity.value) > 40) {
        sliderCortexOpacity.value = '26';
        valCortexOpacity.textContent = '26%';
        brainScene.setCortexOpacity(0.26);
      }
      brainScene.selectRegion(target.id, true);
    });
    inspectorConnections.appendChild(chip);
  }

  const isIso = brainScene.isIsolated(region.id);
  btnIsolateRegion.textContent = isIso ? 'Mostrar todo' : 'Aislar';
  btnIsolateRegion.classList.toggle('active', isIso);

  const vis = brainScene.getRegionVisibility(region.id);
  btnToggleRegionVis.textContent = vis ? 'Ocultar' : 'Mostrar';

  rightPanel.classList.remove('collapsed');
}

// ==================== FUNCTIONAL SCENARIOS ====================
function renderScenarios(): void {
  scenarioListEl.innerHTML = '';
  for (const sc of FUNCTIONAL_SCENARIOS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `scenario-card${sc.id === activeScenarioId ? ' active' : ''}`;
    btn.innerHTML = `
      <span class="scenario-icon">${sc.icon}</span>
      <div>
        <div class="scenario-name">${sc.name}</div>
        <div class="scenario-short">${sc.shortDesc}</div>
      </div>
    `;
    btn.addEventListener('click', () => {
      activeScenarioId = sc.id;
      brainScene.setScenario(sc.id);
      if (!chkTracts.checked) {
        chkTracts.checked = true;
        brainScene.setShowTracts(true);
      }
      // Gently lower cortex opacity slightly if scenario highlights deep tracts so pathways shine clearly!
      if (sc.id !== 'rest' && Number(sliderCortexOpacity.value) > 65) {
        sliderCortexOpacity.value = '55';
        valCortexOpacity.textContent = '55%';
        brainScene.setCortexOpacity(0.55);
      }
      renderScenarios();
    });
    scenarioListEl.appendChild(btn);
  }

  const active = FUNCTIONAL_SCENARIOS.find((s) => s.id === activeScenarioId);
  if (active) {
    scenarioDetailEl.textContent = active.description;
  }
}

// ==================== QUIZ MODE ====================
function startQuiz(): void {
  quizActive = true;
  quizIndex = 0;
  quizCorrect = 0;
  quizAnswered = 0;
  btnQuiz.classList.add('active');
  quizBanner.classList.remove('hidden');
  rightPanel.classList.add('collapsed');
  brainScene.setShowLabels(false);
  chkLabels.checked = false;
  brainScene.showAllRegions();
  renderStructureList(structureSearchInput.value);
  loadQuizQuestion();
}

function stopQuiz(): void {
  quizActive = false;
  btnQuiz.classList.remove('active');
  quizBanner.classList.add('hidden');
  sliderCortexOpacity.value = '100';
  valCortexOpacity.textContent = '100%';
  brainScene.setCortexOpacity(1);
  sliderExplode.value = '0';
  valExplode.textContent = '0%';
  brainScene.setExplode(0);
}

function loadQuizQuestion(): void {
  quizCurrentSolved = false;
  const q = QUIZ_QUESTIONS[quizIndex % QUIZ_QUESTIONS.length];
  quizPromptEl.textContent = q.prompt;
  quizFeedbackEl.textContent = '';
  quizFeedbackEl.className = 'quiz-feedback';
  quizScoreEl.textContent = `Puntuación: ${quizCorrect} / ${quizAnswered}`;

  if (q.isDeep) {
    sliderCortexOpacity.value = '22';
    valCortexOpacity.textContent = '22%';
    brainScene.setCortexOpacity(0.22);
  } else {
    sliderCortexOpacity.value = '100';
    valCortexOpacity.textContent = '100%';
    brainScene.setCortexOpacity(1);
  }
}

function handleQuizClick(region: BrainRegionInfo): void {
  if (quizCurrentSolved) return;
  const q = QUIZ_QUESTIONS[quizIndex % QUIZ_QUESTIONS.length];
  const isRight = q.targetIds.includes(region.id);

  if (isRight) {
    quizCurrentSolved = true;
    quizCorrect++;
    quizAnswered++;
    brainScene.flashRegion(region.id, '#34d399');
    quizFeedbackEl.textContent = `✓ ${q.explanation}`;
    quizFeedbackEl.className = 'quiz-feedback correct';
  } else {
    quizAnswered++;
    brainScene.flashRegion(region.id, '#fb7185');
    quizFeedbackEl.textContent = `✗ Seleccionaste "${region.name}". ¡Inténtalo de nuevo!`;
    quizFeedbackEl.className = 'quiz-feedback wrong';
  }
  quizScoreEl.textContent = `Puntuación: ${quizCorrect} / ${quizAnswered}`;
}

// ==================== WIRE UI EVENTS ====================

// Top Render Mode Pills
document.querySelectorAll<HTMLButtonElement>('[data-render-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.renderMode as RenderMode;
    document.querySelectorAll('[data-render-mode]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    brainScene.setRenderMode(mode);
  });
});

// Left Panel Tabs
document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll('[data-tab]').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');

    document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
    document.getElementById(`tab-${tab}`)?.classList.add('active');
  });
});

// Search
structureSearchInput.addEventListener('input', () => {
  renderStructureList(structureSearchInput.value);
});

// Quick visibility buttons
document.getElementById('btn-show-all')?.addEventListener('click', () => {
  cortexHidden = false;
  brainScene.showAllRegions(false);
  applyLayerPeelUI(0);
  sliderCortexOpacity.value = '100';
  valCortexOpacity.textContent = '100%';
  brainScene.setCortexOpacity(1);
  const peelBtn = document.getElementById('btn-peel-cortex');
  if (peelBtn) peelBtn.textContent = 'Ocultar corteza';
  renderStructureList(structureSearchInput.value);
});

btnToggleHead.addEventListener('click', () => {
  const nextLevel = brainScene.getLayerPeelLevel() > 0 ? 0 : 6;
  applyLayerPeelUI(nextLevel);
  if (nextLevel === 6) {
    brainScene.setCameraPreset('reset');
  }
});

document.getElementById('btn-toggle-eyes')?.addEventListener('click', () => {
  const nextVis = !brainScene.getRegionVisibility('eyes_optic');
  brainScene.setRegionVisibility('eyes_optic', nextVis);
  renderStructureList(structureSearchInput.value);
});

sliderLayerPeel.addEventListener('input', () => {
  applyLayerPeelUI(Number(sliderLayerPeel.value));
});

sliderLayerOpacity.addEventListener('input', () => {
  const v = Number(sliderLayerOpacity.value);
  valLayerOpacity.textContent = `${v}%`;
  brainScene.setProtectiveOpacity(v / 100);
});

document.getElementById('btn-peel-cortex')?.addEventListener('click', (e) => {
  cortexHidden = !cortexHidden;
  brainScene.toggleCortexVisibility(cortexHidden);
  (e.currentTarget as HTMLButtonElement).textContent = cortexHidden
    ? 'Mostrar corteza'
    : 'Ocultar corteza';
  renderStructureList(structureSearchInput.value);
});

document.getElementById('btn-left-hemi')?.addEventListener('click', () => {
  brainScene.toggleHemisphereVisibility('Izquierdo');
  renderStructureList(structureSearchInput.value);
});

document.getElementById('btn-right-hemi')?.addEventListener('click', () => {
  brainScene.toggleHemisphereVisibility('Derecho');
  renderStructureList(structureSearchInput.value);
});

// Sliders
sliderExplode.addEventListener('input', () => {
  const v = Number(sliderExplode.value);
  valExplode.textContent = `${v}%`;
  brainScene.setExplode(v / 100);
});

sliderCortexOpacity.addEventListener('input', () => {
  const v = Number(sliderCortexOpacity.value);
  valCortexOpacity.textContent = `${v}%`;
  brainScene.setCortexOpacity(v / 100);
});

// Slicing Plane
document.querySelectorAll<HTMLButtonElement>('[data-slice]').forEach((btn) => {
  btn.addEventListener('click', () => {
    currentSliceAxis = btn.dataset.slice as SliceAxis;
    document.querySelectorAll('[data-slice]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    sliceSliderWrap.classList.toggle('hidden', currentSliceAxis === 'none');
    const pos = Number(sliderSlicePos.value) / 100;
    brainScene.setSlice(currentSliceAxis, pos, chkSliceInvert.checked);
  });
});

sliderSlicePos.addEventListener('input', () => {
  const pos = Number(sliderSlicePos.value) / 100;
  valSlicePos.textContent = pos.toFixed(2);
  brainScene.setSlice(currentSliceAxis, pos, chkSliceInvert.checked);
});

chkSliceInvert.addEventListener('change', () => {
  const pos = Number(sliderSlicePos.value) / 100;
  brainScene.setSlice(currentSliceAxis, pos, chkSliceInvert.checked);
});

chkMriPlane.addEventListener('change', () => {
  brainScene.setShowMriPlane(chkMriPlane.checked);
});

// Toggles
chkLabels.addEventListener('change', () => {
  brainScene.setShowLabels(chkLabels.checked);
});

chkTracts.addEventListener('change', () => {
  brainScene.setShowTracts(chkTracts.checked);
});

chkAutoRotate.addEventListener('change', () => {
  brainScene.setAutoRotate(chkAutoRotate.checked);
});

// Inspector Buttons
btnCloseInspector.addEventListener('click', () => {
  brainScene.selectRegion(null, false);
});

btnFocusRegion.addEventListener('click', () => {
  const id = brainScene.getSelectedRegionId();
  if (id) brainScene.focusOnRegion(id);
});

btnIsolateRegion.addEventListener('click', () => {
  const id = brainScene.getSelectedRegionId();
  if (!id) return;
  const nowIsolated = brainScene.isolateRegion(id);
  btnIsolateRegion.textContent = nowIsolated ? 'Mostrar todo' : 'Aislar';
  btnIsolateRegion.classList.toggle('active', nowIsolated);
  renderStructureList(structureSearchInput.value);
});

btnToggleRegionVis.addEventListener('click', () => {
  const id = brainScene.getSelectedRegionId();
  if (!id) return;
  const next = !brainScene.getRegionVisibility(id);
  brainScene.setRegionVisibility(id, next);
  btnToggleRegionVis.textContent = next ? 'Ocultar' : 'Mostrar';
  renderStructureList(structureSearchInput.value);
});

// Camera Preset Buttons
document.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((btn) => {
  btn.addEventListener('click', () => {
    brainScene.setCameraPreset(btn.dataset.cam as CameraPreset);
  });
});

// Quiz Controls
btnQuiz.addEventListener('click', () => {
  if (quizActive) {
    stopQuiz();
  } else {
    startQuiz();
  }
});

btnExitQuiz.addEventListener('click', stopQuiz);

btnQuizHint.addEventListener('click', () => {
  sliderExplode.value = '55';
  valExplode.textContent = '55%';
  brainScene.setExplode(0.55);
  sliderCortexOpacity.value = '20';
  valCortexOpacity.textContent = '20%';
  brainScene.setCortexOpacity(0.2);
});

btnQuizNext.addEventListener('click', () => {
  quizIndex++;
  sliderExplode.value = '0';
  valExplode.textContent = '0%';
  brainScene.setExplode(0);
  loadQuizQuestion();
});

// References Modal
function openReferencesModal(): void {
  referencesModal.classList.remove('hidden');
  refsCopyStatus.textContent = '';
}

function closeReferencesModal(): void {
  referencesModal.classList.add('hidden');
}

btnReferences.addEventListener('click', openReferencesModal);
btnCloseReferences.addEventListener('click', closeReferencesModal);
btnCloseReferencesFoot.addEventListener('click', closeReferencesModal);
referencesModal.addEventListener('click', (e) => {
  if (e.target === referencesModal) closeReferencesModal();
});

btnCopyRefs.addEventListener('click', async () => {
  const citationText = [
    '1. Brainder / FreeSurfer 3D Brain Meshes (Anderson M. Winkler, CC BY-SA 3.0): https://brainder.org/brain-for-blender',
    '   - Desikan RS, Ségonne F, Fischl B, et al. (2006). An automated labeling system for subdividing the human cerebral cortex on MRI scans into gyral based regions of interest. NeuroImage, 31(3), 968-980.',
    '   - Fischl B, Salat DH, Busa E, et al. (2002). Whole brain segmentation: automated labeling of neuroanatomical structures in the human brain. Neuron, 33(3), 341-355.',
    '2. MNI152 / ICBM 152 T1 1 mm Template (Montreal Neurological Institute / FSL): https://nist.mni.mcgill.ca/icbm-152-nonlinear-atlases-2009/',
    '   - Fonov V, Evans AC, Botteron K, et al. (2011). Unbiased average age-appropriate atlases for pediatric studies. NeuroImage, 54(1), 313-327.',
    '   - Mazziotta J, Toga A, Evans A, et al. (2001). A probabilistic atlas and reference system for the human brain: International Consortium for Brain Mapping (ICBM). Philos Trans R Soc Lond B Biol Sci, 356(1412), 1293-1322.',
    '   - Grabner G, Janke AL, Budge MM, et al. (2006). Symmetric atlasing and model based segmentation: an application to the hippocampus in older adults. MICCAI, 9(Pt 2), 58-66.',
    '3. Z-Anatomy Open Source 3D Atlas of Human Anatomy (Gauthier Kervyn et al., CC BY-SA 4.0): https://www.z-anatomy.com/',
    '   - Mitsuhashi N, Fujieda K, Tamura T, et al. (2009). BodyParts3D: 3D structure database for anatomical concepts. Nucleic Acids Research, 37(Database issue), D782-D785.',
  ].join('\n');

  try {
    await navigator.clipboard.writeText(citationText);
    refsCopyStatus.textContent = '✓ Citas copiadas al portapapeles';
  } catch {
    refsCopyStatus.textContent = 'Selecciona y copia las citas directamente desde el panel.';
  }
});

// Mobile toggle left panel
document.getElementById('btn-toggle-left')?.addEventListener('click', () => {
  leftPanel.classList.toggle('mobile-open');
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (document.activeElement === structureSearchInput) return;
  if (e.key === 'Escape') {
    if (!referencesModal.classList.contains('hidden')) closeReferencesModal();
    else if (quizActive) stopQuiz();
    else brainScene.selectRegion(null, false);
  } else if (e.key === 'r' || e.key === 'R') {
    brainScene.setCameraPreset('reset');
  }
});

// Initial render
renderStructureList();
renderScenarios();

// Register lightweight Service Worker in production for PWA install & offline binary atlas cache
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Ignore registration failures on unsupported contexts
    });
  });
}
