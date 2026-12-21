export type RegionCategory =
  | 'Corteza Cerebral'
  | 'Estructuras Profundas'
  | 'Cerebelo y Tronco';

export type HemisphereType = 'Izquierdo' | 'Derecho' | 'Bilateral';

export interface BrainRegionInfo {
  id: string;
  name: string;
  shortName: string;
  latinName: string;
  category: RegionCategory;
  hemisphere: HemisphereType;
  isCortex: boolean;
  isFluid?: boolean;
  functionalColor: string;
  anatomicalColor: string;
  sulcusColor: string;
  explodeOffset: [number, number, number];
  labelAnchor: [number, number, number];
  cameraTarget: [number, number, number];
  cameraPosition: [number, number, number];
  summary: string;
  description: string;
  functions: string[];
  brodmannAreas: string;
  clinicalNote: string;
  connections: string[];
  searchKeywords?: string;
}

export interface NeuralPathwayInfo {
  id: string;
  name: string;
  color: string;
  fromRegion: string;
  toRegion: string;
  points: [number, number, number][];
}

export interface FunctionalScenario {
  id: string;
  name: string;
  icon: string;
  shortDesc: string;
  description: string;
  activeRegions: string[];
  activePathways: string[];
  pulseColor: string;
  pulseSpeed: number;
}

export interface QuizQuestion {
  targetIds: string[];
  prompt: string;
  isDeep: boolean;
  explanation: string;
}

export const BRAIN_REGIONS: BrainRegionInfo[] = [
  {
    id: 'frontal_l',
    name: 'Lóbulo Frontal (Izquierdo)',
    shortName: 'Frontal Izq.',
    latinName: 'Lobus frontalis sinister',
    category: 'Corteza Cerebral',
    hemisphere: 'Izquierdo',
    isCortex: true,
    functionalColor: '#38bdf8',
    anatomicalColor: '#e2b5aa',
    sulcusColor: '#7a4039',
    explodeOffset: [0.72, 0.3, 0.92],
    labelAnchor: [0.95, 0.65, 1.35],
    cameraTarget: [0.65, 0.48, 0.9],
    cameraPosition: [4.6, 2.0, 4.8],
    summary: 'Funciones ejecutivas, corteza motora (M1), prefrontal y Área de Broca.',
    description:
      'El lóbulo frontal izquierdo dirige las funciones ejecutivas superiores, la planificación, la toma de decisiones, el movimiento voluntario del hemicuerpo derecho (giro precentral) y alberga el área de Broca (pars opercularis y triangularis) para la articulación del lenguaje.',
    functions: [
      'Planificación, razonamiento lógico y memoria de trabajo (DLPFC)',
      'Producción articulada y sintaxis del lenguaje (Área de Broca)',
      'Control motor voluntario del hemicuerpo derecho (Giro Precentral)',
      'Control inhibitorio, evaluación de recompensas y conducta social',
    ],
    brodmannAreas: '11 giros Desikan-Killiany · Áreas 4, 6, 8, 9-12, 44-45 (Broca), 46-47',
    clinicalNote:
      'Lesiones en el área de Broca producen afasia expresiva; el daño prefrontal dorsolateral u orbitofrontal altera la planificación y el control de impulsos.',
    connections: ['parietal_l', 'temporal_l', 'cingulate_l', 'insula_l', 'basal_ganglia', 'corpus_callosum'],
    searchKeywords: 'broca motora precentral prefrontal orbitofrontal',
  },
  {
    id: 'frontal_r',
    name: 'Lóbulo Frontal (Derecho)',
    shortName: 'Frontal Der.',
    latinName: 'Lobus frontalis dexter',
    category: 'Corteza Cerebral',
    hemisphere: 'Derecho',
    isCortex: true,
    functionalColor: '#0ea5e9',
    anatomicalColor: '#e2b5aa',
    sulcusColor: '#7a4039',
    explodeOffset: [-0.72, 0.3, 0.92],
    labelAnchor: [-0.95, 0.65, 1.35],
    cameraTarget: [-0.65, 0.48, 0.9],
    cameraPosition: [-4.6, 2.0, 4.8],
    summary: 'Atención sostenida, prosodia emocional, creatividad y control motor izquierdo.',
    description:
      'El lóbulo frontal derecho coordina la atención sostenida, la regulación emocional, la prosodia afectiva del habla, el pensamiento divergente y el control motor voluntario del lado izquierdo del cuerpo.',
    functions: [
      'Atención sostenida y monitorización global del entorno',
      'Expresión emocional y prosodia del lenguaje',
      'Control motor voluntario del hemicuerpo izquierdo (Giro Precentral)',
      'Empatía, inhibición conductual y evaluación de contexto social',
    ],
    brodmannAreas: '11 giros Desikan-Killiany · Áreas 4, 6, 8, 9-12, 44-47',
    clinicalNote:
      'Alteraciones en el córtex frontal derecho afectan la interpretación del tono emocional y la inhibición de respuestas automáticas.',
    connections: ['parietal_r', 'temporal_r', 'cingulate_r', 'insula_r', 'basal_ganglia', 'corpus_callosum'],
    searchKeywords: 'motora precentral prefrontal atencion prosodia',
  },
  {
    id: 'parietal_l',
    name: 'Lóbulo Parietal (Izquierdo)',
    shortName: 'Parietal Izq.',
    latinName: 'Lobus parietalis sinister',
    category: 'Corteza Cerebral',
    hemisphere: 'Izquierdo',
    isCortex: true,
    functionalColor: '#a78bfa',
    anatomicalColor: '#ddb0a6',
    sulcusColor: '#753d37',
    explodeOffset: [0.72, 0.88, -0.45],
    labelAnchor: [0.95, 1.2, -0.55],
    cameraTarget: [0.75, 0.65, -0.9],
    cameraPosition: [4.8, 3.2, -2.0],
    summary: 'Corteza somatosensorial (S1), cálculo, lectura y coordinación gestual.',
    description:
      'Ubicado detrás del surco central real, el lóbulo parietal izquierdo integra tacto, dolor y propiocepción del hemicuerpo derecho (giro postcentral), y coordina el cálculo, la lectura y la praxia (giros angular y supramarginal).',
    functions: [
      'Corteza somatosensorial primaria (Giro Postcentral)',
      'Procesamiento numérico, aritmética y lectura simbólica (Giro Angular)',
      'Coordinación mano-ojo y uso de herramientas (praxia)',
      'Memoria episódica y consciencia espacial (Precúneo)',
    ],
    brodmannAreas: '5 giros Desikan-Killiany · Áreas 1, 2, 3, 5, 7, 39, 40',
    clinicalNote:
      'El daño en el giro angular izquierdo puede causar síndrome de Gerstmann (acalculia, agrafia y desorientación izquierda-derecha).',
    connections: ['frontal_l', 'occipital_l', 'temporal_l', 'cingulate_l', 'thalamus', 'corpus_callosum'],
    searchKeywords: 'somatosensorial postcentral tacto angular supramarginal precuneo',
  },
  {
    id: 'parietal_r',
    name: 'Lóbulo Parietal (Derecho)',
    shortName: 'Parietal Der.',
    latinName: 'Lobus parietalis dexter',
    category: 'Corteza Cerebral',
    hemisphere: 'Derecho',
    isCortex: true,
    functionalColor: '#8b5cf6',
    anatomicalColor: '#ddb0a6',
    sulcusColor: '#753d37',
    explodeOffset: [-0.72, 0.88, -0.45],
    labelAnchor: [-0.95, 1.2, -0.55],
    cameraTarget: [-0.75, 0.65, -0.9],
    cameraPosition: [-4.8, 3.2, -2.0],
    summary: 'Orientación espacial 3D, mapa corporal y atención visoespacial.',
    description:
      'El lóbulo parietal derecho construye nuestro mapa mental del espacio tridimensional, integra la atención hacia ambos lados del campo visual y representa el esquema corporal en movimiento.',
    functions: [
      'Percepción espacial tridimensional y navegación',
      'Atención visoespacial global',
      'Representación del esquema corporal y propiocepción izquierda',
      'Integración táctil-visual en el lobulillo parietal superior',
    ],
    brodmannAreas: '5 giros Desikan-Killiany · Áreas 1, 2, 3, 5, 7, 39, 40',
    clinicalNote:
      'Las lesiones parietales derechas suelen provocar heminegligencia espacial (ignorar el lado izquierdo del espacio visual).',
    connections: ['frontal_r', 'occipital_r', 'temporal_r', 'cingulate_r', 'thalamus', 'corpus_callosum'],
    searchKeywords: 'somatosensorial postcentral espacial precuneo',
  },
  {
    id: 'temporal_l',
    name: 'Lóbulo Temporal (Izquierdo)',
    shortName: 'Temporal Izq.',
    latinName: 'Lobus temporalis sinister',
    category: 'Corteza Cerebral',
    hemisphere: 'Izquierdo',
    isCortex: true,
    functionalColor: '#34d399',
    anatomicalColor: '#dfb1a5',
    sulcusColor: '#784038',
    explodeOffset: [1.12, -0.4, 0.05],
    labelAnchor: [1.38, -0.45, -0.1],
    cameraTarget: [1.05, -0.45, -0.2],
    cameraPosition: [5.8, -0.1, 0.6],
    summary: 'Audición (Heschl), comprensión verbal (Wernicke) y memoria semántica.',
    description:
      'Separado por la cisura de Silvio, el lóbulo temporal izquierdo aloja la corteza auditiva primaria (Heschl), el área de Wernicke en el giro temporal superior, la corteza entorrinal y parahipocampal que alimentan al hipocampo.',
    functions: [
      'Comprensión del lenguaje hablado (Área de Wernicke)',
      'Corteza auditiva primaria (Giro de Heschl)',
      'Memoria verbal, léxico y reconocimiento de palabras',
      'Puerta cortical hacia el hipocampo (Entorrinal y Parahipocampal)',
    ],
    brodmannAreas: '9 giros Desikan-Killiany · Áreas 20, 21, 22 (Wernicke), 28, 37, 38, 41-42',
    clinicalNote:
      'Lesiones en el área de Wernicke causan afasia receptiva: habla fluida pero con dificultad severa para comprender el lenguaje.',
    connections: ['frontal_l', 'parietal_l', 'occipital_l', 'hippocampus', 'amygdala', 'insula_l'],
    searchKeywords: 'wernicke audicion heschl fusiforme entorrinal parahipocampal lenguaje',
  },
  {
    id: 'temporal_r',
    name: 'Lóbulo Temporal (Derecho)',
    shortName: 'Temporal Der.',
    latinName: 'Lobus temporalis dexter',
    category: 'Corteza Cerebral',
    hemisphere: 'Derecho',
    isCortex: true,
    functionalColor: '#10b981',
    anatomicalColor: '#dfb1a5',
    sulcusColor: '#784038',
    explodeOffset: [-1.12, -0.4, 0.05],
    labelAnchor: [-1.38, -0.45, -0.1],
    cameraTarget: [-1.05, -0.45, -0.2],
    cameraPosition: [-5.8, -0.1, 0.6],
    summary: 'Reconocimiento facial (giro fusiforme), música y memoria visoespacial.',
    description:
      'El lóbulo temporal derecho está especializado en el procesamiento de melodías y timbre musical, el reconocimiento de rostros (giro fusiforme), y la memoria visual y socioemocional.',
    functions: [
      'Reconocimiento de rostros y expresiones (Giro Fusiforme)',
      'Procesamiento musical: melodía, armonía y timbre',
      'Memoria visual no verbal y reconocimiento de escenas',
      'Interpretación de tonos de voz y señales sociales',
    ],
    brodmannAreas: '9 giros Desikan-Killiany · Áreas 20, 21, 22, 28, 37 (Fusiforme), 38, 41-42',
    clinicalNote:
      'El daño en el giro fusiforme derecho produce prosopagnosia (incapacidad de reconocer rostros familiares).',
    connections: ['frontal_r', 'parietal_r', 'occipital_r', 'hippocampus', 'amygdala', 'insula_r'],
    searchKeywords: 'fusiforme rostros musica audicion entorrinal',
  },
  {
    id: 'occipital_l',
    name: 'Lóbulo Occipital (Izquierdo)',
    shortName: 'Occipital Izq.',
    latinName: 'Lobus occipitalis sinister',
    category: 'Corteza Cerebral',
    hemisphere: 'Izquierdo',
    isCortex: true,
    functionalColor: '#fb923c',
    anatomicalColor: '#dcaea4',
    sulcusColor: '#733b35',
    explodeOffset: [0.62, 0.05, -1.12],
    labelAnchor: [0.68, -0.15, -1.82],
    cameraTarget: [0.45, -0.25, -1.55],
    cameraPosition: [3.6, 0.8, -5.6],
    summary: 'Corteza visual primaria V1 (pericalcarina), cúneo y giro lingual.',
    description:
      'En el polo posterior del cerebro, el lóbulo occipital izquierdo recibe las radiaciones ópticas desde el tálamo hacia la corteza pericalcarina (V1) para decodificar bordes, color, profundidad y movimiento del hemicampo visual derecho.',
    functions: [
      'Corteza visual primaria V1 (Corteza Pericalcarina)',
      'Análisis de color, orientación, contraste y movimiento',
      'Proyección a las vías dorsal (parietal) y ventral (temporal)',
      'Reconocimiento temprano de letras y siluetas (Lingual y Lateral)',
    ],
    brodmannAreas: '4 giros Desikan-Killiany · Áreas 17 (V1), 18 (V2/V3), 19',
    clinicalNote:
      'Una lesión occipital unilateral produce hemianopsia homónima contralateral (pérdida visual en la mitad opuesta del campo).',
    connections: ['parietal_l', 'temporal_l', 'thalamus', 'corpus_callosum'],
    searchKeywords: 'vision v1 pericalcarina cuneo lingual visual',
  },
  {
    id: 'occipital_r',
    name: 'Lóbulo Occipital (Derecho)',
    shortName: 'Occipital Der.',
    latinName: 'Lobus occipitalis dexter',
    category: 'Corteza Cerebral',
    hemisphere: 'Derecho',
    isCortex: true,
    functionalColor: '#f97316',
    anatomicalColor: '#dcaea4',
    sulcusColor: '#733b35',
    explodeOffset: [-0.62, 0.05, -1.12],
    labelAnchor: [-0.68, -0.15, -1.82],
    cameraTarget: [-0.45, -0.25, -1.55],
    cameraPosition: [-3.6, 0.8, -5.6],
    summary: 'Procesamiento visual primario V1 del hemicampo visual izquierdo.',
    description:
      'El lóbulo occipital derecho decodifica la escena visual del hemicampo izquierdo, integrando forma, color, profundidad estereoscópica y flujo óptico.',
    functions: [
      'Corteza visual primaria V1 del campo visual izquierdo',
      'Percepción de profundidad, escena global y movimiento',
      'Integración visoespacial rápida con el parietal derecho',
      'Discriminación cromática y de contraste',
    ],
    brodmannAreas: '4 giros Desikan-Killiany · Áreas 17 (V1), 18, 19',
    clinicalNote:
      'La hiperexcitabilidad cortical occipital se asocia a auras visuales geométricas (escotomas centelleantes en migraña).',
    connections: ['parietal_r', 'temporal_r', 'thalamus', 'corpus_callosum'],
    searchKeywords: 'vision v1 pericalcarina cuneo lingual visual',
  },
  {
    id: 'cingulate_l',
    name: 'Corteza Cingulada (Izquierda)',
    shortName: 'Cíngulo Izq.',
    latinName: 'Gyrus cinguli sinister',
    category: 'Corteza Cerebral',
    hemisphere: 'Izquierdo',
    isCortex: true,
    functionalColor: '#fb7185',
    anatomicalColor: '#d9a49c',
    sulcusColor: '#723a35',
    explodeOffset: [0.35, 0.62, 0.08],
    labelAnchor: [0.22, 0.55, 0.2],
    cameraTarget: [0.12, 0.36, 0.14],
    cameraPosition: [3.8, 1.4, 2.2],
    summary: 'Lóbulo límbico medial: emoción, detección de conflictos, dolor y Red por Defecto.',
    description:
      'Arco cortical medial que envuelve directamente el cuerpo calloso. Su porción anterior procesa conflictos cognitivos, motivación y componente afectivo del dolor, mientras la posterior es un nodo central de la Red por Defecto y la memoria autobiográfica.',
    functions: [
      'Detección de errores y resolución de conflictos cognitivos (ACC)',
      'Regulación emocional y procesamiento afectivo del dolor',
      'Introspección y Red por Defecto (Cíngulo Posterior)',
      'Enlace anatómico entre corteza prefrontal e hipocampo',
    ],
    brodmannAreas: '4 segmentos Desikan-Killiany · Áreas 23, 24, 29, 30, 31, 32',
    clinicalNote:
      'Alteraciones en el cíngulo anterior se relacionan con apatía, depresión mayor, trastorno obsesivo-compulsivo y dolor crónico.',
    connections: ['frontal_l', 'parietal_l', 'corpus_callosum', 'hippocampus', 'amygdala'],
    searchKeywords: 'cingulo limbico emocion dolor error defecto',
  },
  {
    id: 'cingulate_r',
    name: 'Corteza Cingulada (Derecha)',
    shortName: 'Cíngulo Der.',
    latinName: 'Gyrus cinguli dexter',
    category: 'Corteza Cerebral',
    hemisphere: 'Derecho',
    isCortex: true,
    functionalColor: '#f43f5e',
    anatomicalColor: '#d9a49c',
    sulcusColor: '#723a35',
    explodeOffset: [-0.35, 0.62, 0.08],
    labelAnchor: [-0.22, 0.55, 0.2],
    cameraTarget: [-0.12, 0.36, 0.14],
    cameraPosition: [-3.8, 1.4, 2.2],
    summary: 'Red de saliencia, empatía emocional, atención y autoconciencia.',
    description:
      'En estrecha coordinación con la ínsula derecha, la corteza cingulada derecha forma parte de la Red de Saliencia, detectando estímulos emocionalmente relevantes y ajustando la respuesta autónoma.',
    functions: [
      'Detección de estímulos relevantes (Red de Saliencia)',
      'Empatía ante el dolor ajeno y regulación autónoma',
      'Integración de memoria autobiográfica y orientación espacial',
      'Transición dinámica entre reposo y tarea focalizada',
    ],
    brodmannAreas: '4 segmentos Desikan-Killiany · Áreas 23, 24, 29, 30, 31, 32',
    clinicalNote:
      'El cíngulo posterior muestra hipometabolismo temprano en estudios de neuroimagen de la enfermedad de Alzheimer.',
    connections: ['frontal_r', 'parietal_r', 'corpus_callosum', 'hippocampus', 'insula_r'],
    searchKeywords: 'cingulo limbico saliencia empatia',
  },
  {
    id: 'insula_l',
    name: 'Ínsula (Izquierda)',
    shortName: 'Ínsula Izq.',
    latinName: 'Cortex insularis sinister',
    category: 'Corteza Cerebral',
    hemisphere: 'Izquierdo',
    isCortex: true,
    functionalColor: '#2dd4bf',
    anatomicalColor: '#d7a59d',
    sulcusColor: '#703d37',
    explodeOffset: [0.65, -0.05, 0.25],
    labelAnchor: [0.92, -0.05, 0.32],
    cameraTarget: [0.9, -0.07, 0.32],
    cameraPosition: [4.2, 0.4, 1.8],
    summary: 'Lóbulo oculto bajo la cisura de Silvio: interocepción, gusto y habla motora.',
    description:
      'Plegada en la profundidad de la cisura lateral (Silvio) bajo los opérculos frontal, parietal y temporal, la ínsula izquierda integra sensaciones viscerales internas, el sentido del gusto y la coordinación articulatoria fina del habla.',
    functions: [
      'Interocepción: percepción del ritmo cardíaco, respiración y vísceras',
      'Corteza gustativa primaria y procesamiento del asco',
      'Coordinación motora fina de la articulación del habla',
      'Integración emocional de señales corporales',
    ],
    brodmannAreas: 'Lóbulo de la Ínsula (Desikan-Killiany) · Áreas 13, 14, 16',
    clinicalNote:
      'Lesiones en la ínsula anterior izquierda se asocian a apraxia del habla (dificultad para secuenciar movimientos articulatorios).',
    connections: ['frontal_l', 'temporal_l', 'amygdala', 'cingulate_l', 'thalamus'],
    searchKeywords: 'insula silvio gusto interocepcion apraxia',
  },
  {
    id: 'insula_r',
    name: 'Ínsula (Derecha)',
    shortName: 'Ínsula Der.',
    latinName: 'Cortex insularis dexter',
    category: 'Corteza Cerebral',
    hemisphere: 'Derecho',
    isCortex: true,
    functionalColor: '#14b8a6',
    anatomicalColor: '#d7a59d',
    sulcusColor: '#703d37',
    explodeOffset: [-0.65, -0.05, 0.25],
    labelAnchor: [-0.92, -0.05, 0.32],
    cameraTarget: [-0.9, -0.07, 0.32],
    cameraPosition: [-4.2, 0.4, 1.8],
    summary: 'Consciencia corporal interna, empatía, dolor y control simpático.',
    description:
      'La ínsula derecha es un núcleo dominante para la consciencia interoceptiva subjetiva, la empatía emocional, la percepción del dolor y la regulación simpática del sistema nervioso autónomo.',
    functions: [
      'Consciencia subjetiva de estados corporales y emociones',
      'Empatía emocional y lectura de sensaciones viscerales',
      'Nodo líder de la Red de Saliencia',
      'Regulación autónoma simpática y percepción del dolor',
    ],
    brodmannAreas: 'Lóbulo de la Ínsula (Desikan-Killiany) · Áreas 13, 14, 16',
    clinicalNote:
      'El daño insular derecho puede alterar la percepción del riesgo, las ansias adictivas y la regulación autónoma cardíaca.',
    connections: ['frontal_r', 'temporal_r', 'amygdala', 'cingulate_r', 'thalamus'],
    searchKeywords: 'insula silvio interocepcion empatia saliencia',
  },
  {
    id: 'corpus_callosum',
    name: 'Cuerpo Calloso',
    shortName: 'Cuerpo Calloso',
    latinName: 'Corpus callosum',
    category: 'Estructuras Profundas',
    hemisphere: 'Bilateral',
    isCortex: false,
    functionalColor: '#e2e8f0',
    anatomicalColor: '#f3ebe3',
    sulcusColor: '#b9a89a',
    explodeOffset: [0, 0.42, 0.08],
    labelAnchor: [0, 0.38, 0.22],
    cameraTarget: [0, 0.24, 0.21],
    cameraPosition: [3.6, 1.2, 2.2],
    summary: 'Puente comisural de +200 millones de axones que une ambos hemisferios.',
    description:
      'Reconstruido en sus 5 segmentos anatómicos reales (anterior, medio-anterior, central, medio-posterior y esplenio posterior), el cuerpo calloso sincroniza de manera instantánea las funciones sensoriales, motoras y cognitivas de ambos hemisferios.',
    functions: [
      'Sincronización interhemisférica de señales sensoriales y motoras',
      'Integración entre lenguaje izquierdo y prosodia/contexto derecho',
      'Coordinación bimanual de alta precisión',
      'Unificación de ambos hemicampos visuales',
    ],
    brodmannAreas: '5 segmentos FreeSurfer · Rodilla (Genu), Cuerpo (Truncus) y Esplenio',
    clinicalNote:
      'Su sección quirúrgica (callosotomía en epilepsias refractarias) origina el síndrome de desconexión interhemisférica ("cerebro dividido").',
    connections: ['frontal_l', 'frontal_r', 'parietal_l', 'parietal_r', 'occipital_l', 'occipital_r', 'cingulate_l', 'cingulate_r'],
    searchKeywords: 'comisura genu esplenio hemisferios sustancia blanca',
  },
  {
    id: 'thalamus',
    name: 'Tálamo',
    shortName: 'Tálamo',
    latinName: 'Thalamus',
    category: 'Estructuras Profundas',
    hemisphere: 'Bilateral',
    isCortex: false,
    functionalColor: '#f43f5e',
    anatomicalColor: '#cf958d',
    sulcusColor: '#7a4440',
    explodeOffset: [0, 0.02, -0.1],
    labelAnchor: [0.35, 0.02, -0.1],
    cameraTarget: [0, -0.02, -0.11],
    cameraPosition: [3.4, 0.6, 2.4],
    summary: 'Estación central de relevo sensorial, motor y compuerta de atención.',
    description:
      'Dos voluminosos núcleos ovoides bilaterales en el núcleo del diencéfalo. Toda la información sensorial (excepto el olfato directo) pasa, se filtra y se modula en el tálamo antes de proyectarse hacia la corteza.',
    functions: [
      'Relevo de señales visuales, auditivas, táctiles y gustativas',
      'Compuerta de atención selectiva y filtrado sensorial',
      'Integración motora entre ganglios basales, cerebelo y corteza',
      'Regulación de ritmos corticales de sueño y vigilia',
    ],
    brodmannAreas: 'Diencéfalo · Núcleos anteriores, ventrales, dorsomedial, LGN, MGN y pulvinar',
    clinicalNote:
      'Infartos talámicos pueden ocasionar pérdida hemisensorial contralateral o síndrome de dolor neuropático talámico.',
    connections: ['frontal_l', 'frontal_r', 'parietal_l', 'parietal_r', 'occipital_l', 'occipital_r', 'basal_ganglia', 'cerebellum', 'brainstem'],
    searchKeywords: 'talamo relevo diencefalo sensorial',
  },
  {
    id: 'basal_ganglia',
    name: 'Ganglios Basales (Caudado, Putamen y Pálido)',
    shortName: 'Ganglios Basales',
    latinName: 'Nuclei basales (Caudatus, Putamen, Pallidum, Accumbens)',
    category: 'Estructuras Profundas',
    hemisphere: 'Bilateral',
    isCortex: false,
    functionalColor: '#a3e635',
    anatomicalColor: '#d09b8f',
    sulcusColor: '#7a4b41',
    explodeOffset: [0, 0.16, 0.45],
    labelAnchor: [0.65, 0.08, 0.42],
    cameraTarget: [0, -0.05, 0.42],
    cameraPosition: [3.8, 0.9, 3.2],
    summary: 'Selección de acciones, fluidez motora, hábitos y circuito de recompensa.',
    description:
      'Conjunto real de núcleos subcorticales profundos formado por el núcleo caudado (en forma de C abrazando los ventrículos), el putamen, el globo pálido y el núcleo accumbens. Actúan como seleccionadores de programas motores, hábitos y motivación dopaminérgica.',
    functions: [
      'Iniciación, selección y suavidad de los movimientos voluntarios',
      'Formación de hábitos y aprendizaje procedimental (Caudado y Putamen)',
      'Modulación inhibitoria tálamo-cortical (Globo Pálido)',
      'Motivación, placer y aprendizaje por recompensa (Núcleo Accumbens)',
    ],
    brodmannAreas: 'Estriado dorsal (Caudado + Putamen), Globo Pálido y Estriado ventral (Accumbens)',
    clinicalNote:
      'Su disfunción dopaminérgica causa trastornos del movimiento como la enfermedad de Parkinson (bradicinesia, rigidez) o la enfermedad de Huntington.',
    connections: ['frontal_l', 'frontal_r', 'thalamus', 'hypothalamus', 'brainstem'],
    searchKeywords: 'caudado putamen palido accumbens estriado parkinson dopamina recompensa',
  },
  {
    id: 'hippocampus',
    name: 'Hipocampo',
    shortName: 'Hipocampo',
    latinName: 'Hippocampus',
    category: 'Estructuras Profundas',
    hemisphere: 'Bilateral',
    isCortex: false,
    functionalColor: '#22d3ee',
    anatomicalColor: '#cca093',
    sulcusColor: '#784e43',
    explodeOffset: [0, -0.26, -0.18],
    labelAnchor: [0.7, -0.48, -0.22],
    cameraTarget: [0, -0.5, -0.2],
    cameraPosition: [3.7, 0.1, 2.5],
    summary: 'Consolidación de memoria a largo plazo y mapas espaciales (células de lugar).',
    description:
      'Estructura bilateral arqueada en el lóbulo temporal medial, esencial para transformar experiencias recientes en recuerdos episódicos consolidados y construir mapas cognitivos de navegación espacial.',
    functions: [
      'Consolidación de la memoria episódica y declarativa a largo plazo',
      'Navegación espacial tridimensional (células de lugar)',
      'Asociación de recuerdos con su contexto temporal y espacial',
      'Neurogénesis adulta en el giro dentado',
    ],
    brodmannAreas: 'Formación hipocampal · Campos CA1-CA4, Subículo y Giro Dentado',
    clinicalNote:
      'Es una de las primeras estructuras con atrofia en la enfermedad de Alzheimer, impidiendo fijar recuerdos nuevos (amnesia anterógrada).',
    connections: ['amygdala', 'temporal_l', 'temporal_r', 'cingulate_l', 'cingulate_r', 'thalamus'],
    searchKeywords: 'hipocampo memoria alzheimer navegacion limbico',
  },
  {
    id: 'amygdala',
    name: 'Amígdala',
    shortName: 'Amígdala',
    latinName: 'Corpus amygdaloideum',
    category: 'Estructuras Profundas',
    hemisphere: 'Bilateral',
    isCortex: false,
    functionalColor: '#f59e0b',
    anatomicalColor: '#d19388',
    sulcusColor: '#7a443c',
    explodeOffset: [0, -0.35, 0.42],
    labelAnchor: [0.68, -0.62, 0.28],
    cameraTarget: [0, -0.6, 0.25],
    cameraPosition: [3.4, -0.2, 3.0],
    summary: 'Centro nuclear del procesamiento emocional, miedo, alerta y memoria afectiva.',
    description:
      'Dos núcleos en forma de almendra situados justo delante de la cabeza de cada hipocampo. Evalúan en milisegundos el valor emocional o de amenaza de un estímulo y activan las respuestas autónoma y hormonal.',
    functions: [
      'Detección rápida de amenazas y condicionamiento del miedo',
      'Modulación emocional de los recuerdos consolidados por el hipocampo',
      'Reconocimiento de expresiones faciales emocionales',
      'Activación de la respuesta de lucha o huida vía hipotálamo',
    ],
    brodmannAreas: 'Complejo nuclear amigdalino (basolateral, corticomedial y central)',
    clinicalNote:
      'La hiperactividad amigdalina se vincula con trastornos de ansiedad y estrés postraumático; su lesión bilateral produce pérdida del miedo (síndrome de Klüver-Bucy).',
    connections: ['hippocampus', 'hypothalamus', 'insula_l', 'insula_r', 'frontal_l', 'temporal_l', 'temporal_r'],
    searchKeywords: 'amigdala miedo emocion ansiedad estres limbico',
  },
  {
    id: 'hypothalamus',
    name: 'Diencéfalo Ventral e Hipotálamo',
    shortName: 'Hipotálamo / VentralDC',
    latinName: 'Hypothalamus et Diencephalon ventrale',
    category: 'Estructuras Profundas',
    hemisphere: 'Bilateral',
    isCortex: false,
    functionalColor: '#c084fc',
    anatomicalColor: '#d49d98',
    sulcusColor: '#7f4c49',
    explodeOffset: [0, -0.45, 0.16],
    labelAnchor: [0.35, -0.42, 0.05],
    cameraTarget: [0, -0.39, -0.01],
    cameraPosition: [3.3, -0.2, 2.8],
    summary: 'Homeostasis, reloj biológico, eje endocrino, sustancia negra y subtálamo.',
    description:
      'Región ventral del diencéfalo situada justo bajo el tálamo y sobre el mesencéfalo: incluye el hipotálamo (control térmico, hambre, sed, ritmos circadianos y eje hipofisario), el núcleo subtalámico y la sustancia negra.',
    functions: [
      'Regulación térmica, apetito, saciedad y balance hídrico',
      'Control del ritmo circadiano y sueño (núcleo supraquiasmático)',
      'Control endocrino del organismo a través de la hipófisis',
      'Modulación motora dopaminérgica (Sustancia Negra y Subtálamo)',
    ],
    brodmannAreas: 'Diencéfalo ventral FreeSurfer (Hipotálamo, Subtálamo, Sustancia Negra, Núcleo Rojo)',
    clinicalNote:
      'El núcleo subtalámico es un objetivo clave de la estimulación cerebral profunda (DBS) en la enfermedad de Parkinson; el hipotálamo regula metabolismo y hormonas.',
    connections: ['thalamus', 'amygdala', 'basal_ganglia', 'brainstem', 'hippocampus'],
    searchKeywords: 'hipotalamo hipofisis subtalamo sustancia negra diencefalo homeostasis sueno',
  },
  {
    id: 'ventricles',
    name: 'Sistema Ventricular (LCR)',
    shortName: 'Ventrículos',
    latinName: 'Systema ventriculare encephali',
    category: 'Estructuras Profundas',
    hemisphere: 'Bilateral',
    isCortex: false,
    isFluid: true,
    functionalColor: '#67e8f9',
    anatomicalColor: '#7dd3fc',
    sulcusColor: '#0284c7',
    explodeOffset: [0, 0.25, -0.15],
    labelAnchor: [-0.42, 0.08, -0.15],
    cameraTarget: [0, -0.16, -0.18],
    cameraPosition: [3.8, 0.9, 2.8],
    summary: 'Cavidades internas llenas de líquido cefalorraquídeo (LCR) que protegen el cerebro.',
    description:
      'Red interconectada de cavidades reales (ventrículos laterales con sus astas frontales, occipitales y temporales, tercer ventrículo entre ambos tálamos y cuarto ventrículo frente al cerebelo) donde los plexos coroideos producen líquido cefalorraquídeo.',
    functions: [
      'Producción y circulación continua de líquido cefalorraquídeo (LCR)',
      'Amortiguación mecánica y flotabilidad que reduce el peso efectivo del encéfalo',
      'Eliminación de metabolitos y regulación de la presión intracraneal',
      'Transporte de nutrientes y señales neuroquímicas',
    ],
    brodmannAreas: 'Ventrículos Laterales (I y II), Tercer Ventrículo (III) y Cuarto Ventrículo (IV)',
    clinicalNote:
      'La obstrucción del flujo de LCR provoca hidrocefalia (dilatación ventricular); su agrandamiento pasivo acompaña la atrofia cerebral.',
    connections: ['corpus_callosum', 'thalamus', 'basal_ganglia', 'hippocampus', 'cerebellum', 'brainstem'],
    searchKeywords: 'ventriculo ventriculos liquido cefalorraquideo lcr hidrocefalia',
  },
  {
    id: 'cerebellum',
    name: 'Cerebelo',
    shortName: 'Cerebelo',
    latinName: 'Cerebellum',
    category: 'Cerebelo y Tronco',
    hemisphere: 'Bilateral',
    isCortex: false,
    functionalColor: '#f472b6',
    anatomicalColor: '#cf948b',
    sulcusColor: '#6f3834',
    explodeOffset: [0, -0.82, -0.98],
    labelAnchor: [0, -1.2, -1.45],
    cameraTarget: [0.05, -1.21, -1.1],
    cameraPosition: [3.4, -0.8, -5.0],
    summary: 'Coordinación motora fina, equilibrio, postura y aprendizaje procedimental.',
    description:
      'Reconstruido con más de 116 000 triángulos de su corteza bilateral real, el cerebelo concentra más de la mitad de todas las neuronas del encéfalo para calibrar la precisión, ritmo y equilibrio de cada movimiento.',
    functions: [
      'Coordinación motora fina y corrección en tiempo real de errores motores',
      'Equilibrio, postura y control ocular preciso',
      'Aprendizaje motor procedimental (deportes, música, escritura)',
      'Sincronización temporal y apoyo a funciones cognitivas y lingüísticas',
    ],
    brodmannAreas: 'Hemisferios cerebelosos izquierdo y derecho · Corteza cerebelosa trilaminar',
    clinicalNote:
      'Las lesiones cerebelosas producen ataxia (incoordinación de la marcha y extremidades), dismetría y temblor de intención.',
    connections: ['brainstem', 'thalamus', 'frontal_l', 'frontal_r', 'ventricles'],
    searchKeywords: 'cerebelo equilibrio coordinacion postura ataxia',
  },
  {
    id: 'brainstem',
    name: 'Tronco Encefálico',
    shortName: 'Tronco Encefálico',
    latinName: 'Truncus encephali',
    category: 'Cerebelo y Tronco',
    hemisphere: 'Bilateral',
    isCortex: false,
    functionalColor: '#fbbf24',
    anatomicalColor: '#e0cfc3',
    sulcusColor: '#91786a',
    explodeOffset: [0, -1.05, -0.05],
    labelAnchor: [0, -1.3, -0.35],
    cameraTarget: [0, -0.94, -0.38],
    cameraPosition: [3.6, -0.8, 3.2],
    summary: 'Regulación autónoma vital: respiración, ritmo cardíaco, sueño y vigilia.',
    description:
      'Formado por el mesencéfalo, la protuberancia (puente de Varolio) y el bulbo raquídeo, conecta el cerebro y el cerebelo con la médula espinal y sostiene todas las funciones autónomas indispensables para la vida.',
    functions: [
      'Control automático de la respiración, ritmo cardíaco y presión arterial',
      'Sistema activador reticular: ciclos de vigilia, sueño y consciencia',
      'Reflejos vitales: deglución, tos, náusea y parpadeo',
      'Origen de los pares craneales III a XII',
    ],
    brodmannAreas: 'Mesencéfalo, Protuberancia (Pons) y Bulbo Raquídeo (Medulla oblongata)',
    clinicalNote:
      'Zona altamente crítica: lesiones pequeñas comprometen la respiración, el nivel de consciencia o los pares craneales.',
    connections: ['cerebellum', 'thalamus', 'hypothalamus', 'basal_ganglia', 'ventricles', 'frontal_l', 'frontal_r'],
    searchKeywords: 'tronco mesencefalo puente protuberancia bulbo respiracion vital',
  },
];

export const REGION_MAP: Record<string, BrainRegionInfo> = Object.fromEntries(
  BRAIN_REGIONS.map((r) => [r.id, r])
);

export const NEURAL_PATHWAYS: NeuralPathwayInfo[] = [
  {
    id: 'arcuate_l',
    name: 'Fascículo Arqueado Izquierdo (Lenguaje)',
    color: '#38bdf8',
    fromRegion: 'temporal_l',
    toRegion: 'frontal_l',
    points: [
      [1.12, -0.35, -0.35],
      [1.18, 0.25, -0.45],
      [1.06, 0.62, 0.05],
      [1.0, 0.32, 0.68],
      [0.88, 0.16, 1.02],
    ],
  },
  {
    id: 'callosal_front',
    name: 'Fibras Callosas Frontales (Forceps Minor)',
    color: '#e2e8f0',
    fromRegion: 'frontal_l',
    toRegion: 'frontal_r',
    points: [
      [0.82, 0.45, 1.15],
      [0.42, 0.35, 0.72],
      [0.0, 0.28, 0.62],
      [-0.42, 0.35, 0.72],
      [-0.82, 0.45, 1.15],
    ],
  },
  {
    id: 'callosal_post',
    name: 'Fibras Callosas Posteriores (Forceps Major)',
    color: '#cbd5e1',
    fromRegion: 'occipital_l',
    toRegion: 'occipital_r',
    points: [
      [0.62, -0.12, -1.52],
      [0.36, 0.18, -0.82],
      [0.0, 0.22, -0.45],
      [-0.36, 0.18, -0.82],
      [-0.62, -0.12, -1.52],
    ],
  },
  {
    id: 'optic_l',
    name: 'Radiación Óptica Izquierda',
    color: '#fb923c',
    fromRegion: 'thalamus',
    toRegion: 'occipital_l',
    points: [
      [0.32, -0.05, -0.14],
      [0.68, -0.18, -0.58],
      [0.65, -0.22, -1.15],
      [0.45, -0.32, -1.62],
    ],
  },
  {
    id: 'optic_r',
    name: 'Radiación Óptica Derecha',
    color: '#f97316',
    fromRegion: 'thalamus',
    toRegion: 'occipital_r',
    points: [
      [-0.32, -0.05, -0.14],
      [-0.68, -0.18, -0.58],
      [-0.65, -0.22, -1.15],
      [-0.45, -0.32, -1.62],
    ],
  },
  {
    id: 'visual_dorsal_l',
    name: 'Vía Visual Dorsal (Occipito-Parietal)',
    color: '#a78bfa',
    fromRegion: 'occipital_l',
    toRegion: 'parietal_l',
    points: [
      [0.48, -0.18, -1.58],
      [0.72, 0.35, -1.25],
      [0.78, 0.72, -0.78],
    ],
  },
  {
    id: 'visual_ventral_r',
    name: 'Vía Visual Ventral (Occipito-Temporal)',
    color: '#34d399',
    fromRegion: 'occipital_r',
    toRegion: 'temporal_r',
    points: [
      [-0.52, -0.3, -1.52],
      [-0.95, -0.48, -0.88],
      [-1.12, -0.52, -0.18],
    ],
  },
  {
    id: 'corticospinal_l',
    name: 'Tracto Corticoespinal Izquierdo (Motor)',
    color: '#fbbf24',
    fromRegion: 'frontal_l',
    toRegion: 'brainstem',
    points: [
      [0.78, 1.05, 0.12],
      [0.54, 0.48, 0.05],
      [0.32, -0.05, -0.1],
      [0.14, -0.68, -0.28],
      [0.04, -1.55, -0.46],
    ],
  },
  {
    id: 'corticospinal_r',
    name: 'Tracto Corticoespinal Derecho (Motor)',
    color: '#f59e0b',
    fromRegion: 'frontal_r',
    toRegion: 'brainstem',
    points: [
      [-0.78, 1.05, 0.12],
      [-0.54, 0.48, 0.05],
      [-0.32, -0.05, -0.1],
      [-0.14, -0.68, -0.28],
      [-0.04, -1.55, -0.46],
    ],
  },
  {
    id: 'striatocortical',
    name: 'Circuito Ganglios Basales ↔ Tálamo ↔ Frontal',
    color: '#a3e635',
    fromRegion: 'basal_ganglia',
    toRegion: 'frontal_l',
    points: [
      [0.52, -0.08, 0.42],
      [0.32, -0.02, -0.08],
      [0.45, 0.36, 0.45],
      [0.62, 0.56, 0.88],
    ],
  },
  {
    id: 'cerebellothalamic',
    name: 'Vía Cerebelo-Talámica-Cortical',
    color: '#f472b6',
    fromRegion: 'cerebellum',
    toRegion: 'thalamus',
    points: [
      [0.48, -1.15, -1.12],
      [0.24, -0.92, -0.58],
      [0.18, -0.45, -0.25],
      [0.28, -0.02, -0.1],
    ],
  },
  {
    id: 'papez_l',
    name: 'Circuito Límbico Izquierdo (Hipocampo-Amígdala-Cíngulo)',
    color: '#22d3ee',
    fromRegion: 'hippocampus',
    toRegion: 'cingulate_l',
    points: [
      [0.62, -0.56, 0.18],
      [0.54, -0.35, -0.38],
      [0.2, 0.16, -0.25],
      [0.14, 0.36, 0.25],
      [0.32, 0.32, 0.82],
    ],
  },
  {
    id: 'papez_r',
    name: 'Circuito Límbico Derecho (Hipocampo-Amígdala-Cíngulo)',
    color: '#06b6d4',
    fromRegion: 'hippocampus',
    toRegion: 'cingulate_r',
    points: [
      [-0.62, -0.56, 0.18],
      [-0.54, -0.35, -0.38],
      [-0.2, 0.16, -0.25],
      [-0.14, 0.36, 0.25],
      [-0.32, 0.32, 0.82],
    ],
  },
];

export const FUNCTIONAL_SCENARIOS: FunctionalScenario[] = [
  {
    id: 'rest',
    name: 'Red por Defecto (Reposo)',
    icon: '🧠',
    shortDesc: 'Cíngulo posterior, prefrontal y precúneo',
    description:
      'En reposo despierto e introspección, la Red por Defecto sincroniza la corteza cingulada posterior, la corteza prefrontal medial, el precúneo parietal y ambos hemisferios vía el cuerpo calloso.',
    activeRegions: ['frontal_l', 'frontal_r', 'parietal_l', 'parietal_r', 'cingulate_l', 'cingulate_r', 'corpus_callosum'],
    activePathways: ['callosal_front', 'callosal_post', 'papez_l', 'papez_r'],
    pulseColor: '#60a5fa',
    pulseSpeed: 0.35,
  },
  {
    id: 'language',
    name: 'Lenguaje y Habla',
    icon: '💬',
    shortDesc: 'Wernicke ↔ Fascículo Arqueado ↔ Broca e Ínsula',
    description:
      'Al conversar, el giro temporal superior izquierdo (Wernicke) comprende las palabras y envía señales por el fascículo arqueado hacia Broca (frontal izquierdo) y la ínsula anterior izquierda para articular el habla.',
    activeRegions: ['temporal_l', 'frontal_l', 'insula_l', 'corpus_callosum', 'thalamus'],
    activePathways: ['arcuate_l', 'callosal_front'],
    pulseColor: '#38bdf8',
    pulseSpeed: 0.72,
  },
  {
    id: 'vision',
    name: 'Visión y Reconocimiento',
    icon: '👁️',
    shortDesc: 'Tálamo → Occipital V1 → Vías Dorsal y Ventral',
    description:
      'Las señales visuales viajan del tálamo por las radiaciones ópticas a la corteza pericalcarina (V1) occipital y se dividen hacia el parietal (espacio) y el temporal fusiforme (identidad y rostros).',
    activeRegions: ['thalamus', 'occipital_l', 'occipital_r', 'parietal_l', 'temporal_r'],
    activePathways: ['optic_l', 'optic_r', 'visual_dorsal_l', 'visual_ventral_r', 'callosal_post'],
    pulseColor: '#fb923c',
    pulseSpeed: 0.8,
  },
  {
    id: 'motor',
    name: 'Movimiento y Ganglios Basales',
    icon: '⚡',
    shortDesc: 'Corteza Motora, Ganglios Basales, Cerebelo y Tronco',
    description:
      'Los ganglios basales (caudado, putamen y pálido) seleccionan el programa motor junto al tálamo y la corteza motora frontal, enviando comandos por el tracto corticoespinal mientras el cerebelo calibra la precisión.',
    activeRegions: ['frontal_l', 'frontal_r', 'basal_ganglia', 'cerebellum', 'brainstem', 'thalamus'],
    activePathways: ['corticospinal_l', 'corticospinal_r', 'striatocortical', 'cerebellothalamic'],
    pulseColor: '#a3e635',
    pulseSpeed: 0.78,
  },
  {
    id: 'memory',
    name: 'Memoria, Emoción y Saliencia',
    icon: '💫',
    shortDesc: 'Hipocampo, Amígdala, Cíngulo e Ínsula',
    description:
      'Los recuerdos emocionales activan el circuito límbico: hipocampo y amígdala evocan contexto y emoción, mientras la corteza cingulada, la ínsula y el hipotálamo integran la respuesta visceral y consciente.',
    activeRegions: ['hippocampus', 'amygdala', 'cingulate_l', 'cingulate_r', 'insula_l', 'insula_r', 'hypothalamus'],
    activePathways: ['papez_l', 'papez_r', 'callosal_front'],
    pulseColor: '#22d3ee',
    pulseSpeed: 0.65,
  },
];

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    targetIds: ['occipital_l', 'occipital_r'],
    prompt: 'Haz clic en el lóbulo que aloja la corteza visual primaria (pericalcarina V1).',
    isDeep: false,
    explanation: '¡Correcto! Los lóbulos occipitales decodifican la información visual primaria.',
  },
  {
    targetIds: ['cerebellum'],
    prompt: 'Ubica la estructura de la fosa posterior encargada de la coordinación motora fina y el equilibrio.',
    isDeep: false,
    explanation: '¡Exacto! El cerebelo coordina la precisión de los movimientos y el equilibrio.',
  },
  {
    targetIds: ['frontal_l'],
    prompt: 'Encuentra el lóbulo del hemisferio izquierdo que contiene el Área de Broca y el giro precentral motor.',
    isDeep: false,
    explanation: '¡Bien hecho! El lóbulo frontal izquierdo dirige las funciones ejecutivas y el habla expresiva.',
  },
  {
    targetIds: ['brainstem'],
    prompt: 'Señala la estructura vital que regula automáticamente la respiración y el ritmo cardíaco.',
    isDeep: false,
    explanation: '¡Correcto! El tronco encefálico controla las funciones autónomas vitales.',
  },
  {
    targetIds: ['temporal_l', 'temporal_r'],
    prompt: 'Haz clic en uno de los lóbulos encargados de la audición (Heschl), el área de Wernicke o el reconocimiento de rostros.',
    isDeep: false,
    explanation: '¡Exacto! Los lóbulos temporales procesan audición, lenguaje receptivo y rostros.',
  },
  {
    targetIds: ['parietal_l', 'parietal_r'],
    prompt: 'Identifica el lóbulo superior que alberga la corteza somatosensorial primaria (giro postcentral).',
    isDeep: false,
    explanation: '¡Muy bien! Los lóbulos parietales integran el tacto, la propiocepción y el espacio 3D.',
  },
  {
    targetIds: ['insula_l', 'insula_r'],
    prompt: 'Estructura oculta: encuentra el lóbulo de la interocepción y el gusto escondido bajo la cisura de Silvio (usa la pista si necesitas abrir la corteza).',
    isDeep: true,
    explanation: '¡Brillante! La ínsula se pliega en la profundidad de la cisura lateral.',
  },
  {
    targetIds: ['basal_ganglia'],
    prompt: 'Estructura profunda: señala los núcleos motores y de recompensa (caudado, putamen y globo pálido).',
    isDeep: true,
    explanation: '¡Excelente! Los ganglios basales seleccionan acciones, hábitos y fluidez motora.',
  },
  {
    targetIds: ['hippocampus'],
    prompt: 'Estructura profunda: localiza la estructura arqueada esencial para consolidar la memoria a largo plazo.',
    isDeep: true,
    explanation: '¡Correcto! El hipocampo consolida recuerdos episódicos y mapas espaciales.',
  },
  {
    targetIds: ['amygdala'],
    prompt: 'Estructura profunda: ubica los núcleos en forma de almendra encargados de detectar amenazas y procesar el miedo.',
    isDeep: true,
    explanation: '¡Exacto! La amígdala evalúa la relevancia emocional y dispara respuestas de alerta.',
  },
  {
    targetIds: ['ventricles'],
    prompt: 'Estructura profunda: haz clic en las cavidades internas llenas de líquido cefalorraquídeo (LCR).',
    isDeep: true,
    explanation: '¡Genial! El sistema ventricular produce y circula el líquido cefalorraquídeo.',
  },
  {
    targetIds: ['corpus_callosum'],
    prompt: 'Estructura profunda: encuentra el puente comisural de sustancia blanca que conecta ambos hemisferios.',
    isDeep: true,
    explanation: '¡Correcto! El cuerpo calloso sincroniza ambos hemisferios cerebrales.',
  },
  {
    targetIds: ['thalamus'],
    prompt: 'Estructura profunda: señala la estación central de relevo sensorial en el centro del diencéfalo.',
    isDeep: true,
    explanation: '¡Excelente! El tálamo filtra y distribuye casi toda la información sensorial a la corteza.',
  },
];
