"""
Reproducible headless Blender 5.x script to extract symmetrical anatomical
head bust (Regions of head + upper neck), complete skull (Cranium + Mandible + Teeth),
and outer cranial periosteum from Z-Anatomy/Startup.blend aligned into the
NeuroAtlas 3D MNI152/FreeSurfer Brainder scene coordinate space.

Usage:
  blender -b Z-Anatomy/Startup.blend --python scripts/extract-zanatomy.py
"""
import bpy
import bmesh
import json
import mathutils
import os
import struct

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(ROOT_DIR, "Z-Anatomy", "_extracted")
os.makedirs(OUT_DIR, exist_ok=True)

# Verified uniform containment transform matching Brainder FreeSurfer brain + dura_mater:
#   sceneX = zanX * S + TX
#   sceneY = (zanZ - Z0) * S
#   sceneZ = (-zanY - Y0) * S
S = 27.2
TX = -0.02
Y0 = -0.00550377323697595
Z0 = 1.6250965062309715

NEURO_NAMES = [
    "Frontal bone", "Parietal bone.l", "Parietal bone.r",
    "Temporal bone.l", "Temporal bone.r", "Occipital bone",
    "Sphenoid bone", "Ethmoid bone",
]
FACE_BONE_NAMES = [
    "Maxilla.l", "Maxilla.r", "Zygomatic bone.l", "Zygomatic bone.r",
    "Nasal bone.l", "Nasal bone.r", "Lacrimal bone.l", "Lacrimal bone.r",
    "Palatine bone.l", "Palatine bone.r", "Vomer",
    "Inferior nasal concha bone.l", "Inferior nasal concha bone.r",
    "Mandible",
]
TEETH_NAMES = [
    o.name for o in bpy.data.objects
    if o.type == "MESH" and len(o.data.polygons) > 0
    and any(t in o.name.lower() for t in ["incisor", "canine", "premolar", "molar"])
]


def zan_to_scene(co):
    return (co.x * S + TX, (co.z - Z0) * S, (-co.y - Y0) * S)


def classify_skin_parcel(name):
    nl = name.lower()
    if any(k in nl for k in ["orbital", "eyebrow"]) and "infra-orbital" not in nl:
        return 1  # head_eyelids
    if "nasal" in nl:
        return 2  # head_nose
    if any(k in nl for k in ["oral", "lip", "philtrum", "mouth", "labial"]):
        return 3  # head_mouth
    if any(k in nl for k in ["auric", "helix", "tragus", "concha", "scapha", "lobule", "triangular fossa", "intertragic", "antihel"]):
        return 4  # head_ears
    if any(k in nl for k in ["mental", "submandib", "submental", "parotideomasseteric"]):
        return 5  # head_jaw
    return 0      # head_cranium


def export_mesh_bin(obj, filename):
    mesh = obj.data
    nV = len(mesh.vertices)
    v_parcel = [0] * nV
    indices = []
    for poly in mesh.polygons:
        pid = poly.material_index
        vs = list(poly.vertices)
        if len(vs) == 3:
            indices.extend(vs)
            for vi in vs:
                if pid > v_parcel[vi]:
                    v_parcel[vi] = pid
        elif len(vs) == 4:
            indices.extend([vs[0], vs[1], vs[2], vs[0], vs[2], vs[3]])
            for vi in vs:
                if pid > v_parcel[vi]:
                    v_parcel[vi] = pid
    positions = []
    bmin = [1e9, 1e9, 1e9]
    bmax = [-1e9, -1e9, -1e9]
    for v in mesh.vertices:
        sx, sy, sz = zan_to_scene(v.co)
        positions.extend([sx, sy, sz])
        bmin[0] = min(bmin[0], sx); bmin[1] = min(bmin[1], sy); bmin[2] = min(bmin[2], sz)
        bmax[0] = max(bmax[0], sx); bmax[1] = max(bmax[1], sy); bmax[2] = max(bmax[2], sz)
    nI = len(indices)
    out_path = os.path.join(OUT_DIR, filename)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<II", nV, nI))
        f.write(struct.pack(f"<{nV * 3}f", *positions))
        f.write(struct.pack(f"<{nI}I", *indices))
        f.write(bytes(v_parcel))
    return {"file": filename, "verts": nV, "tris": nI // 3, "min": [round(x, 4) for x in bmin], "max": [round(x, 4) for x in bmax]}


def main():
    work_scene = bpy.data.scenes.new("ExtractZAnatomy")
    bpy.context.window.scene = work_scene

    # 1. Symmetrical Head Bust (Regions of head + upper neck)
    skin_objs, seen = [], set()
    for col_name in ["Regions of head", "Regions of neck"]:
        col = bpy.data.collections.get(col_name)
        if not col:
            continue
        for o in col.all_objects:
            if o.type != "MESH" or o.name in seen or len(o.data.polygons) == 0:
                continue
            nl = o.name.lower()
            if any(bad in nl for bad in ["hair", "eyelash", ".j", ".g"]):
                continue
            seen.add(o.name)
            skin_objs.append(o)

    parcel_mats = [bpy.data.materials.new(f"Parcel_{i}") for i in range(6)]
    skin_dups = []
    for o in skin_objs:
        d = bpy.data.objects.new(o.name + "_sk", o.data.copy())
        d.matrix_world = o.matrix_world.copy()
        d.data.materials.clear()
        for pm in parcel_mats:
            d.data.materials.append(pm)
        pid = classify_skin_parcel(o.name)
        for p in d.data.polygons:
            p.material_index = pid
            p.use_smooth = True
        work_scene.collection.objects.link(d)
        skin_dups.append(d)

    bpy.ops.object.select_all(action="DESELECT")
    for d in skin_dups:
        d.select_set(True)
    bpy.context.view_layer.objects.active = skin_dups[0]
    bpy.ops.object.join()
    head_obj = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    bm = bmesh.new()
    bm.from_mesh(head_obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(head_obj.data)
    bm.free()

    sub = head_obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 2
    sub.render_levels = 2
    bpy.ops.object.modifier_apply(modifier="Subsurf")

    bm = bmesh.new()
    bm.from_mesh(head_obj.data)
    bmesh.ops.bisect_plane(
        bm,
        geom=list(bm.verts) + list(bm.edges) + list(bm.faces),
        dist=1e-5,
        plane_co=mathutils.Vector((0.0, 0.0, 1.454)),
        plane_no=mathutils.Vector((0.0, -0.22, 1.0)).normalized(),
        clear_inner=True,
        clear_outer=False,
    )
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(head_obj.data)
    bm.free()

    if len(head_obj.data.vertices) > 52000:
        dec = head_obj.modifiers.new("Dec", "DECIMATE")
        dec.ratio = 48000.0 / len(head_obj.data.polygons)
        dec.use_symmetry = True
        dec.symmetry_axis = "X"
        bpy.ops.object.modifier_apply(modifier="Dec")

    # 2. Complete Skull (Neurocranium + Viscerocranium + Mandible + Teeth)
    skull_dups = []
    skull_mats = [bpy.data.materials.new(f"SkullMat_{i}") for i in range(4)]
    for nm in NEURO_NAMES + FACE_BONE_NAMES + TEETH_NAMES:
        o = bpy.data.objects.get(nm)
        if not o or o.type != "MESH" or len(o.data.polygons) == 0:
            continue
        d = bpy.data.objects.new(o.name + "_skl", o.data.copy())
        d.matrix_world = o.matrix_world.copy()
        d.data.materials.clear()
        for sm in skull_mats:
            d.data.materials.append(sm)
        pid = 0 if nm in NEURO_NAMES else (2 if nm == "Mandible" else (3 if nm in TEETH_NAMES else 1))
        for p in d.data.polygons:
            p.material_index = pid
            p.use_smooth = True
        work_scene.collection.objects.link(d)
        skull_dups.append(d)

    bpy.ops.object.select_all(action="DESELECT")
    for d in skull_dups:
        d.select_set(True)
    bpy.context.view_layer.objects.active = skull_dups[0]
    bpy.ops.object.join()
    skull_obj = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    bm = bmesh.new()
    bm.from_mesh(skull_obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(skull_obj.data)
    bm.free()
    if len(skull_obj.data.polygons) > 46000:
        dec = skull_obj.modifiers.new("Dec", "DECIMATE")
        dec.ratio = 44000.0 / len(skull_obj.data.polygons)
        dec.use_symmetry = True
        dec.symmetry_axis = "X"
        bpy.ops.object.modifier_apply(modifier="Dec")

    # 3. Periosteum (Outer Neurocranium Wrap)
    neuro_dups = []
    for nm in ["Frontal bone", "Parietal bone.l", "Parietal bone.r", "Temporal bone.l", "Temporal bone.r", "Occipital bone"]:
        o = bpy.data.objects.get(nm)
        if o and o.type == "MESH":
            d = bpy.data.objects.new(o.name + "_per", o.data.copy())
            d.matrix_world = o.matrix_world.copy()
            work_scene.collection.objects.link(d)
            neuro_dups.append(d)
    bpy.ops.object.select_all(action="DESELECT")
    for d in neuro_dups:
        d.select_set(True)
    bpy.context.view_layer.objects.active = neuro_dups[0]
    bpy.ops.object.join()
    neuro_target = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=0.14, location=(0.0, 0.012, 1.630))
    perio_obj = bpy.context.active_object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    sw = perio_obj.modifiers.new("Shrinkwrap", "SHRINKWRAP")
    sw.target = neuro_target
    sw.wrap_method = "NEAREST_SURFACEPOINT"
    sw.wrap_mode = "OUTSIDE_SURFACE"
    sw.offset = 0.0014
    bpy.ops.object.modifier_apply(modifier="Shrinkwrap")
    sm = perio_obj.modifiers.new("Smooth", "SMOOTH")
    sm.factor = 0.45
    sm.iterations = 4
    bpy.ops.object.modifier_apply(modifier="Smooth")
    bm = bmesh.new()
    bm.from_mesh(perio_obj.data)
    bmesh.ops.bisect_plane(
        bm,
        geom=list(bm.verts) + list(bm.edges) + list(bm.faces),
        dist=1e-5,
        plane_co=mathutils.Vector((0.0, 0.0, 1.576)),
        plane_no=mathutils.Vector((0.0, 0.24, 1.0)).normalized(),
        clear_inner=True,
        clear_outer=False,
    )
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(perio_obj.data)
    bm.free()

    meta = {
        "transform": {"S": S, "TX": TX, "Y0": Y0, "Z0": Z0},
        "meshes": {
            "head_skin": export_mesh_bin(head_obj, "head_skin.raw"),
            "cranium": export_mesh_bin(skull_obj, "cranium.raw"),
            "periosteum": export_mesh_bin(perio_obj, "periosteum.raw"),
        },
    }
    with open(os.path.join(OUT_DIR, "zanatomy_meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    print("Exported Z-Anatomy meshes to", OUT_DIR)


if __name__ == "__main__":
    main()
