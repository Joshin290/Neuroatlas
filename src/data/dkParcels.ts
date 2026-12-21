export interface ParcelInfo {
  name: string;
  brodmann: string;
  function: string;
  color: string;
}

// Curated scientific Desikan-Killiany (34 cortical areas) + Subcortical sub-nuclei dictionary in Spanish
const CORTICAL_DK_BASE: Record<string, ParcelInfo> = {
  // Frontal (11)
  superiorfrontal: {
    name: 'Giro Frontal Superior',
    brodmann: 'BA 6, 8, 9',
    function: 'Funciones ejecutivas, autoconciencia, memoria de trabajo y planificación motora.',
    color: '#38bdf8',
  },
  rostralmiddlefrontal: {
    name: 'Giro Frontal Medio Rostral (DLPFC)',
    brodmann: 'BA 9, 10, 46',
    function: 'Corteza prefrontal dorsolateral: control ejecutivo, atención y toma de decisiones.',
    color: '#0ea5e9',
  },
  caudalmiddlefrontal: {
    name: 'Giro Frontal Medio Caudal',
    brodmann: 'BA 6, 8',
    function: 'Orientación ocular voluntaria (campos oculares frontales) y secuenciación motora.',
    color: '#0284c7',
  },
  parsopercularis: {
    name: 'Pars Opercularis (Área de Broca)',
    brodmann: 'BA 44',
    function: 'Producción del habla, sintaxis y programación motora articulatoria.',
    color: '#60a5fa',
  },
  parstriangularis: {
    name: 'Pars Triangularis (Área de Broca)',
    brodmann: 'BA 45',
    function: 'Procesamiento semántico y gramatical del lenguaje expresivo.',
    color: '#3b82f6',
  },
  parsorbitalis: {
    name: 'Pars Orbitalis',
    brodmann: 'BA 47',
    function: 'Comprensión semántica, evaluación emocional y control inhibitorio.',
    color: '#2563eb',
  },
  lateralorbitofrontal: {
    name: 'Corteza Orbitofrontal Lateral',
    brodmann: 'BA 11, 47',
    function: 'Evaluación de recompensas, flexibilidad conductual y aprendizaje por refuerzo.',
    color: '#818cf8',
  },
  medialorbitofrontal: {
    name: 'Corteza Orbitofrontal Medial',
    brodmann: 'BA 11, 12',
    function: 'Valoración emocional de decisiones, olfato y regulación afectiva.',
    color: '#6366f1',
  },
  precentral: {
    name: 'Giro Precentral (Corteza Motora Primaria M1)',
    brodmann: 'BA 4',
    function: 'Ejecución directa del movimiento voluntario (homúnculo motor contralateral).',
    color: '#22d3ee',
  },
  paracentral: {
    name: 'Lobulillo Paracentral',
    brodmann: 'BA 4, 1-3',
    function: 'Control motor y sensibilidad de las extremidades inferiores y control esfinteriano.',
    color: '#06b6d4',
  },
  frontalpole: {
    name: 'Polo Frontal (Corteza Frontopolar)',
    brodmann: 'BA 10',
    function: 'Metacognición, planificación a futuro, multitarea y razonamiento abstracto.',
    color: '#7dd3fc',
  },

  // Parietal (5)
  postcentral: {
    name: 'Giro Postcentral (Corteza Somatosensorial S1)',
    brodmann: 'BA 1, 2, 3',
    function: 'Recepción primaria del tacto, presión, propiocepción, temperatura y dolor.',
    color: '#c084fc',
  },
  superiorparietal: {
    name: 'Lobulillo Parietal Superior',
    brodmann: 'BA 5, 7',
    function: 'Integración visomotora, orientación espacial y manipulación mental de objetos.',
    color: '#a855f7',
  },
  inferiorparietal: {
    name: 'Lobulillo Parietal Inferior (Giro Angular)',
    brodmann: 'BA 39',
    function: 'Cálculo matemático, lectura, comprensión semántica e integración multisensorial.',
    color: '#9333ea',
  },
  supramarginal: {
    name: 'Giro Supramarginal',
    brodmann: 'BA 40',
    function: 'Procesamiento fonológico, empatía propioceptiva y coordinación gestual (praxia).',
    color: '#d8b4fe',
  },
  precuneus: {
    name: 'Precúneo',
    brodmann: 'BA 7, 31',
    function: 'Imaginación visoespacial, memoria episódica autobiográfica y consciencia del yo.',
    color: '#7e22ce',
  },

  // Temporal (9)
  superiortemporal: {
    name: 'Giro Temporal Superior (Área de Wernicke)',
    brodmann: 'BA 22, 42',
    function: 'Comprensión del lenguaje hablado, procesamiento auditivo complejo y voz social.',
    color: '#34d399',
  },
  middletemporal: {
    name: 'Giro Temporal Medio',
    brodmann: 'BA 21',
    function: 'Acceso al léxico, memoria semántica, percepción de movimiento y reconocimiento auditivo.',
    color: '#10b981',
  },
  inferiortemporal: {
    name: 'Giro Temporal Inferior',
    brodmann: 'BA 20',
    function: 'Vía visual ventral ("qué"): reconocimiento de objetos, formas complejas y patrones.',
    color: '#059669',
  },
  bankssts: {
    name: 'Bordes del Surco Temporal Superior',
    brodmann: 'BA 21, 22',
    function: 'Integración audiovisual del habla, percepción de gestos y movimiento biológico.',
    color: '#6ee7b7',
  },
  transversetemporal: {
    name: 'Giro Temporal Transverso (Heschl · A1)',
    brodmann: 'BA 41',
    function: 'Corteza auditiva primaria: análisis de frecuencia, tono e intensidad sonora.',
    color: '#a7f3d0',
  },
  fusiform: {
    name: 'Giro Fusiforme (Área Facial FFA)',
    brodmann: 'BA 37',
    function: 'Reconocimiento especializado de rostros, palabras escritas y categorías visuales.',
    color: '#2dd4bf',
  },
  temporalpole: {
    name: 'Polo Temporal',
    brodmann: 'BA 38',
    function: 'Integración socioemocional, memoria semántica autobiográfica y empatía.',
    color: '#14b8a6',
  },
  entorhinal: {
    name: 'Corteza Entorrinal',
    brodmann: 'BA 28, 34',
    function: 'Puerta principal entre la corteza y el hipocampo; células de red para navegación.',
    color: '#0d9488',
  },
  parahippocampal: {
    name: 'Giro Parahipocampal',
    brodmann: 'BA 27, 35, 36',
    function: 'Codificación de escenas ambientales, lugares y contexto espacial de recuerdos.',
    color: '#0f766e',
  },

  // Occipital (4)
  pericalcarine: {
    name: 'Corteza Pericalcarina (Visual Primaria V1)',
    brodmann: 'BA 17',
    function: 'Estación cortical inicial de la visión: orientación de bordes, color y contraste.',
    color: '#fb923c',
  },
  cuneus: {
    name: 'Cúneo',
    brodmann: 'BA 17, 18, 19',
    function: 'Procesamiento visual básico del campo visual inferior y atención visual.',
    color: '#f97316',
  },
  lingual: {
    name: 'Giro Lingual',
    brodmann: 'BA 18, 19',
    function: 'Procesamiento visual del campo superior, reconocimiento de letras y colores.',
    color: '#ea580c',
  },
  lateraloccipital: {
    name: 'Corteza Occipital Lateral',
    brodmann: 'BA 18, 19',
    function: 'Reconocimiento de siluetas, objetos tridimensionales y escena visual compleja.',
    color: '#fdba74',
  },

  // Cingulate (4)
  rostralanteriorcingulate: {
    name: 'Cíngulo Anterior Rostral',
    brodmann: 'BA 24, 32',
    function: 'Regulación emocional afectiva, valoración del dolor emocional y empatía.',
    color: '#fb7185',
  },
  caudalanteriorcingulate: {
    name: 'Cíngulo Anterior Caudal',
    brodmann: 'BA 24, 32',
    function: 'Detección de conflictos cognitivos, monitoreo de errores y control atencional.',
    color: '#f43f5e',
  },
  posteriorcingulate: {
    name: 'Corteza Cingulada Posterior',
    brodmann: 'BA 23, 31',
    function: 'Nodo central de la Red por Defecto, memoria autobiográfica e introspección.',
    color: '#e11d48',
  },
  isthmuscingulate: {
    name: 'Istmo del Giro Cingulado',
    brodmann: 'BA 26, 29, 30',
    function: 'Puente anatómico entre el cíngulo posterior y la región parahipocampal.',
    color: '#fda4af',
  },

  // Insula (1)
  insula: {
    name: 'Corteza Insular (Ínsula)',
    brodmann: 'BA 13, 14, 16',
    function: 'Interocepción (latido, dolor visceral), gusto, asco, empatía y consciencia corporal.',
    color: '#2dd4bf',
  },
};

const SUBCORTICAL_PARCELS: Record<string, ParcelInfo> = {
  cc_anterior: {
    name: 'Cuerpo Calloso — Rodilla (Anterior)',
    brodmann: 'Comisura interhemisférica',
    function: 'Conecta ambas cortezas prefrontales (forceps minor).',
    color: '#f1f5f9',
  },
  cc_mid_anterior: {
    name: 'Cuerpo Calloso — Tronco Medio Anterior',
    brodmann: 'Comisura interhemisférica',
    function: 'Conecta áreas premotoras y motoras suplementarias.',
    color: '#e2e8f0',
  },
  cc_central: {
    name: 'Cuerpo Calloso — Cuerpo Central',
    brodmann: 'Comisura interhemisférica',
    function: 'Integra la corteza motora primaria y somatosensorial bilateral.',
    color: '#cbd5e1',
  },
  cc_mid_posterior: {
    name: 'Cuerpo Calloso — Istmo Medio Posterior',
    brodmann: 'Comisura interhemisférica',
    function: 'Enlaza cortezas parietales y temporales superiores.',
    color: '#e2e8f0',
  },
  cc_posterior: {
    name: 'Cuerpo Calloso — Esplenio (Posterior)',
    brodmann: 'Comisura interhemisférica',
    function: 'Unifica la información visual entre ambos lóbulos occipitales (forceps major).',
    color: '#f8fafc',
  },
  thalamus_l: {
    name: 'Tálamo Izquierdo',
    brodmann: 'Diencéfalo',
    function: 'Estación de relevo sensorial y motora del hemisferio izquierdo.',
    color: '#f43f5e',
  },
  thalamus_r: {
    name: 'Tálamo Derecho',
    brodmann: 'Diencéfalo',
    function: 'Estación de relevo sensorial y motora del hemisferio derecho.',
    color: '#e11d48',
  },
  hippocampus_l: {
    name: 'Hipocampo Izquierdo',
    brodmann: 'Formación hipocampal',
    function: 'Consolidación de memoria verbal, episódica y narrativa.',
    color: '#22d3ee',
  },
  hippocampus_r: {
    name: 'Hipocampo Derecho',
    brodmann: 'Formación hipocampal',
    function: 'Navegación espacial 3D y memoria visoespacial.',
    color: '#06b6d4',
  },
  amygdala_l: {
    name: 'Amígdala Izquierda',
    brodmann: 'Complejo amigdalino',
    function: 'Evaluación emocional detallada, miedo aprendido y valencia afectiva.',
    color: '#f59e0b',
  },
  amygdala_r: {
    name: 'Amígdala Derecha',
    brodmann: 'Complejo amigdalino',
    function: 'Detección rápida de amenazas, alerta emocional y memoria afectiva.',
    color: '#d97706',
  },
  caudate_l: {
    name: 'Núcleo Caudado Izquierdo',
    brodmann: 'Estriado dorsal (Ganglios Basales)',
    function: 'Aprendizaje procedimental, planificación motora y control cognitivo.',
    color: '#a3e635',
  },
  caudate_r: {
    name: 'Núcleo Caudado Derecho',
    brodmann: 'Estriado dorsal (Ganglios Basales)',
    function: 'Secuenciación motora, flexibilidad cognitiva y hábitos.',
    color: '#84cc16',
  },
  putamen_l: {
    name: 'Putamen Izquierdo',
    brodmann: 'Núcleo lenticular (Ganglios Basales)',
    function: 'Regulación fina de movimientos voluntarios y aprendizaje motor.',
    color: '#65a30d',
  },
  putamen_r: {
    name: 'Putamen Derecho',
    brodmann: 'Núcleo lenticular (Ganglios Basales)',
    function: 'Ejecución automática de movimientos aprendidos.',
    color: '#4d7c0f',
  },
  pallidum_l: {
    name: 'Globo Pálido Izquierdo',
    brodmann: 'Núcleo lenticular (Ganglios Basales)',
    function: 'Salida inhibitoria que modula el tono motor a través del tálamo.',
    color: '#bef264',
  },
  pallidum_r: {
    name: 'Globo Pálido Derecho',
    brodmann: 'Núcleo lenticular (Ganglios Basales)',
    function: 'Modulación precisa de circuitos tálamo-corticales motores.',
    color: '#a3e635',
  },
  accumbens_l: {
    name: 'Núcleo Accumbens Izquierdo',
    brodmann: 'Estriado ventral',
    function: 'Circuito dopaminérgico de motivación, placer y refuerzo.',
    color: '#fde047',
  },
  accumbens_r: {
    name: 'Núcleo Accumbens Derecho',
    brodmann: 'Estriado ventral',
    function: 'Procesamiento de recompensa, motivación y expectativa positiva.',
    color: '#facc15',
  },
  ventral_dc_l: {
    name: 'Diencéfalo Ventral Izquierdo (Hipotálamo / Subtálamo)',
    brodmann: 'Diencéfalo ventral',
    function: 'Homeostasis, sustancia negra, núcleo subtalámico y regulación autónoma.',
    color: '#c084fc',
  },
  ventral_dc_r: {
    name: 'Diencéfalo Ventral Derecho (Hipotálamo / Subtálamo)',
    brodmann: 'Diencéfalo ventral',
    function: 'Control neuroendocrino, ritmo circadiano y vía motora extrapiramidal.',
    color: '#a855f7',
  },
  lat_ventricle_l: {
    name: 'Ventrículo Lateral Izquierdo',
    brodmann: 'Sistema Ventricular (LCR)',
    function: 'Cavidad llena de líquido cefalorraquídeo que amortigua y nutre el encéfalo.',
    color: '#67e8f9',
  },
  lat_ventricle_r: {
    name: 'Ventrículo Lateral Derecho',
    brodmann: 'Sistema Ventricular (LCR)',
    function: 'Almacena y circula líquido cefalorraquídeo en el hemisferio derecho.',
    color: '#38bdf8',
  },
  inf_lat_vent_l: {
    name: 'Asta Temporal Ventricular Izquierda',
    brodmann: 'Sistema Ventricular (LCR)',
    function: 'Prolongación inferior del ventrículo lateral adyacente al hipocampo.',
    color: '#a5f3fc',
  },
  inf_lat_vent_r: {
    name: 'Asta Temporal Ventricular Derecha',
    brodmann: 'Sistema Ventricular (LCR)',
    function: 'Prolongación inferior del ventrículo lateral derecho.',
    color: '#7dd3fc',
  },
  third_ventricle: {
    name: 'Tercer Ventrículo',
    brodmann: 'Sistema Ventricular (LCR)',
    function: 'Cavidad medial entre ambos tálamos que conecta con el acueducto de Silvio.',
    color: '#22d3ee',
  },
  fourth_ventricle: {
    name: 'Cuarto Ventrículo',
    brodmann: 'Sistema Ventricular (LCR)',
    function: 'Cavidad entre protuberancia/bulbo y cerebelo hacia el espacio subaracnoideo.',
    color: '#06b6d4',
  },
  cerebellum_l: {
    name: 'Hemisferio Cerebeloso Izquierdo',
    brodmann: 'Corteza cerebelosa',
    function: 'Coordinación motora fina ipsilateral izquierda, equilibrio y postura.',
    color: '#f472b6',
  },
  cerebellum_r: {
    name: 'Hemisferio Cerebeloso Derecho',
    brodmann: 'Corteza cerebelosa',
    function: 'Coordinación motora fina ipsilateral derecha, ritmo y aprendizaje motor.',
    color: '#ec4899',
  },
  brainstem: {
    name: 'Tronco Encefálico (Mesencéfalo, Puente y Bulbo)',
    brodmann: 'Truncus encephali',
    function: 'Respiración, frecuencia cardíaca, vigilia y origen de pares craneales.',
    color: '#fbbf24',
  },
  head_cranium: {
    name: 'Frente, Mejillas y Cuero Cabelludo',
    brodmann: 'Región craneofacial',
    function: 'Cobertura cutánea del neurocráneo, arcos superciliares y pómulos.',
    color: '#dfb9a2',
  },
  head_eyelids: {
    name: 'Párpados Superiores e Inferiores (Fisura Palpebral)',
    brodmann: 'Palpebrae superior et inferior',
    function: 'Protección mecánica del globo ocular, parpadeo reflejo y distribución lagrimal.',
    color: '#d4a38d',
  },
  head_nose: {
    name: 'Nariz (Puente, Dorso, Alas y Fosas Nasales)',
    brodmann: 'Nasus externus',
    function: 'Entrada aérea respiratoria y conducción olfatoria hacia la lámina cribosa (PC I).',
    color: '#ddb099',
  },
  head_mouth: {
    name: 'Boca, Labios y Filtro Nasal',
    brodmann: 'Os et Labia oris',
    function: 'Articulación fonatoria del habla (área de Broca / PC VII-XII), deglución y expresión facial.',
    color: '#c87d76',
  },
  head_ears: {
    name: 'Pabellones Auriculares (Hélix, Concha y Lóbulo)',
    brodmann: 'Auricula (Oído externo)',
    function: 'Captación direccional de ondas sonoras hacia el conducto auditivo y la corteza auditiva (Heschl).',
    color: '#d6a992',
  },
  head_jaw: {
    name: 'Mandíbula y Mentón',
    brodmann: 'Mandibula et Mentum',
    function: 'Tercio facial inferior: soporte masticatorio, articulación del habla y contorno facial.',
    color: '#d9b09a',
  },
  optic_eyeball: {
    name: 'Globo Ocular (Retina Nasal y Temporal)',
    brodmann: 'Bulbus oculi · Retina',
    function: 'Captación óptica; la retina nasal proyecta al hemisferio contralateral (cruza en el quiasma) y la temporal al ipsilateral.',
    color: '#e2e8f0',
  },
  optic_nerve: {
    name: 'Nervio Óptico (Par Craneal II)',
    brodmann: 'Nervus opticus (PC II)',
    function: 'Transporta los axones ganglionares nasales y temporales de cada ojo hasta el quiasma óptico.',
    color: '#38bdf8',
  },
  optic_chiasm: {
    name: 'Quiasma Óptico (Decusación en X)',
    brodmann: 'Chiasma opticum',
    function: 'Cruce en X de las fibras de la retina nasal (azul = campo visual derecho; coral = campo izquierdo) para unir ambos hemicampos visuales.',
    color: '#f97316',
  },
  optic_tract: {
    name: 'Cintilla Óptica (Tracto Óptico)',
    brodmann: 'Tractus opticus',
    function: 'Lleva toda la información del hemicampo visual contralateral desde el quiasma hasta el núcleo geniculado lateral.',
    color: '#2563eb',
  },
  optic_lgn: {
    name: 'Núcleo Geniculado Lateral (NGL · Tálamo)',
    brodmann: 'Corpus geniculatum laterale',
    function: 'Estación de relevo talámica visual de 6 capas que organiza la señal retiniana hacia las radiaciones ópticas.',
    color: '#1d4ed8',
  },
  optic_colliculus: {
    name: 'Colículo Superior, Núcleo Pretectal y Supraquiasmático',
    brodmann: 'Reflejos visuales y reloj circadiano',
    function: 'Coordina movimientos oculares sacádicos (colículo superior), reflejo pupilar a la luz (pretectal) y ritmo circadiano (supraquiasmático).',
    color: '#22d3ee',
  },
  optic_radiation: {
    name: 'Radiación Óptica (Asa de Meyer → Corteza Visual V1)',
    brodmann: 'Radiatio optica (Tracto geniculocalcarino)',
    function: 'Abanico de fibras que rodea el asta temporal (Asa de Meyer) y llega a la corteza visual primaria (V1 / pericalcarina).',
    color: '#6366f1',
  },
};

export function getParcelInfo(parcelKey: string | null | undefined): ParcelInfo | null {
  if (!parcelKey) return null;

  if (SUBCORTICAL_PARCELS[parcelKey]) {
    return SUBCORTICAL_PARCELS[parcelKey];
  }

  // Cortical DK format: "lh_precentral" or "rh_parsopercularis"
  const match = /^(lh|rh)_(.+)$/.exec(parcelKey);
  if (match) {
    const hemi = match[1] === 'lh' ? 'Izq.' : 'Der.';
    const base = CORTICAL_DK_BASE[match[2]];
    if (base) {
      return {
        ...base,
        name: `${base.name} (${hemi})`,
      };
    }
  }

  return null;
}

export function getParcelColor(parcelKey: string): string {
  const info = getParcelInfo(parcelKey);
  return info ? info.color : '#94a3b8';
}
