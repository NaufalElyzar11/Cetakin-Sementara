"""Export optimized modular 3D preview meshes (.c3d) from local CAD STLs.

Development helper only; the website runs statically without Python or CAD files.
Reads existing STL outputs without modifying or running any CAD builder.

Binary format (.c3d):
  Bytes 0..3 : ASCII magic b'C3D1'
  Bytes 4..  : gzip-compressed payload (little-endian):
    uint8   part_count  (1 for keycap / single base; 3 for [head, middle, tail])
    float32 scale_mm    (quantization step in mm, e.g. 0.02)
    Repeated part_count times:
      uint32 vertex_count
      uint32 tri_count
      int16[vertex_count * 3]  quantized (x, y, z) in local part coordinates
      uint16[tri_count * 3]    triangle vertex indices (uint32 if vertex_count >= 65536)
"""
from pathlib import Path
import gzip
import json
import os
import struct
import sys

sys.dont_write_bytecode = True

SITE = Path(__file__).resolve().parents[1]
CAD_CANDIDATES = [
    *(Path(p) for p in [os.environ.get('CLICKER_CAD_DIR')] if p),
    SITE.parent / '3D Print/Model 3D/Free/Ai',
    SITE.parent / 'Model 3D/Free/Ai',
]
CAD = next((p for p in CAD_CANDIDATES if p.is_dir()), CAD_CANDIDATES[-1])
if (CAD / '.cad_tools').is_dir():
    sys.path.insert(0, str(CAD / '.cad_tools'))

import manifold3d as mf
import numpy as np
import trimesh

MODELS = CAD / 'models'
OUT = SITE / 'assets/clicker/3d'

SCALE_MM = 0.02
KEYCAP_TOL = 0.03
BASE_TOL = 0.05

# Exact mapping to exported CAD STL files (units: mm, slot 0 at Y=0, subsequent slots at -i*pitch).
KEYCAP_STL = MODELS / 'keycaps/font/UJI_PAS/KEYCAP_REFERENSI_POLOS_7mm.stl'

SINGLE_STLS = {
    'round': MODELS / 'bases/clicker_bases/01_SILINDER_BERALUR/BASE.stl',
    'hex': MODELS / 'bases/clicker_bases/02_HEKSAGON/BASE.stl',
    'gear': MODELS / 'bases/clicker_bases/03_GEAR/BASE.stl',
    'feet': MODELS / 'bases/clicker_bases/04_KAKI_LUCU/BASE.stl',
    'love': MODELS / 'bases/clicker_bases_love_bunga/01_LOVE/BASE.stl',
    'flower': MODELS / 'bases/clicker_bases_love_bunga/02_BUNGA_5_KELOPAK/BASE.stl',
    'biscuit': MODELS / 'bases/clicker_bases_seri_cafe/SATU_TOMBOL/01_BISKUIT_GELOMBANG/BASE.stl',
    'toast': MODELS / 'bases/clicker_bases_seri_cafe/SATU_TOMBOL/02_ROTI_TOAST/BASE.stl',
    'bubble': MODELS / 'bases/clicker_bases_seri_cafe/SATU_TOMBOL/03_COKELAT_BUBBLE/BASE.stl',
}

# (shape, mode): (3-button STL path, pitch_mm, is_articulated)
MULTI_STLS = {
    ('round', 'solid'): (MODELS / 'bases/clicker_bases_2_7_huruf/01_SILINDER_BERALUR/3_HURUF/BASE_3_HURUF.stl', 24.0, False),
    ('hex', 'solid'): (MODELS / 'bases/clicker_bases_2_7_huruf/02_HEKSAGON/3_HURUF/BASE_3_HURUF.stl', 24.0, False),
    ('gear', 'solid'): (MODELS / 'bases/clicker_bases_2_7_huruf/03_GEAR/3_HURUF/BASE_3_HURUF.stl', 24.0, False),
    ('feet', 'solid'): (MODELS / 'bases/clicker_bases_2_7_huruf/04_KAKI_LUCU/3_HURUF/BASE_3_HURUF.stl', 24.0, False),
    ('love', 'solid'): (MODELS / 'bases/clicker_bases_love_bunga_2_7/SOLID/01_LOVE/3_TOMBOL/BASE_SOLID_3_TOMBOL.stl', 44.0, False),
    ('flower', 'solid'): (MODELS / 'bases/clicker_bases_love_bunga_2_7/SOLID/02_BUNGA_5_KELOPAK/3_TOMBOL/BASE_SOLID_3_TOMBOL.stl', 44.0, False),
    ('biscuit', 'solid'): (MODELS / 'bases/clicker_bases_seri_cafe/SOLID_2_7/01_BISKUIT_GELOMBANG/3_TOMBOL/BASE_SOLID_3_TOMBOL.stl', 24.0, False),
    ('toast', 'solid'): (MODELS / 'bases/clicker_bases_seri_cafe/SOLID_2_7/02_ROTI_TOAST/3_TOMBOL/BASE_SOLID_3_TOMBOL.stl', 27.0, False),
    ('bubble', 'solid'): (MODELS / 'bases/clicker_bases_seri_cafe/SOLID_2_7/03_COKELAT_BUBBLE/3_TOMBOL/BASE_SOLID_3_TOMBOL.stl', 24.8, False),

    ('round', 'flexi'): (MODELS / 'bases/clicker_bases_flexi_2_7/01_SILINDER_BERALUR/3_HURUF/BASE_FLEXI_3_HURUF.stl', 33.0, True),
    ('hex', 'flexi'): (MODELS / 'bases/clicker_bases_flexi_2_7/02_HEKSAGON/3_HURUF/BASE_FLEXI_3_HURUF.stl', 33.0, True),
    ('gear', 'flexi'): (MODELS / 'bases/clicker_bases_flexi_2_7/03_GEAR/3_HURUF/BASE_FLEXI_3_HURUF.stl', 33.0, True),
    ('feet', 'flexi'): (MODELS / 'bases/clicker_bases_flexi_2_7/04_KAKI_LUCU/3_HURUF/BASE_FLEXI_3_HURUF.stl', 33.0, True),
    ('love', 'flexi'): (MODELS / 'bases/clicker_bases_love_bunga_2_7/FLEXI/01_LOVE/3_TOMBOL/BASE_FLEXI_3_TOMBOL.stl', 44.0, True),
    ('flower', 'flexi'): (MODELS / 'bases/clicker_bases_love_bunga_2_7/FLEXI/02_BUNGA_5_KELOPAK/3_TOMBOL/BASE_FLEXI_3_TOMBOL.stl', 44.0, True),

    ('round', 'compact'): (MODELS / 'bases/clicker_bases_flexi_compact_2_7/01_SILINDER_BERALUR/3_HURUF/BASE_FLEXI_COMPACT_3_HURUF.stl', 26.5, True),
    ('hex', 'compact'): (MODELS / 'bases/clicker_bases_flexi_compact_2_7/02_HEKSAGON/3_HURUF/BASE_FLEXI_COMPACT_3_HURUF.stl', 26.5, True),
    ('gear', 'compact'): (MODELS / 'bases/clicker_bases_flexi_compact_2_7/03_GEAR/3_HURUF/BASE_FLEXI_COMPACT_3_HURUF.stl', 26.5, True),
    ('feet', 'compact'): (MODELS / 'bases/clicker_bases_flexi_compact_2_7/04_KAKI_LUCU/3_HURUF/BASE_FLEXI_COMPACT_3_HURUF.stl', 26.5, True),
    ('love', 'compact'): (MODELS / 'bases/clicker_bases_love_bunga_flexi_compact_2_7/01_LOVE/3_TOMBOL/BASE_FLEXI_COMPACT_3_TOMBOL.stl', 32.5, True),
    ('flower', 'compact'): (MODELS / 'bases/clicker_bases_love_bunga_flexi_compact_2_7/02_BUNGA_5_KELOPAK/3_TOMBOL/BASE_FLEXI_COMPACT_3_TOMBOL.stl', 32.5, True),
    ('biscuit', 'compact'): (MODELS / 'bases/clicker_bases_seri_cafe/FLEXI_COMPACT_2_7/01_BISKUIT_GELOMBANG/3_TOMBOL/BASE_FLEXI_COMPACT_3_TOMBOL.stl', 31.5, True),
    ('toast', 'compact'): (MODELS / 'bases/clicker_bases_seri_cafe/FLEXI_COMPACT_2_7/02_ROTI_TOAST/3_TOMBOL/BASE_FLEXI_COMPACT_3_TOMBOL.stl', 32.0, True),
    ('bubble', 'compact'): (MODELS / 'bases/clicker_bases_seri_cafe/FLEXI_COMPACT_2_7/03_COKELAT_BUBBLE/3_TOMBOL/BASE_FLEXI_COMPACT_3_TOMBOL.stl', 27.6, True),
}

# Multicolor Cafe mini charms: each pack stores one part per color in exact meshColors order.
CHARM_STLS = {
    'charm-cokelat': (MODELS / 'keychains/charm_seri_cafe/01_BLOK_COKELAT_KAGET/MULTICOLOR_ALIGNED', ['coklat', 'putih', 'hitam']),
    'charm-cookie': (MODELS / 'keychains/charm_seri_cafe/02_CHOCO_CHIP_COOKIE/MULTICOLOR_ALIGNED', ['beige', 'coklat', 'hitam']),
    'charm-beruang': (MODELS / 'keychains/charm_seri_cafe/03_BERUANG_MINI/MULTICOLOR_ALIGNED', ['coklat', 'beige', 'hitam']),
    'charm-toast': (MODELS / 'keychains/charm_seri_cafe/04_ROTI_TOAST/MULTICOLOR_ALIGNED', ['coklat', 'beige', 'putih', 'hitam']),
}


def load_manifold(mesh):
    solid = mf.Manifold(mf.Mesh(
        np.asarray(mesh.vertices, dtype=np.float32),
        np.asarray(mesh.faces, dtype=np.uint32),
    ))
    assert solid.status() == mf.Error.NoError, f'Manifold error: {solid.status()}'
    return solid


def manifold_arrays(solid):
    mesh = solid.to_mesh()
    verts = np.asarray(mesh.vert_properties, dtype=np.float64)[:, :3]
    faces = np.asarray(mesh.tri_verts, dtype=np.uint32)
    return verts, faces


def export_single(stl_path, tol):
    mesh = trimesh.load_mesh(stl_path)
    solid = load_manifold(mesh).simplify(tol)
    return [manifold_arrays(solid)]


def export_articulated(stl_path, pitch, tol):
    mesh = trimesh.load_mesh(stl_path)
    components = sorted(
        mesh.split(only_watertight=False),
        key=lambda part: float(part.centroid[1]),
        reverse=True,
    )
    assert len(components) == 3, f'{stl_path}: expected 3 articulated parts, got {len(components)}'
    parts = []
    for idx, comp in enumerate(components):
        solid = load_manifold(comp).simplify(tol)
        verts, faces = manifold_arrays(solid)
        verts[:, 1] += idx * pitch
        parts.append((verts, faces))
    return parts


def export_solid_modular(stl_path, pitch, tol):
    mesh = trimesh.load_mesh(stl_path)
    # Simplify ONCE before splitting so adjacent cut seams share identical boundary vertices.
    solid = load_manifold(mesh).simplify(tol)
    cut1 = -0.5 * pitch
    cut2 = -1.5 * pitch
    head, rest = solid.split_by_plane((0, 1, 0), cut1)
    middle, tail = rest.split_by_plane((0, 1, 0), cut2)
    parts = []
    for idx, (part, cut_planes) in enumerate([
        (head, [cut1]),
        (middle, [cut1, cut2]),
        (tail, [cut2]),
    ]):
        verts, faces = manifold_arrays(part)
        keep = np.ones(len(faces), dtype=bool)
        for plane_y in cut_planes:
            keep &= ~np.all(np.abs(verts[faces, 1] - plane_y) < 0.015, axis=1)
        faces = faces[keep]
        verts[:, 1] += idx * pitch
        parts.append((verts, faces))
    return parts


def encode_c3d(parts, scale=SCALE_MM):
    raw = bytearray()
    raw += struct.pack('<Bf', len(parts), scale)
    stats = []
    for verts, faces in parts:
        q = np.rint(verts / scale).astype(np.int16)
        uniq, inv = np.unique(q, axis=0, return_inverse=True)
        f2 = inv[faces]
        good = (f2[:, 0] != f2[:, 1]) & (f2[:, 1] != f2[:, 2]) & (f2[:, 2] != f2[:, 0])
        f2 = f2[good]
        used, remap = np.unique(f2.reshape(-1), return_inverse=True)
        uniq = uniq[used]
        f2 = remap.reshape(-1, 3)
        assert len(uniq) > 0 and len(f2) > 0, 'Empty mesh part after quantization'
        idx_dtype = np.uint16 if len(uniq) < 65536 else np.uint32
        raw += struct.pack('<II', len(uniq), len(f2))
        raw += uniq.tobytes()
        raw += f2.astype(idx_dtype).tobytes()
        stats.append({'verts': int(len(uniq)), 'tris': int(len(f2))})
    compressed = gzip.compress(bytes(raw), compresslevel=9, mtime=0)
    return b'C3D1' + compressed, stats


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for stale in OUT.glob('*.c3d'):
        stale.unlink()

    total_bytes = 0
    total_tris = 0
    manifest = {}

    def save(name, parts):
        nonlocal total_bytes, total_tris
        blob, stats = encode_c3d(parts)
        target = OUT / f'{name}.c3d'
        target.write_bytes(blob)
        tris = sum(s['tris'] for s in stats)
        total_bytes += len(blob)
        total_tris += tris
        manifest[name] = {'bytes': len(blob), 'parts': stats}
        print(f'{name:22s} | parts={len(stats)} | tris={tris:6d} | size={len(blob)/1024:6.1f} KB')

    save('keycap', export_single(KEYCAP_STL, KEYCAP_TOL))

    for shape, stl in SINGLE_STLS.items():
        save(f'{shape}-single', export_single(stl, BASE_TOL))

    for (shape, mode), (stl, pitch, articulated) in MULTI_STLS.items():
        if articulated:
            parts = export_articulated(stl, pitch, BASE_TOL)
        else:
            parts = export_solid_modular(stl, pitch, BASE_TOL)
        save(f'{shape}-{mode}', parts)

    for charm_id, (folder, colors) in CHARM_STLS.items():
        parts = []
        for color in colors:
            parts.extend(export_single(folder / f'{color}.stl', BASE_TOL))
        save(charm_id, parts)

    print('-' * 64)
    print(f'Exported {len(manifest)} packs | total tris={total_tris:,} | total size={total_bytes/1024:.1f} KB ({total_bytes/1e6:.2f} MB)')


if __name__ == '__main__':
    main()
