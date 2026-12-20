#!/usr/bin/env python3
"""
banker3d_v2.py — the MIDNIGHT VAULT 3D beat, V2 (review fixes applied).

V2 is a drop-in replacement for scripts/banker3d_blender.py with the five
visual defects of V1 fixed (each verified by rendering, see the review):

  V1-1  the hat read as a beanie/headphones (fat torus brim, crown floating
        too high)            -> thin-brim bowler: crown sphere + a 0.02 torus
                                brim hugging the crown base.
  V1-2  the glasses read as a gold spiral over the whole face (lens tori
        r 0.082 + bridge 0.115, no eyes visible)
                             -> compact browline glasses (r 0.052 tubes) +
                                visible dark eyes with a glint dot.
  V1-3  the grip never lands: the walk-in stopped 1.3 m from the bar with
        0.6 m of arm — the hand pointed AT the data from across the room
                             -> the reach is SOLVED: the staging constants
                                place the banker's shoulder 0.55 m from the
                                hero-bar top (arm reach 0.60 m), so the IK
                                hand physically grips the bar's top edge.
  V1-4  the gold numeral intersected the panel's top edge and blew out
        (emission 1.8)
                             -> numeral sits ON the panel face, below the
                                top edge, emission 0.55; the panel carries a
                                title so the card reads as a data object.
  V1-5  the panel read as opaque plastic, not glass
                             -> transmission glass (alpha via transmission
                                0.55, roughness 0.12) + a gold edge frame.

Everything else from V1 is kept: Cycles CPU (no GPU needed), deterministic,
primitives only, one-light grammar, no external assets, no tokens.

Run (Blender binary, works on Kaggle CPU):
  blender -b -P banker3d_v2.py -- --frames 195 --fps 30 --res 1920x1080 \
          --samples 48 --out banker3d_v2.mp4
Fast still:
  blender -b -P banker3d_v2.py -- --start 94 --end 94 --res 800x450 \
          --samples 12 --out grip.png
"""

import bpy
import math
import sys
import argparse
from mathutils import Vector

# ── STYLE SYSTEM (one source of truth — the MIDNIGHT VAULT tokens) ──────────
STYLE = {
    "bg_top":    (0.047, 0.102, 0.243, 1.0),   # 0C1A3E deep midnight navy
    "bg_bottom": (0.102, 0.184, 0.373, 1.0),   # 1A2F5F
    "ivory":     (0.961, 0.949, 0.914, 1.0),   # F5F2E9 the marble banker
    "ink":       (0.078, 0.106, 0.180, 1.0),   # 141B2E face ink / shoes
    "gold":      (0.851, 0.663, 0.235, 1.0),   # D9A93C champagne gold
    "gold_hi":   (0.941, 0.773, 0.408, 1.0),   # F0C568 display gold
    "navy_hat":  (0.137, 0.173, 0.275, 1.0),   # 232C46 bowler
    "teal":      (0.184, 0.722, 0.651, 1.0),   # 2FB8A6 supported
    "floor":     (0.086, 0.125, 0.239, 1.0),   # 16203D stage floor
    "panel":     (0.145, 0.208, 0.345, 1.0),   # 253559 glass card
}

# ── staging constants (V1-3: the reach is solved, not hoped for) ────────────
# Geometry: shoulder world = (walk_x1 + 0.13, 0, 1.47); hero-bar top world =
# (PANEL.x, PANEL.y, base_z + HERO_BAR_H) with base_z = PANEL.z - h/2 + 0.12.
# Arm reach (upper 0.35 + lower 0.30 incl. the hand disc) = 0.60 m. The
# constants below put the shoulder at ~0.55 m from the bar top, so the IK
# hand LANDS on the bar instead of pointing at it from across the room.
PANEL = {"x": 0.92, "y": -0.40, "z": 1.18, "yaw": -34.0, "w": 1.9, "h": 1.25}
HERO_BAR_H = 0.95
BASE_Z = PANEL["z"] - PANEL["h"] / 2 + 0.12          # 0.675
BAR_TOP_Z = BASE_Z + HERO_BAR_H                       # 1.625
WALK = {"x0": -2.5, "x1": 1.15, "f0": 12, "f1": 78}   # x1 solved for reach

# ── retention pacing: one visible event every ~1.5 s (data, not scatter) ───
BEATS = [
    ("bar-slam",   8,  24),   # hero bar lands with squash
    ("walk-in",   12,  78),   # procedural stride + bob + strike squash
    ("settle",    78,  82),   # stop overshoot
    ("grip",      80,  94),   # IK hand closes on the bar's top edge
    ("numeral-pop", 96, 116), # gold figure pops with overshoot
    ("take",     120, 160),   # head finds the numeral, wry tilt
    ("pullback", 132, 195),   # camera breathes out
]


def args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--frames", type=int, default=195)
    p.add_argument("--fps", type=int, default=30)
    p.add_argument("--res", default="1920x1080")
    p.add_argument("--samples", type=int, default=48)
    p.add_argument("--out", default="banker3d_v2.mp4")
    p.add_argument("--start", type=int, default=1)
    p.add_argument("--end", type=int, default=0)
    return p.parse_args(argv)


A = args()


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scn = bpy.context.scene
    scn.render.engine = "CYCLES"
    scn.cycles.device = "CPU"
    scn.cycles.samples = A.samples
    scn.cycles.use_adaptive_sampling = True
    scn.cycles.adaptive_threshold = 0.05
    scn.cycles.use_denoising = True
    scn.render.resolution_x, scn.render.resolution_y = (
        int(v) for v in A.res.lower().split("x"))
    scn.render.fps = A.fps
    scn.render.fps_base = 1.0
    scn.frame_start = A.start
    scn.frame_end = A.end if A.end else A.frames
    scn.render.image_settings.file_format = "FFMPEG" if A.out.endswith(".mp4") else "PNG"
    scn.render.filepath = A.out if A.out.endswith(".mp4") else A.out.rsplit(".", 1)[0] + "_"
    if scn.render.image_settings.file_format == "FFMPEG":
        scn.render.ffmpeg.format = "MPEG4"
        scn.render.ffmpeg.codec = "H264"
        scn.render.ffmpeg.constant_rate_factor = "HIGH"
    scn.view_settings.view_transform = "Filmic"
    scn.view_settings.look = "Medium High Contrast"
    return scn


_mats = {}


def mat(name, color, rough=0.45, metal=0.0, emit=0.0, transmission=0.0, alpha=1.0, sss=0.0):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = color
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if sss > 0 and "Subsurface Weight" in b.inputs:
        # the 'marble banker' read: a faint subsurface so the ivory masses
        # are not flat white plastic (review round 2026-12, look-dev fix)
        b.inputs["Subsurface Weight"].default_value = sss
        b.inputs["Subsurface Radius"].default_value = (0.12, 0.10, 0.08)
    if emit > 0:
        b.inputs["Emission Color"].default_value = color
        b.inputs["Emission Strength"].default_value = emit
    if transmission > 0:
        # Blender 4.x: Alpha/Transmission live on the same Principled node
        b.inputs["Transmission Weight"].default_value = transmission
        b.inputs["Alpha"].default_value = alpha
        m.blend_method = "BLEND"
    _mats[name] = m
    return m


def link(o):
    bpy.context.collection.objects.link(o)
    return o


# ── the set: navy stage + glass data panel + three bars ─────────────────────
def panel_matrix():
    return math.radians(PANEL["yaw"])


def build_set():
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
    o = bpy.context.object
    o.name = "Floor"
    o.data.materials.append(mat("floor", STYLE["floor"], rough=0.5))
    bpy.ops.mesh.primitive_plane_add(size=44, location=(0, 12, 6))
    w = bpy.context.object
    w.name = "BackWall"
    w.rotation_euler = (math.radians(90), 0, 0)
    w.data.materials.append(mat("wall", STYLE["bg_bottom"], rough=0.85))
    for i, x in enumerate((-5.5, 0.5, 6.5)):
        bpy.ops.mesh.primitive_cube_add(location=(x, 11.8, 5))
        m = bpy.context.object
        m.name = f"Mullion{i}"
        m.scale = (0.09, 0.05, 6)
        m.data.materials.append(mat("mull", (0.30, 0.38, 0.52, 1.0), rough=0.6, emit=0.5))

    yaw = panel_matrix()
    PX, PY, PZ = PANEL["x"], PANEL["y"], PANEL["z"]
    bpy.ops.mesh.primitive_cube_add(location=(PX, PY, PZ))
    panel = bpy.context.object
    panel.name = "DataPanel"
    panel.scale = (PANEL["w"] / 2, 0.04, PANEL["h"] / 2)
    panel.rotation_euler = (0, 0, yaw)
    # V1-5: the card is GLASS now (transmission), so the bars read THROUGH it
    panel.data.materials.append(mat("panel", STYLE["panel"], rough=0.12,
                                    transmission=0.55, alpha=0.55))
    bpy.ops.object.shade_smooth()
    bev = panel.modifiers.new("bev", "BEVEL")
    bev.width = 0.035
    bev.segments = 3
    # gold edge frame — the "glass card" read at feed scale
    for i, (ex, ez, ew, eh) in enumerate((
            (0, PANEL["h"] / 2, PANEL["w"], 0.035),
            (0, -PANEL["h"] / 2, PANEL["w"], 0.035))):
        c, s = math.cos(yaw), math.sin(yaw)
        bpy.ops.mesh.primitive_cube_add(location=(PX + ex * c, PY + ex * s, PZ + ez))
        fr = bpy.context.object
        fr.name = f"PanelEdge{i}"
        fr.scale = (ew / 2 * c if False else 0.9, 0.02, eh / 2)
        fr.rotation_euler = (0, 0, yaw)
        fr.data.materials.append(mat("gold", STYLE["gold"], rough=0.35, metal=0.6))

    # panel-space → world transform (bars/numeral sit on the panel's front)
    def pw(lx, lz):
        c, s = math.cos(yaw), math.sin(yaw)
        return (PX + lx * c, PY + lx * s, lz)

    # panel title — the card says what it is (V1-4 companion)
    ty = bpy.data.curves.new("ptitle", "FONT")
    ty.body = "THE SPREAD"
    ty.size = 0.15
    ty.extrude = 0.004
    ty.align_x = "CENTER"
    to = bpy.data.objects.new("PanelTitle", ty)
    txx, tyy, _ = pw(0.0, 0)
    # face the camera: X-90 stands the text up, Z=yaw aligns it with the
    # panel (NO +180 — that mirrored the title, verified in the v2 render)
    to.location = (txx, tyy - 0.08, PANEL["z"] + PANEL["h"] / 2 - 0.17)
    to.rotation_euler = (math.radians(90), 0, yaw)
    to.data.materials.append(mat("gold_hi", STYLE["gold_hi"], rough=0.3, metal=0.5, emit=0.35))
    link(to)

    bars = []
    for i, (bx, col, h) in enumerate((
            (-0.55, STYLE["teal"], 0.42),
            (0.0, STYLE["gold"], 0.0),          # hero: rises 0 → HERO_BAR_H
            (0.55, STYLE["navy_hat"], 0.55))):
        wx, wy, _ = pw(bx, 0)
        mesh_h = HERO_BAR_H if i == 1 else h    # hero mesh is FULL depth
        bpy.ops.mesh.primitive_cylinder_add(radius=0.10, depth=mesh_h,
                                            location=(wx, wy, BASE_Z + mesh_h / 2),
                                            vertices=20)
        b = bpy.context.object
        b.name = f"Bar{i}"
        b.rotation_euler = (0, 0, yaw)
        b.data.materials.append(mat(f"bar{i}", col, rough=0.3))
        bpy.ops.object.shade_smooth()
        b["base_z"] = BASE_Z
        b["full_h"] = HERO_BAR_H if i == 1 else h
        bars.append(b)
    bars[1].scale = (1.0, 1.0, 0.02)  # hidden flat until the slam
    bars[1].location.z = BASE_Z + 0.01
    return bars, pw


# ── the character: armature + explicitly-skinned masses ─────────────────────
def build_banker():
    # look-dev fix (review round 2026-12): the ivory carries a faint
    # subsurface ('marble', not plastic); the brand gold splits into a
    # jewelry metal (glasses/band/frame, rough 0.28 metal 0.9) and a softer
    # cloth-metal tie (rough 0.4 metal 0.35) so the metal hierarchy reads.
    ivory = mat("ivory", STYLE["ivory"], rough=0.5, sss=0.06)
    ink = mat("ink", STYLE["ink"], rough=0.4)
    hat = mat("hat", STYLE["navy_hat"], rough=0.5)
    gold = mat("gold", STYLE["gold"], rough=0.28, metal=0.9)
    gold_hi = mat("gold_hi", STYLE["gold_hi"], rough=0.4, metal=0.35)

    arm = bpy.data.armatures.new("BankerRig")
    ob_arm = bpy.data.objects.new("Banker", arm)
    link(ob_arm)
    bpy.context.view_layer.objects.active = ob_arm
    bpy.ops.object.mode_set(mode="EDIT")
    e = arm.edit_bones

    def bone(name, head, tail, parent=None):
        b = e.new(name)
        b.head, b.tail = head, tail
        if parent:
            b.parent = e[parent]
            b.use_connect = True
        return b

    bone("root", (0, 0, 0.18), (0, 0, 0.95))
    bone("spine", (0, 0, 0.95), (0, 0, 1.52), "root")
    bone("neck", (0, 0, 1.52), (0, 0, 1.74), "spine")
    bone("head", (0, 0, 1.74), (0, 0, 2.06), "neck")
    bone("uarm.R", (0.13, 0, 1.47), (0.13, 0, 1.12), "spine")
    bone("larm.R", (0.13, 0, 1.12), (0.13, 0, 0.82), "uarm.R")
    bone("uarm.L", (-0.13, 0, 1.47), (-0.13, 0, 1.12), "spine")
    bone("larm.L", (-0.13, 0, 1.12), (-0.13, 0, 0.82), "uarm.L")
    bone("uleg.R", (0.10, 0, 0.95), (0.10, 0, 0.54), "root")
    bone("lleg.R", (0.10, 0, 0.54), (0.10, 0, 0.20), "uleg.R")
    bone("uleg.L", (-0.10, 0, 0.95), (-0.10, 0, 0.54), "root")
    bone("lleg.L", (-0.10, 0, 0.54), (-0.10, 0, 0.20), "uleg.L")
    bpy.ops.object.mode_set(mode="OBJECT")

    # IK chain on the near (right) arm — the hand lands ON the data
    ik_t = bpy.data.objects.new("IK_Hand", None)
    ik_t.location = (0.13, -0.15, 1.0)
    link(ik_t)
    pole = bpy.data.objects.new("IK_Pole", None)
    pole.location = (1.1, -0.6, 1.05)
    link(pole)
    pb = ob_arm.pose.bones["larm.R"]
    pb.rotation_mode = "XYZ"
    con = pb.constraints.new("IK")
    con.target = ik_t
    con.pole_target = pole
    con.pole_angle = math.radians(-90)
    con.chain_count = 2
    con.use_stretch = False
    for b in ("uarm.R", "spine", "neck", "head", "uarm.L", "larm.L",
              "uleg.R", "lleg.R", "uleg.L", "lleg.L", "root"):
        ob_arm.pose.bones[b].rotation_mode = "XYZ"

    parts = []

    def sph(name, r, loc, material, scale, bone_name):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=24, ring_count=16)
        o = bpy.context.object
        o.name = name
        o.scale = scale
        o.data.materials.append(material)
        bpy.ops.object.shade_smooth()
        return (o, bone_name)

    def limb(n, r, p0, p1, bone_name):
        mid = Vector(p0).lerp(Vector(p1), 0.5)
        d = Vector(p1) - Vector(p0)
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d.length, location=mid, vertices=18)
        o = bpy.context.object
        o.name = n
        o.data.materials.append(ivory)
        bpy.ops.object.shade_smooth()
        parts.append((o, bone_name))
        parts.append(sph(n + ".j0", r * 1.15, p0, ivory, (1, 1, 1), bone_name))
        parts.append(sph(n + ".j1", r * 1.05, p1, ivory, (1, 1, 1), bone_name))

    R, L = 0.13, -0.13
    parts.append(sph("pelvis", 0.125, (0, 0, 0.95), ivory, (1.15, 0.85, 0.9), "root"))
    parts.append(sph("chest", 0.15, (0, 0, 1.34), ivory, (1.25, 0.8, 1.1), "spine"))
    limb("uarm.R.m", 0.055, (R, 0, 1.47), (R, 0, 1.12), "uarm.R")
    limb("larm.R.m", 0.048, (R, 0, 1.12), (R, 0, 0.82), "larm.R")
    limb("uarm.L.m", 0.050, (L, 0, 1.47), (L, 0, 1.12), "uarm.L")
    limb("larm.L.m", 0.044, (L, 0, 1.12), (L, 0, 0.82), "larm.L")
    limb("uleg.R.m", 0.065, (0.10, 0, 0.95), (0.10, 0, 0.54), "uleg.R")
    limb("lleg.R.m", 0.055, (0.10, 0, 0.54), (0.10, 0, 0.20), "lleg.R")
    limb("uleg.L.m", 0.065, (-0.10, 0, 0.95), (-0.10, 0, 0.54), "uleg.L")
    limb("lleg.L.m", 0.055, (-0.10, 0, 0.54), (-0.10, 0, 0.20), "lleg.L")
    parts.append(sph("hand.R", 0.078, (R, 0, 0.78), ivory, (1, 1, 1), "larm.R"))
    parts.append(sph("hand.L", 0.078, (L, 0, 0.78), ivory, (1, 1, 1), "larm.L"))
    parts.append(sph("foot.R", 0.10, (0.10, -0.06, 0.11), ink, (1.0, 1.55, 0.75), "lleg.R"))
    parts.append(sph("foot.L", 0.10, (-0.10, -0.06, 0.11), ink, (1.0, 1.55, 0.75), "lleg.L"))
    # head family — V1-2: the face is a FACE (eyes + glints) and the glasses
    # are compact browline tubes, not a gold visor across the skull
    parts.append(sph("headmass", 0.185, (0, 0, 1.95), ivory, (0.88, 0.85, 1.05), "head"))
    for n, x in (("eye.R", 0.068), ("eye.L", -0.068)):
        parts.append(sph(n, 0.030, (x, -0.150, 1.985), ink, (1, 1, 1), "head"))
        parts.append(sph(n + ".glint", 0.009, (x + 0.012, -0.172, 2.00),
                         mat("glint", (1, 1, 1, 1), rough=0.2, emit=0.4),
                         (1, 1, 1), "head"))
    for n, x in (("lens.R", 0.068), ("lens.L", -0.068)):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.052, minor_radius=0.008,
                                         location=(x, -0.158, 1.99))
        g = bpy.context.object
        g.name = n
        g.rotation_euler = (math.radians(90), 0, 0)
        g.data.materials.append(gold)
        parts.append((g, "head"))
    bpy.ops.mesh.primitive_cube_add(location=(0, -0.158, 1.995))
    bridge = bpy.context.object
    bridge.name = "bridge"
    bridge.scale = (0.055, 0.008, 0.008)
    bridge.data.materials.append(gold)
    parts.append((bridge, "head"))
    # V1-1: a real BOWLER — thin-brim torus hugging the crown base
    bpy.ops.mesh.primitive_torus_add(major_radius=0.175, minor_radius=0.018,
                                     location=(0, 0, 2.055))
    brim = bpy.context.object
    brim.name = "brim"
    brim.scale = (1.0, 0.88, 1.0)
    brim.rotation_euler = (math.radians(90), 0, 0)
    brim.data.materials.append(hat)
    parts.append((brim, "head"))
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.155, location=(0, 0, 2.13), segments=24, ring_count=16)
    crown = bpy.context.object
    crown.name = "crown"
    crown.scale = (0.98, 0.90, 0.72)
    crown.data.materials.append(hat)
    bpy.ops.object.shade_smooth()
    parts.append((crown, "head"))
    bpy.ops.mesh.primitive_torus_add(major_radius=0.138, minor_radius=0.014,
                                     location=(0, 0, 2.095))
    band = bpy.context.object
    band.name = "hatband"
    band.scale = (0.98, 0.90, 1.0)
    band.rotation_euler = (math.radians(90), 0, 0)
    band.data.materials.append(gold)
    parts.append((band, "head"))
    # the tie — knot + blade, the one brand accent
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.035, location=(0, -0.145, 1.40), segments=16, ring_count=12)
    knot = bpy.context.object
    knot.name = "tie.knot"
    knot.scale = (1.0, 0.6, 0.8)
    knot.data.materials.append(gold_hi)
    parts.append((knot, "spine"))
    bpy.ops.mesh.primitive_cube_add(location=(0, -0.148, 1.28))
    tie = bpy.context.object
    tie.name = "tie"
    tie.scale = (0.05, 0.018, 0.13)
    tie.rotation_euler = (0.10, 0, 0)
    tie.data.materials.append(mat("tie", STYLE["gold_hi"], rough=0.35, metal=0.5))
    parts.append((tie, "spine"))

    # explicit skinning: one vertex group per mass, assigned 100% to its bone
    bpy.ops.object.mode_set(mode="OBJECT")
    for o, bone_name in parts:
        vg = o.vertex_groups.new(name=bone_name)
        vs = [v.index for v in o.data.vertices]
        vg.add(vs, 1.0, "REPLACE")
        o.parent = ob_arm
        o.parent_type = "OBJECT"
        o.matrix_parent_inverse = ob_arm.matrix_world.inverted()
    for o, bone_name in parts:
        o.parent_type = "ARMATURE"
    return ob_arm, ik_t


# ── the gold numeral (3D text, ON the panel face, no intersection) ──────────
def build_numeral(pw):
    yaw = panel_matrix()
    wx, wy, _ = pw(-0.30, 0)
    txt = bpy.data.curves.new("num", "FONT")
    txt.body = "9.46%"
    txt.size = 0.26
    txt.extrude = 0.02
    txt.align_x = "CENTER"
    o = bpy.data.objects.new("Numeral", txt)
    # 0.09 in FRONT of the panel's face (panel half-thickness 0.04) and
    # below the title band — V1 had it intersecting the top edge
    o.location = (wx, wy - 0.09, PANEL["z"] + 0.10)
    o.rotation_euler = (math.radians(90), 0, yaw)
    o.data.materials.append(mat("num_gold", STYLE["gold_hi"], rough=0.3, metal=0.6, emit=0.55))
    link(o)
    o.scale = (0.001, 0.001, 0.001)
    o.keyframe_insert("scale", frame=96)
    o.scale = (1.16, 1.16, 1.16)
    o.keyframe_insert("scale", frame=108)
    o.scale = (1.0, 1.0, 1.0)
    o.keyframe_insert("scale", frame=116)
    return o


# ── lights + camera (V1 grammar kept) ───────────────────────────────────────
def build_lights_camera():
    key = bpy.data.lights.new("key", "AREA")
    key.energy = 2200
    key.color = (1.0, 0.86, 0.62)
    key.size = 3.2
    ko = bpy.data.objects.new("key", key)
    ko.location = (5.5, -5.5, 6.5)
    ko.rotation_euler = (math.radians(40), math.radians(-30), math.radians(-40))
    link(ko)

    fill = bpy.data.lights.new("fill", "AREA")
    fill.energy = 110
    fill.color = (0.55, 0.65, 0.95)
    fill.size = 6.0
    fo = bpy.data.objects.new("fill", fill)
    fo.location = (-6.0, -4.0, 2.5)
    fo.rotation_euler = (math.radians(85), 0, math.radians(-55))
    link(fo)

    rim = bpy.data.lights.new("rim", "AREA")
    rim.energy = 500
    rim.color = (1.0, 0.9, 0.7)
    rim.size = 2.0
    ro = bpy.data.objects.new("rim", rim)
    ro.location = (0.5, 4.0, 3.6)
    ro.rotation_euler = (math.radians(125), 0, math.radians(165))
    link(ro)

    world = bpy.data.worlds.new("vault")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = STYLE["bg_top"]
    bg.inputs[1].default_value = 0.85

    cam = bpy.data.cameras.new("cam")
    cam.lens = 46
    co = bpy.data.objects.new("cam", cam)
    link(co)
    bpy.context.scene.camera = co
    chest = bpy.data.objects.new("look_at", None)
    chest.location = (-0.1, -0.7, 1.32)
    link(chest)
    track = co.constraints.new("TRACK_TO")
    track.target = chest
    co.location = (3.05, -6.4, 1.9)
    co.keyframe_insert("location", frame=1)
    co.location = (2.45, -5.35, 1.72)
    co.keyframe_insert("location", frame=132)
    co.location = (2.66, -5.85, 1.80)
    co.keyframe_insert("location", frame=A.frames)
    return co, chest


# ── the animation ────────────────────────────────────────────────────────────
def animate(banker, ik_t, bars):
    hero = bars[1]

    def kbone(bone, rot, f):
        banker.pose.bones[bone].rotation_euler = rot
        banker.pose.bones[bone].keyframe_insert("rotation_euler", frame=f)

    def kloc(o, loc, f):
        o.location = loc
        o.keyframe_insert("location", frame=f)

    # 1) BAR SLAM: hero bar lands with squash-and-stretch (frames 8-24)
    hero.scale = (1.3, 1.3, 0.02)
    hero.location.z = hero["base_z"] + 0.01
    hero.keyframe_insert("scale", frame=8)
    hero.keyframe_insert("location", frame=8)
    hero.scale = (0.9, 0.9, 1.14)
    hero.location.z = hero["base_z"] + hero["full_h"] / 2
    hero.keyframe_insert("scale", frame=17)
    hero.keyframe_insert("location", frame=17)
    hero.scale = (1.0, 1.0, 1.0)
    hero.keyframe_insert("scale", frame=23)
    hero.keyframe_insert("scale", frame=24)
    hero.keyframe_insert("location", frame=24)

    # 0) REST POSE at frame 1 (V2: the figure no longer opens mid-stride —
    # the walk takes over from its own frame 12)
    kbone("uarm.R", (0.10, 0, 0.18), 1)
    kbone("larm.R", (0.12, 0, 0), 1)
    kbone("uarm.L", (-0.10, 0, -0.18), 1)
    kbone("larm.L", (-0.12, 0, 0), 1)

    # 2) WALK-IN (12-78): procedural stride + bob + foot-strike squash
    sx, ex = WALK["x0"], WALK["x1"]
    w0, w1 = WALK["f0"], WALK["f1"]
    for f in range(w0, w1 + 1):
        p = (f - w0) / (w1 - w0)
        ph = p * 2 * math.tau
        banker.location.x = sx + (ex - sx) * p
        banker.location.z = 0.04 * abs(math.sin(ph))
        swing = 0.5 * math.sin(ph)
        # animation fix (review round 2026-12): pelvis sway + shoulder
        # counter-rotation via the spine bone — the walk stops reading as a
        # symmetric toy shuffle (the 2D rig's pelvisTilt/shoulderTilt terms)
        banker.pose.bones["spine"].rotation_euler = (0.0, 0.0, 0.06 * swing)
        banker.pose.bones["uleg.R"].rotation_euler = (-swing, 0, 0)
        banker.pose.bones["lleg.R"].rotation_euler = (max(0.0, swing * 0.85), 0, 0)
        banker.pose.bones["uleg.L"].rotation_euler = (swing, 0, 0)
        banker.pose.bones["lleg.L"].rotation_euler = (max(0.0, -swing * 0.85), 0, 0)
        banker.pose.bones["uarm.L"].rotation_euler = (-swing * 0.55, 0, 0.12)
        banker.pose.bones["uarm.R"].rotation_euler = (swing * 0.55, 0, -0.12)
        for b in ("spine", "uleg.R", "lleg.R", "uleg.L", "lleg.L", "uarm.L", "uarm.R"):
            banker.pose.bones[b].keyframe_insert("rotation_euler", frame=f)
        banker.keyframe_insert("location", frame=f)
        sq = 1.0 - 0.05 * max(0.0, math.cos(ph * 2)) ** 8
        banker.scale = (1.0 / sq ** 0.5, 1.0 / sq ** 0.5, sq)
        banker.keyframe_insert("scale", frame=f)
    for f, s in ((w1, 1.03), (w1 + 9, 1.0)):
        kbone("uarm.L", (0.22, 0, 0.10), f)
        kbone("uarm.R", (0.08, 0, -0.10), f)
        kbone("uleg.R", (-0.07, 0, 0), f)
        kbone("uleg.L", (0.07, 0, 0), f)
        banker.scale = (s, s, 1.0 / s)
        banker.keyframe_insert("scale", frame=f)
    # follow-through on the stop: the torso leans into the halt and settles
    # back over ~0.4s (overlap on the body mass, not a dead stop)
    kbone("spine", (0.07, 0, 0), w1 + 2)
    kbone("spine", (0.0, 0, 0), w1 + 14)

    # 3) THE HAND GRIPS THE DATA (80-94): IK target → hero bar top edge.
    # V1-3: the target now sits AT the bar (the staging solved the reach);
    # the 0.07 y-offset seats the hand just in front of the bar's face.
    tx, ty, _ = pw(0.0, 0)
    kloc(ik_t, (0.13, -0.15, 1.0), 80)
    kloc(ik_t, (tx - 0.02, ty + 0.07, BAR_TOP_Z + 0.04), 94)

    # 4) REACTION (120-160): head finds the numeral, then the wry take
    kbone("head", (0.0, -0.30, 0.28), 122)
    kbone("head", (0.0, -0.34, 0.34), 138)
    kbone("neck", (0.0, -0.10, 0.10), 132)
    kbone("head", (0.0, -0.30, 0.24), 162)
    kbone("spine", (0.0, 0.0, -0.03), 150)


# ── main ─────────────────────────────────────────────────────────────────────
scn = reset_scene()
bars, pw = build_set()
banker, ik_t = build_banker()
build_numeral(pw)
build_lights_camera()
animate(banker, ik_t, bars)
bpy.context.view_layer.update()

bpy.ops.render.render(animation=True)
print("BANKER3D_V2_RENDER_DONE", A.out, scn.frame_start, scn.frame_end)
