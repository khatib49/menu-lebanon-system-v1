"""
Builds a real-size 3D model of a burger or sandwich from one side photo of it, as a GLB file.

The dish is cut out of its studio background, then its outline is turned into a solid:
  --shape round  spins the outline around a vertical axis (burgers, buns, cups), so the dish is as
                 deep as it is wide, like the real thing;
  --shape long   gives every column of the outline a rounded, flat-bottomed cross-section
                 (subs, ciabatta, toasted sandwiches, wraps lying down).
The photo is projected onto the front, and mirrored onto the back, so the model shows the dish's real
colours and texture from every side, and sits on the table at its real size in AR.

It is a photo-based model, not a scan: the back is a mirror of the front and the top is stretched from
the photo's top edge. For a true 360 degree model, scan the real dish (30 to 60 photos with Polycam,
KIRI or Apple Object Capture) and upload the GLB from the dashboard instead.

Needs: pip install pillow numpy opencv-python-headless scipy

Usage:
  python3 scripts/photo-food-model.py PHOTO OUT.glb --shape round --width 0.12
  --width: the dish's real width in metres, left to right in the photo.
  --depth: depth as a fraction of the width (long shapes only; default 0.45).
  --preview OUT.png: also save the cut-out, to check it.
"""

import argparse
import io
import json
import math
import struct

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

SEGMENTS = 96
MAX_ROWS = 90
MAX_TEXTURE = 1024
UV_SPREAD = 0.5


def backdrop_like(image: np.ndarray) -> np.ndarray:
    """Pixels with the backdrop's colour, also where they show through gaps inside the dish."""
    hsv = cv2.cvtColor(image, cv2.COLOR_RGB2HSV).astype(np.int32)
    border = np.concatenate([hsv[:4].reshape(-1, 3), hsv[:, :4].reshape(-1, 3), hsv[:, -4:].reshape(-1, 3)])
    bg_hue = int(np.median(border[:, 0]))
    hue_gap = np.minimum(np.abs(hsv[..., 0] - bg_hue), 180 - np.abs(hsv[..., 0] - bg_hue))
    return (hue_gap < 12) & (hsv[..., 1] > 70)


def cut_out(image: np.ndarray) -> np.ndarray:
    """Mask of the dish (1) against a plain studio background, a backdrop and a pedestal (0)."""
    h, w = image.shape[:2]
    hsv = cv2.cvtColor(image, cv2.COLOR_RGB2HSV).astype(np.int32)
    border = np.concatenate([hsv[:4].reshape(-1, 3), hsv[:, :4].reshape(-1, 3), hsv[:, -4:].reshape(-1, 3)])
    bg_hue = int(np.median(border[:, 0]))
    hue_gap = np.minimum(np.abs(hsv[..., 0] - bg_hue), 180 - np.abs(hsv[..., 0] - bg_hue))
    backdrop = (hue_gap < 14) & (hsv[..., 1] > 60)
    pedestal = (hsv[..., 1] < 38) & (hsv[..., 2] > 150)
    mask = np.full((h, w), cv2.GC_PR_FGD, np.uint8)
    mask[backdrop | pedestal] = cv2.GC_PR_BGD
    strong = (hue_gap < 8) & (hsv[..., 1] > 90)
    mask[strong] = cv2.GC_BGD
    mask[:6, :] = cv2.GC_BGD
    mask[:, :6] = cv2.GC_BGD
    mask[:, -6:] = cv2.GC_BGD
    bgd = np.zeros((1, 65), np.float64)
    fgd = np.zeros((1, 65), np.float64)
    cv2.grabCut(cv2.cvtColor(image, cv2.COLOR_RGB2BGR), mask, None, bgd, fgd, 6, cv2.GC_INIT_WITH_MASK)
    fg = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD))
    # Grey pedestal and its shadow under the bottom bun: no food on the menu there is grey.
    rows = np.where(fg.any(axis=1))[0]
    if len(rows):
        lower = np.zeros_like(fg)
        lower[rows[0] + int(0.7 * (rows[-1] - rows[0])) :] = True
        fg &= ~(lower & (hsv[..., 1] < 70))
    fg = ndimage.binary_opening(fg, iterations=2)
    labels, count = ndimage.label(fg)
    if count == 0:
        raise SystemExit("No dish found in the photo.")
    sizes = ndimage.sum(fg, labels, range(1, count + 1))
    fg = labels == (int(np.argmax(sizes)) + 1)
    fg = ndimage.binary_fill_holes(fg)
    return ndimage.binary_erosion(fg, iterations=1)


def bleed(image: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """Fills the background with the nearest dish colour, so edges never show the backdrop."""
    _, (iy, ix) = ndimage.distance_transform_edt(~mask, return_indices=True)
    return image[iy, ix]


def smooth(values: np.ndarray, size: int) -> np.ndarray:
    return ndimage.uniform_filter1d(values.astype(np.float64), size=max(1, size), mode="nearest")


def build_round(mask: np.ndarray, scale: float) -> tuple[list, list, list]:
    rows = np.where(mask.any(axis=1))[0]
    top, bottom = int(rows[0]), int(rows[-1])
    ys = np.linspace(top, bottom, min(MAX_ROWS, bottom - top + 1)).round().astype(int)
    lefts = np.array([np.argmax(mask[y]) for y in ys])
    rights = np.array([mask.shape[1] - 1 - np.argmax(mask[y][::-1]) for y in ys])
    centre = smooth((lefts + rights) / 2, 9)
    radius = smooth((rights - lefts) / 2, 3) * 0.985
    axis = float(np.median(centre))
    positions, uvs, faces = [], [], []
    for row, y in enumerate(ys):
        for seg in range(SEGMENTS):
            phi = 2 * math.pi * seg / SEGMENTS
            x_px = centre[row] + radius[row] * math.sin(phi)
            positions.append(((x_px - axis) * scale, (bottom - y) * scale, radius[row] * math.cos(phi) * scale))
            # Half projected, half spread by angle, so the sides show texture instead of streaks.
            front = math.atan2(math.sin(phi), abs(math.cos(phi))) / (math.pi / 2)
            u_px = centre[row] + radius[row] * (UV_SPREAD * front + (1 - UV_SPREAD) * math.sin(phi))
            uvs.append((u_px, y))
    ring = SEGMENTS
    for row in range(len(ys) - 1):
        for seg in range(SEGMENTS):
            a = row * ring + seg
            b = row * ring + (seg + 1) % ring
            c = a + ring
            d = b + ring
            faces += [(a, c, b), (b, c, d)]
    # Caps: the top of the bun and the flat bottom.
    for row, y, flip in ((0, ys[0], False), (len(ys) - 1, ys[-1], True)):
        centre_index = len(positions)
        positions.append(((centre[row] - axis) * scale, (bottom - y) * scale + (0 if flip else 0.0), 0.0))
        uvs.append((centre[row], y))
        for seg in range(SEGMENTS):
            a = row * ring + seg
            b = row * ring + (seg + 1) % ring
            faces.append((centre_index, b, a) if not flip else (centre_index, a, b))
    return positions, uvs, faces


def build_long(mask: np.ndarray, scale: float, depth: float) -> tuple[list, list, list]:
    cols = np.where(mask.any(axis=0))[0]
    left, right = int(cols[0]), int(cols[-1])
    width_px = right - left
    xs = np.linspace(left, right, min(SEGMENTS, right - left + 1)).round().astype(int)
    tops = np.array([np.argmax(mask[:, x]) for x in xs])
    bottoms = np.array([mask.shape[0] - 1 - np.argmax(mask[:, x][::-1]) for x in xs])
    tops = smooth(tops, 3)
    bottoms = smooth(bottoms, 5)
    floor = float(bottoms.max())
    half_depth = depth * width_px / 2
    # Ends taper like a real roll or slice: full depth over the middle, rounding off to the tips.
    t = (xs - left) / max(1, width_px)
    taper = np.sqrt(np.clip(1 - (2 * t - 1) ** 8, 0.04, 1))
    steps = 48
    positions, uvs, faces = [], [], []
    for col, x in enumerate(xs):
        for step in range(steps):
            psi = 2 * math.pi * step / steps
            c, s = math.cos(psi), math.sin(psi)
            # Superellipse cross-section: flat-ish bottom and top, rounded corners.
            cy = (tops[col] + bottoms[col]) / 2
            hh = (bottoms[col] - tops[col]) / 2
            y_px = cy + hh * math.copysign(abs(c) ** 0.5, c)
            z = half_depth * taper[col] * math.copysign(abs(s) ** 0.5, s)
            positions.append(((x - (left + right) / 2) * scale, (floor - y_px) * scale, z * scale))
            around = psi if psi <= math.pi else 2 * math.pi - psi
            v_px = cy + hh * (UV_SPREAD * (1 - 2 * around / math.pi) + (1 - UV_SPREAD) * math.copysign(abs(c) ** 0.5, c))
            uvs.append((x, v_px))
    for col in range(len(xs) - 1):
        for step in range(steps):
            a = col * steps + step
            b = col * steps + (step + 1) % steps
            c = a + steps
            d = b + steps
            faces += [(a, b, c), (b, d, c)]
    for col, flip in ((0, False), (len(xs) - 1, True)):
        centre_index = len(positions)
        cy = (tops[col] + bottoms[col]) / 2
        positions.append(((xs[col] - (left + right) / 2) * scale, (floor - cy) * scale, 0.0))
        uvs.append((xs[col], cy))
        for step in range(steps):
            a = col * steps + step
            b = col * steps + (step + 1) % steps
            faces.append((centre_index, a, b) if not flip else (centre_index, b, a))
    return positions, uvs, faces


def vertex_normals(positions: np.ndarray, faces: np.ndarray) -> np.ndarray:
    normals = np.zeros_like(positions)
    tri = positions[faces]
    face_normals = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    for corner in range(3):
        np.add.at(normals, faces[:, corner], face_normals)
    length = np.linalg.norm(normals, axis=1, keepdims=True)
    return normals / np.where(length == 0, 1, length)


def orient_outward(positions: np.ndarray, faces: np.ndarray) -> np.ndarray:
    """Turns every face to point away from the dish's middle, so the outside is lit and drawn."""
    tri = positions[faces]
    face_normals = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    centre = positions.mean(axis=0)
    inward = np.einsum("ij,ij->i", face_normals, tri.mean(axis=1) - centre) < 0
    faces = faces.copy()
    faces[inward] = faces[inward][:, [0, 2, 1]]
    return faces


def write_glb(positions: np.ndarray, normals: np.ndarray, uvs: np.ndarray, faces: np.ndarray, jpeg: bytes) -> bytes:
    blobs = [
        positions.astype("<f4").tobytes(),
        normals.astype("<f4").tobytes(),
        uvs.astype("<f4").tobytes(),
        faces.astype("<u4").ravel().tobytes(),
        jpeg,
    ]
    buffer = b""
    views = []
    for index, blob in enumerate(blobs):
        buffer += b"\0" * (-len(buffer) % 4)
        view = {"buffer": 0, "byteOffset": len(buffer), "byteLength": len(blob)}
        if index < 3:
            view["target"] = 34962
        elif index == 3:
            view["target"] = 34963
        views.append(view)
        buffer += blob
    buffer += b"\0" * (-len(buffer) % 4)
    count = len(positions)
    gltf = {
        "asset": {"version": "2.0", "generator": "Tawla photo-food-model"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": "dish"}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2}, "indices": 3, "material": 0}]}],
        "materials": [
            {
                "name": "dish",
                "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0.0, "roughnessFactor": 0.72},
            }
        ],
        "textures": [{"source": 0, "sampler": 0}],
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}],
        "images": [{"bufferView": 4, "mimeType": "image/jpeg"}],
        "accessors": [
            {"bufferView": 0, "componentType": 5126, "count": count, "type": "VEC3", "min": positions.min(axis=0).tolist(), "max": positions.max(axis=0).tolist()},
            {"bufferView": 1, "componentType": 5126, "count": count, "type": "VEC3"},
            {"bufferView": 2, "componentType": 5126, "count": count, "type": "VEC2"},
            {"bufferView": 3, "componentType": 5125, "count": faces.size, "type": "SCALAR"},
        ],
        "bufferViews": views,
        "buffers": [{"byteLength": len(buffer)}],
    }
    chunk = json.dumps(gltf, separators=(",", ":")).encode()
    chunk += b" " * (-len(chunk) % 4)
    total = 12 + 8 + len(chunk) + 8 + len(buffer)
    return (
        struct.pack("<4sII", b"glTF", 2, total)
        + struct.pack("<I4s", len(chunk), b"JSON")
        + chunk
        + struct.pack("<I4s", len(buffer), b"BIN\0")
        + buffer
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("photo")
    parser.add_argument("out")
    parser.add_argument("--shape", choices=("round", "long"), required=True)
    parser.add_argument("--width", type=float, required=True, help="real width in metres")
    parser.add_argument("--depth", type=float, default=0.45, help="long shapes: depth as a fraction of the width")
    parser.add_argument("--preview")
    args = parser.parse_args()

    image = np.array(Image.open(args.photo).convert("RGB"))
    mask = cut_out(image)
    cols = np.where(mask.any(axis=0))[0]
    scale = args.width / (cols[-1] - cols[0])
    if args.shape == "round":
        positions, uvs, faces = build_round(mask, scale)
    else:
        positions, uvs, faces = build_long(mask, scale, args.depth)

    # Texture: the dish's box in the photo, with the background filled by the dish's own edge colours.
    rows = np.where(mask.any(axis=1))[0]
    pad = 8
    y0, y1 = max(0, rows[0] - pad), min(image.shape[0], rows[-1] + pad + 1)
    x0, x1 = max(0, cols[0] - pad), min(image.shape[1], cols[-1] + pad + 1)
    # Colours come only from clean food pixels: a few pixels in from the outline, never the backdrop.
    food = ndimage.binary_erosion(mask, iterations=3) & ~ndimage.binary_dilation(backdrop_like(image), iterations=2)
    texture = bleed(image, food)[y0:y1, x0:x1]
    tex = Image.fromarray(texture)
    factor = min(1.0, MAX_TEXTURE / max(tex.size))
    if factor < 1:
        tex = tex.resize((round(tex.width * factor), round(tex.height * factor)), Image.LANCZOS)
    out = io.BytesIO()
    tex.save(out, "JPEG", quality=88, optimize=True)
    uv = np.array([((u - x0) / (x1 - x0), (v - y0) / (y1 - y0)) for u, v in uvs], dtype=np.float64)

    pos = np.array(positions, dtype=np.float64)
    tris = orient_outward(pos, np.array(faces, dtype=np.int64))
    normals = vertex_normals(pos, tris)
    with open(args.out, "wb") as handle:
        handle.write(write_glb(pos, normals, uv, tris, out.getvalue()))
    if args.preview:
        cut = image.copy()
        cut[~mask] = (255, 255, 255)
        Image.fromarray(cut).save(args.preview)
    size = pos.max(axis=0) - pos.min(axis=0)
    print(f"{args.out}: {len(pos)} vertices, {len(tris)} triangles, {size[0]*100:.1f} x {size[1]*100:.1f} x {size[2]*100:.1f} cm")


if __name__ == "__main__":
    main()
