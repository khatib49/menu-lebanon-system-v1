"""
Builds a real-size 3D plate from a top-down photo of a dish, as a GLB file.

The photo is cut into a circle around the plate and laid on a plate-shaped mesh (a lower well in the
middle, a raised rim), so the dish looks real in 3D and in AR. This is the quick option for flat,
round dishes (mezze plates, manakish, knefeh). For other dishes, or the most realistic result, scan
the real dish with a 3D scanning app and upload the GLB from the dashboard instead.

Usage:
  python3 scripts/photo-dish-model.py PHOTO OUT.glb --center 0.5,0.5 --radius 0.45 --diameter 0.27
  --center / --radius: the plate's circle in the photo, as fractions of the photo's width/height
                       (radius as a fraction of the shorter side).
  --diameter: real plate diameter in metres.
  --flat: a board-like disc without a raised rim (manakish, pizza).
"""

import argparse
import io
import json
import math
import struct

from PIL import Image

RINGS = 48
SEGMENTS = 96


def plate_height(t: float, diameter: float, flat: bool) -> float:
    """Height of the top surface at relative radius t (0 = centre, 1 = edge), in metres."""
    base = 0.006 if flat else 0.008
    if flat:
        # A slight dome, like dough on a board.
        return base + 0.004 * (1 - t * t)
    # Well in the middle, rising to a rim at the outer 18 %.
    rim_start = 0.82
    if t <= rim_start:
        return base + 0.002 * (t / rim_start) ** 2
    u = (t - rim_start) / (1 - rim_start)
    return base + 0.002 + 0.012 * math.sin(u * math.pi / 2) * (diameter / 0.27)


def sample_rim_color(texture: Image.Image) -> list[float]:
    """Median colour just inside the circle's edge, as a linear RGBA glTF colour."""
    size = texture.size[0]
    samples = []
    for step in range(180):
        angle = 2 * math.pi * step / 180
        x = size / 2 + 0.47 * size * math.cos(angle)
        y = size / 2 + 0.47 * size * math.sin(angle)
        samples.append(texture.getpixel((int(x), int(y))))
    channels = [sorted(sample[channel] for sample in samples)[len(samples) // 2] / 255 for channel in range(3)]
    linear = [value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4 for value in channels]
    return [*linear, 1.0]


def build(photo: Image.Image, center: tuple[float, float], radius: float, diameter: float, flat: bool) -> bytes:
    width, height = photo.size
    r_px = radius * min(width, height)
    cx, cy = center[0] * width, center[1] * height
    box = (round(cx - r_px), round(cy - r_px), round(cx + r_px), round(cy + r_px))
    texture = photo.crop(box).resize((1024, 1024), Image.LANCZOS).convert("RGB")
    jpeg = io.BytesIO()
    texture.save(jpeg, "JPEG", quality=86, optimize=True)
    image_bytes = jpeg.getvalue()

    radius_m = diameter / 2
    positions: list[float] = []
    normals: list[float] = []
    uvs: list[float] = []
    indices: list[int] = []

    def uv_at(t: float, angle: float) -> tuple[float, float]:
        return 0.5 + 0.5 * t * math.cos(angle), 0.5 + 0.5 * t * math.sin(angle)

    # Top surface: rings of vertices from the centre out.
    top_start = 0
    for ring in range(RINGS + 1):
        t = ring / RINGS
        z = plate_height(t, diameter, flat)
        dt = 1 / RINGS
        slope = (plate_height(min(t + dt, 1), diameter, flat) - plate_height(max(t - dt, 0), diameter, flat)) / (2 * dt * radius_m)
        for segment in range(SEGMENTS + 1):
            angle = 2 * math.pi * segment / SEGMENTS
            x, y = radius_m * t * math.cos(angle), radius_m * t * math.sin(angle)
            # glTF is Y-up: the plate lies in the X/Z plane. Photo "up" points away from the viewer.
            positions += [x, z, y]
            nx, nz = -slope * math.cos(angle), -slope * math.sin(angle)
            length = math.sqrt(nx * nx + nz * nz + 1)
            normals += [nx / length, 1 / length, nz / length]
            uvs += list(uv_at(t, angle))
    row = SEGMENTS + 1
    for ring in range(RINGS):
        for segment in range(SEGMENTS):
            a = top_start + ring * row + segment
            b, c, d = a + 1, a + row, a + row + 1
            indices += [a, c, b, b, c, d]

    top_index_count = len(indices)

    # Outer wall: plain colour sampled from the plate's rim in the photo.
    wall_start = len(positions) // 3
    edge_height = plate_height(1, diameter, flat)
    for level, z in enumerate((edge_height, 0.0)):
        for segment in range(SEGMENTS + 1):
            angle = 2 * math.pi * segment / SEGMENTS
            x, y = radius_m * math.cos(angle), radius_m * math.sin(angle)
            inset = 0.94 if level == 0 else 0.97
            positions += [x * (0.985 if level else 1), z, y * (0.985 if level else 1)]
            normals += [math.cos(angle), 0, math.sin(angle)]
            uvs += list(uv_at(inset, angle))
    for segment in range(SEGMENTS):
        a = wall_start + segment
        b, c, d = a + 1, a + row, a + row + 1
        indices += [a, b, c, b, d, c]

    # Bottom, facing down.
    bottom_center = len(positions) // 3
    positions += [0, 0, 0]
    normals += [0, -1, 0]
    uvs += [0.5, 0.5]
    for segment in range(SEGMENTS + 1):
        angle = 2 * math.pi * segment / SEGMENTS
        positions += [radius_m * 0.985 * math.cos(angle), 0, radius_m * 0.985 * math.sin(angle)]
        normals += [0, -1, 0]
        uvs += list(uv_at(0.97, angle))
    for segment in range(SEGMENTS):
        indices += [bottom_center, bottom_center + 1 + segment, bottom_center + 2 + segment]

    # Fix winding so every face points out: glTF uses counter-clockwise front faces.
    def check_and_flip() -> None:
        flipped = []
        for i in range(0, len(indices), 3):
            ia, ib, ic = indices[i : i + 3]
            pa = positions[ia * 3 : ia * 3 + 3]
            pb = positions[ib * 3 : ib * 3 + 3]
            pc = positions[ic * 3 : ic * 3 + 3]
            u = [pb[k] - pa[k] for k in range(3)]
            v = [pc[k] - pa[k] for k in range(3)]
            n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
            expected = [normals[ia * 3 + k] + normals[ib * 3 + k] + normals[ic * 3 + k] for k in range(3)]
            if sum(n[k] * expected[k] for k in range(3)) < 0:
                flipped += [ia, ic, ib]
            else:
                flipped += [ia, ib, ic]
        indices[:] = flipped

    check_and_flip()
    rim_color = sample_rim_color(texture)

    vertex_count = len(positions) // 3
    blobs = [
        struct.pack(f"<{len(positions)}f", *positions),
        struct.pack(f"<{len(normals)}f", *normals),
        struct.pack(f"<{len(uvs)}f", *uvs),
        struct.pack(f"<{top_index_count}I", *indices[:top_index_count]),
        image_bytes,
        struct.pack(f"<{len(indices) - top_index_count}I", *indices[top_index_count:]),
    ]
    buffer = b""
    views = []
    for blob in blobs:
        buffer += b"\0" * (-len(buffer) % 4)
        views.append({"buffer": 0, "byteOffset": len(buffer), "byteLength": len(blob)})
        buffer += blob
    buffer += b"\0" * (-len(buffer) % 4)
    for view, target in zip(views[:4] + views[5:], (34962, 34962, 34962, 34963, 34963)):
        view["target"] = target

    xs, ys, zs = positions[0::3], positions[1::3], positions[2::3]
    gltf = {
        "asset": {"version": "2.0", "generator": "menu photo-dish-model"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": "dish"}],
        "meshes": [
            {
                "primitives": [
                    {"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2}, "indices": 3, "material": 0},
                    {"attributes": {"POSITION": 0, "NORMAL": 1}, "indices": 4, "material": 1},
                ]
            }
        ],
        "materials": [
            {
                "name": "dish photo",
                "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0, "roughnessFactor": 0.55},
            },
            {"name": "plate side", "pbrMetallicRoughness": {"baseColorFactor": rim_color, "metallicFactor": 0, "roughnessFactor": 0.35}},
        ],
        "textures": [{"source": 0, "sampler": 0}],
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}],
        "images": [{"bufferView": 4, "mimeType": "image/jpeg"}],
        "accessors": [
            {"bufferView": 0, "componentType": 5126, "count": vertex_count, "type": "VEC3", "min": [min(xs), min(ys), min(zs)], "max": [max(xs), max(ys), max(zs)]},
            {"bufferView": 1, "componentType": 5126, "count": vertex_count, "type": "VEC3"},
            {"bufferView": 2, "componentType": 5126, "count": vertex_count, "type": "VEC2"},
            {"bufferView": 3, "componentType": 5125, "count": top_index_count, "type": "SCALAR"},
            {"bufferView": 5, "componentType": 5125, "count": len(indices) - top_index_count, "type": "SCALAR"},
        ],
        "buffers": [{"byteLength": len(buffer)}],
        "bufferViews": views,
    }
    json_chunk = json.dumps(gltf, separators=(",", ":")).encode()
    json_chunk += b" " * (-len(json_chunk) % 4)
    total = 12 + 8 + len(json_chunk) + 8 + len(buffer)
    return (
        struct.pack("<4sII", b"glTF", 2, total)
        + struct.pack("<I4s", len(json_chunk), b"JSON")
        + json_chunk
        + struct.pack("<I4s", len(buffer), b"BIN\0")
        + buffer
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("photo")
    parser.add_argument("out")
    parser.add_argument("--center", default="0.5,0.5")
    parser.add_argument("--radius", type=float, default=0.48)
    parser.add_argument("--diameter", type=float, default=0.27)
    parser.add_argument("--flat", action="store_true")
    args = parser.parse_args()
    center = tuple(float(value) for value in args.center.split(","))
    with Image.open(args.photo) as photo:
        glb = build(photo.convert("RGB"), (center[0], center[1]), args.radius, args.diameter, args.flat)
    with open(args.out, "wb") as out:
        out.write(glb)
    print(f"{args.out}: {len(glb) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
