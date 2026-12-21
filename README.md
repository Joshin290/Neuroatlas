# NeuroAtlas 3D — Explorador Interactivo del Cerebro Humano

Aplicación web interactiva en **TypeScript + Vite + Three.js** para explorar la anatomía y conectividad del cerebro humano en 3D con resolución científica real.

## Características principales

- **Modelo 3D de ultra-alta definición (FreeSurfer / Desikan-Killiany + Z-Anatomy):** 21 estructuras cerebrales reales (**845 972 triángulos**), **68 áreas corticales** (`pial_DK`), **30 mallas subcorticales y ventriculares**, órganos y vías encefálicas (ojos y vía visual completa con decusación en X del **quiasma óptico**, NGL, colículos superiores y **radiaciones ópticas / Asa de Meyer**, hipófisis, glándula pineal, sistema olfatorio, fórnix/mamilares, Polígono de Willis y **plexo coroideo**) y **6 capas protectoras pelables** (piamadre, aracnoides, duramadre con hoz y tentorio, **cráneo anatómico completo Z-Anatomy**, periostio y **cabeza humana simétrica Z-Anatomy**).
- **5 modos de visualización:** *Lóbulos*, *Atlas 68 Áreas*, *Anatómico*, *Rayos X* y *Holograma*.
- **Inspección exacta al clic y hover:** muestra el giro cortical o subnúcleo exacto bajo el cursor (p. ej. *Giro Precentral · BA 4*, *Pars Opercularis / Broca · BA 44*, *Núcleo Caudado*) junto con funciones, áreas de Brodmann, conexiones y nota clínica.
- **Cortes reales de resonancia magnética T1 (MNI152):** planos *Sagital*, *Coronal* y *Axial* con textura T1 real sobre el corte 3D y vista previa 2D sincronizada en milímetros estereotácticos.
- **Herramientas interactivas:** Vista Explodida, opacidad cortical, etiquetas 3D, simulador de actividad neuronal por redes funcionales y **Modo Quiz** interactivo.
- **Lista como PWA:** instalable como aplicación independiente desde Chrome/Edge con caché *offline*.

---

## Desarrollo local

```bash
npm install
npm run dev
```

Compilación de producción:

```bash
npm run build
npm run preview
```

---

## Cómo publicar en GitHub Pages (paso a paso)

Este proyecto ya incluye rutas relativas (`base: './'`), `.gitignore` (excluyendo los volúmenes crudos pesados y conservando únicamente los ~9 MB optimizados en `public/`), `public/.nojekyll` y el workflow automático [.github/workflows/deploy.yml](.github/workflows/deploy.yml).

1. Crea un **repositorio público nuevo** en GitHub (por ejemplo `neuroatlas-3d`).
2. Ejecuta en la carpeta del proyecto (PowerShell o terminal):
   ```powershell
   git init -b main
   git add .
   git commit -m "Initial commit: NeuroAtlas 3D"
   git remote add origin https://github.com/<TU-USUARIO>/<TU-REPO>.git
   git push -u origin main
   ```
3. En tu repositorio de GitHub ve a **Settings → Pages → Build and deployment → Source** y selecciona **GitHub Actions**.
4. En ~1 minuto quedará publicado en:
   `https://<TU-USUARIO>.github.io/<TU-REPO>/`

Cada vez que hagas `git push` a `main`, GitHub Pages compilará y actualizará el sitio automáticamente.

---

## Referencias Científicas y Licencias

### 1. Superficies 3D Corticales y Subcorticales — Brainder (FreeSurfer)
- **Obra original:** *Brain for Blender* por **Anderson M. Winkler** — https://brainder.org/brain-for-blender
- **Licencia:** [Creative Commons Attribution-ShareAlike 3.0 Unported (CC BY-SA 3.0)](https://creativecommons.org/licenses/by-sa/3.0/)
- **Citas:**
  - Desikan RS, Ségonne F, Fischl B, Quinn BT, Dickerson BC, Blacker D, Buckner RL, Dale AM, Maguire RP, Hyman BT, Albert MS, Killiany RJ (2006). *An automated labeling system for subdividing the human cerebral cortex on MRI scans into gyral based regions of interest.* **NeuroImage**, 31(3), 968–980. https://doi.org/10.1016/j.neuroimage.2006.01.021
  - Fischl B, Salat DH, Busa E, Albert M, Dieterich M, Haselgrove C, van der Kouwe A, Killiany R, Kennedy D, Klaveness S, Montillo A, Makris N, Rosen B, Dale AM (2002). *Whole brain segmentation: automated labeling of neuroanatomical structures in the human brain.* **Neuron**, 33(3), 341–355. https://doi.org/10.1016/S0896-6273(02)00569-X

### 2. Volumen de Resonancia Magnética T1 — Atlas MNI152 (ICBM 152 / FSL)
- **Fuente:** Montreal Neurological Institute (MNI), McGill University / ICBM — https://nist.mni.mcgill.ca/icbm-152-nonlinear-atlases-2009/
- **Citas:**
  - Fonov V, Evans AC, Botteron K, Almli CR, McKinstry RC, Collins DL; Brain Development Cooperative Group (2011). *Unbiased average age-appropriate atlases for pediatric studies.* **NeuroImage**, 54(1), 313–327. https://doi.org/10.1016/j.neuroimage.2010.07.033
  - Mazziotta J, Toga A, Evans A, et al. (2001). *A probabilistic atlas and reference system for the human brain: International Consortium for Brain Mapping (ICBM).* **Philos Trans R Soc Lond B Biol Sci**, 356(1412), 1293–1322. https://doi.org/10.1098/rstb.2001.0915
  - Grabner G, Janke AL, Budge MM, Smith D, Pruessner J, Collins DL (2006). *Symmetric atlasing and model based segmentation: an application to the hippocampus in older adults.* **MICCAI**, 9(Pt 2), 58–66. https://doi.org/10.1007/11866763_8

### 3. Atlas Anatómico 3D Abierto — Z-Anatomy (Cabeza, Cráneo y Órbitas)
- **Obra original:** *Z-Anatomy* por **Gauthier Kervyn** y colaboradores (derivado de *BodyParts3D / DBCLS*) — https://www.z-anatomy.com/
- **Licencia:** [Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/)
- **Citas:**
  - Mitsuhashi N, Fujieda K, Tamura T, Kawamoto S, Takagi T, Okubo K (2009). *BodyParts3D: 3D structure database for anatomical concepts.* **Nucleic Acids Research**, 37(Database issue), D782–D785. https://doi.org/10.1093/nar/gkn613
