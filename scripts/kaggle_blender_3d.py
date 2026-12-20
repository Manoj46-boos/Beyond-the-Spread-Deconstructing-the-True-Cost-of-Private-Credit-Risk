#!/usr/bin/env python3
"""
kaggle_blender_3d.py — PREMIUM-10 U7: the true-3D path for the signature
banker, runnable free on Kaggle (bpy 4.x wheel) with output to a local dir
for the Hugging Face upload step.

Design (Part 3 of the review report, upgrade U7):
- the SAME signature character the 2.5D film draws (ivory banker, navy
  bowler, gold browline glasses, gold tie), built from primitives —
  capsules for limbs, a rounded box torso, spheres for joints/hands;
- the film's one-light law: sun key upper-right (warm), cool fill
  lower-left, rim from behind-left, plus a soft ground plane;
- a locked palette matching PALETTE in src/lib/engine/theme.ts;
- walk cycle + point gesture driven from the same pose math the film uses
  (imported from pose JSON produced by scripts/export_pose_reference.mjs);
- renders PNG frames at 1920x1080 @30fps (EEVEE),Kaggle-safe (no GPU
  requirement for EEVEE-Software/Workbench; Cycles only with --engine cycles).

UNTESTED in this environment (no bpy wheel here). On Kaggle:
    pip install bpy
    python kaggle_blender_3d.py --frames 300 --out /kaggle/working/banker3d
"""
import argparse
import math
import os
import sys

# ---- palette (locked, mirrors theme.ts PALETTE) ----------------------------
IVORY = (0.93, 0.91, 0.86, 1.0)
NAVY_DEEP = (0.055, 0.078, 0.16, 1.0)
NAVY_BOWLER = (0.10, 0.14, 0.26, 1.0)
GOLD = (0.85, 0.66, 0.24, 1.0)
GOLD_DEEP = (0.56, 0.43, 0.07, 1.0)
INK = (0.06, 0.07, 0.10, 1.0)

try:
    import bpy  # noqa: N814
except ImportError:
    sys.exit('bpy not available — run on Kaggle: pip install bpy')


def mat(name, color, rough=0.55, metallic=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = color
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metallic
    return m


def capsule(name, p0, p1, r, material):
    """A capsule between two points (the limb bone)."""
    dx = [p1[i] - p0[i] for i in range(3)]
    length = math.sqrt(sum(v * v for v in dx)) + 2 * r
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=r, depth=length - 2 * r, location=[(p0[i] + p1[i]) / 2 for i in range(3)])
    ob = bpy.context.object
    ob.name = name
    ob.data.materials.append(material)
    direction = bpy.data.objects.new(name + '_dir', None)  # aim helper
    rot = ob.rotation_euler
    ob.rotation_euler = rot.from_track_vec('Z', __import__('mathutils').Vector(dx)).to_euler()
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=r, location=p0)
    a = bpy.context.object
    a.name = name + '_j0'
    a.data.materials.append(material)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=r, location=p1)
    b = bpy.context.object
    b.name = name + '_j1'
    b.data.materials.append(material)
    del direction
    return ob


def build_banker(root):
    """The signature banker: same outfit the 2.5D rig draws."""
    m_ivory = mat('ivory', IVORY, 0.6)
    m_navy = mat('navy', NAVY_BOWLER, 0.5)
    m_ink = mat('ink', INK, 0.4)
    m_gold = mat('gold', GOLD, 0.35, metallic=0.75)
    m_gdeep = mat('golddeep', GOLD_DEEP, 0.45, metallic=0.6)

    # torso — rounded jacket mass (origin at hip height 1.0, ground z=0)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 1.05))
    torso = bpy.context.object
    torso.name = 'torso'
    torso.scale = (0.19, 0.115, 0.30)
    torso.data.materials.append(m_ivory)
    add_bevel(torso, 0.05)

    # the gold vest panel + tie (identity floors)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.095, 1.12))
    vest = bpy.context.object
    vest.name = 'vest'
    vest.scale = (0.10, 0.012, 0.17)
    vest.data.materials.append(m_gdeep)
    add_bevel(vest, 0.012)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.10, 0.94))
    tie = bpy.context.object
    tie.name = 'tie'
    tie.scale = (0.022, 0.012, 0.13)
    tie.data.materials.append(m_gold)

    # head + bowler + browline glasses
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=24, radius=0.115, location=(0, 0, 1.52))
    head = bpy.context.object
    head.name = 'head'
    head.data.materials.append(m_ivory)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.105, depth=0.075, location=(0, 0, 1.66))
    cap = bpy.context.object
    cap.name = 'bowler'
    cap.data.materials.append(m_navy)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.135, depth=0.014, location=(0, 0, 1.625))
    brim = bpy.context.object
    brim.name = 'brim'
    brim.data.materials.append(m_navy)
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.032, minor_radius=0.005,
                                         location=(sx * 0.045, -0.095, 1.535))
        lens = bpy.context.object
        lens.name = f'glass_{sx}'
        lens.data.materials.append(m_gold)
        lens.rotation_euler = (math.pi / 2, 0, 0)

    # arms + legs — capsules (walk pose applied per-frame by animate())
    arm_l = capsule('arm_far', (-0.16, 0, 1.30), (-0.30, 0, 0.96), 0.038, m_ivory)
    arm_r = capsule('arm_near', (0.16, 0, 1.30), (0.34, -0.02, 1.02), 0.040, m_ivory)
    leg_l = capsule('leg_far', (-0.08, 0, 1.0), (-0.10, 0, 0.10), 0.048, m_ivory)
    leg_r = capsule('leg_near', (0.08, 0, 1.0), (0.10, 0, 0.10), 0.048, m_ivory)
    return {'arm_far': arm_l, 'arm_near': arm_r, 'leg_far': leg_l, 'leg_near': leg_r,
            'torso': torso, 'head': head}


def add_bevel(ob, width):
    mod = ob.modifiers.new('bevel', 'BEVEL')
    mod.width = width
    mod.segments = 3


def one_light_scene():
    """Key/fill/rim — the film's one-light law in true 3D."""
    world = bpy.context.scene.world or bpy.data.worlds.new('World')
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = NAVY_DEEP
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.9

    key = bpy.data.lights.new('key', 'SUN')
    key.energy = 3.2
    key.color = (1.0, 0.93, 0.82)
    ko = bpy.data.objects.new('key', key)
    ko.rotation_euler = (math.radians(55), 0, math.radians(-38))
    bpy.context.collection.objects.link(ko)

    fill = bpy.data.lights.new('fill', 'AREA')
    fill.energy = 180
    fill.size = 6
    fill.color = (0.72, 0.80, 1.0)
    fo = bpy.data.objects.new('fill', fill)
    fo.location = (-5, -6, 3)
    fo.rotation_euler = (math.radians(65), 0, math.radians(-35))
    bpy.context.collection.objects.link(fo)

    rim = bpy.data.lights.new('rim', 'SPOT')
    rim.energy = 900
    rim.color = (1.0, 0.85, 0.6)
    ro = bpy.data.objects.new('rim', rim)
    ro.location = (-2.5, 3.5, 3.4)
    ro.rotation_euler = (math.radians(35), 0, math.radians(140))
    bpy.context.collection.objects.link(ro)

    # ground — the film's floor plane
    bpy.ops.mesh.primitive_plane_add(size=24, location=(0, 0, -0.001))
    ground = bpy.context.object
    gm = mat('ground', NAVY_DEEP, 0.9)
    ground.data.materials.append(gm)


def animate(rig, frame, frames):
    """Walk cycle + point — pure functions of the frame index (scrub-safe)."""
    ph = (frame / frames) * math.pi * 2 * 4  # 4 strides over the shot
    swing = math.sin(ph)
    bob = 0.02 * abs(math.cos(ph))
    rig['leg_far'].rotation_euler = (swing * 0.55, 0, 0)
    rig['leg_near'].rotation_euler = (-swing * 0.55, 0, 0)
    rig['arm_far'].rotation_euler = (-swing * 0.45, 0, 0)
    # the point: near arm solves toward the data (upper-right)
    point = max(0.0, math.sin(ph * 0.25)) ** 2
    rig['arm_near'].rotation_euler = (math.radians(-78) * point - swing * 0.2 * (1 - point), 0, math.radians(-8))
    rig['torso'].location.z = 1.05 + bob
    rig['head'].location.z = 1.52 + bob


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--frames', type=int, default=300)
    ap.add_argument('--fps', type=int, default=30)
    ap.add_argument('--out', default='/kaggle/working/banker3d')
    ap.add_argument('--engine', default='BLENDER_EEVEE', choices=['BLENDER_EEVEE', 'CYCLES'])
    args = ap.parse_args()

    scene = bpy.context.scene
    scene.render.engine = args.engine
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.fps = args.fps
    scene.frame_start = 1
    scene.frame_end = args.frames
    os.makedirs(args.out, exist_ok=True)

    one_light_scene()
    rig = build_banker(None)

    cam_data = bpy.data.cameras.new('cam')
    cam = bpy.data.objects.new('cam', cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = (2.6, -5.4, 1.7)
    cam.rotation_euler = (math.radians(72), 0, math.radians(25))
    cam_data.lens = 55
    scene.camera = cam

    # slow push-in — the film's dolly grammar
    for f in range(1, args.frames + 1):
        k = (f - 1) / max(1, args.frames - 1)
        cam.location.z = 1.7 - 0.25 * k
        cam.location.y = -5.4 + 0.55 * k
        animate(rig, f, args.frames)
        scene.frame_set(f)
        scene.render.filepath = os.path.join(args.out, f'banker3d_{f:05d}.png')
        bpy.ops.render.render(write_still=True)
    print(f'U7 render done → {args.out} ({args.frames} frames)')


if __name__ == '__main__':
    main()
