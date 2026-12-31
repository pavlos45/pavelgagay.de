"""Packt die Texturen in public/models/<teil>.glb kleiner: python3 tools/shrink.py desk people

Braucht cwebp. Nur auf frisch erzeugte Modelle anwenden, jeder Lauf kostet Qualität.
"""
import json
import pathlib
import struct
import subprocess
import sys
import tempfile

MODELS = pathlib.Path(__file__).parent.parent / "public/models"
QUALITY = {"color": 78, "data": 82}  # data: Normalen, Rauheit, Verdeckung


def encode(data, quality):
    with tempfile.TemporaryDirectory() as folder:
        source, target = pathlib.Path(folder, "in"), pathlib.Path(folder, "out.webp")
        source.write_bytes(data)
        subprocess.run(["cwebp", "-quiet", "-m", "6", "-sharp_yuv", "-q", str(quality), source, "-o", target], check=True)
        return target.read_bytes()


def shrink(path):
    raw = path.read_bytes()
    length = struct.unpack("<I", raw[12:16])[0]
    gltf, binary = json.loads(raw[20 : 20 + length]), raw[28 + length :]
    views = gltf["bufferViews"]
    parts = [binary[v.get("byteOffset", 0) :][: v["byteLength"]] for v in views]
    for image in gltf["images"]:
        color = any(word in image["name"] for word in ("diff", "color"))
        small = encode(parts[image["bufferView"]], QUALITY["color" if color else "data"])
        if len(small) < len(parts[image["bufferView"]]):
            parts[image["bufferView"]] = small
            image["mimeType"] = "image/webp"
    for texture in gltf["textures"]:
        if "source" in texture and gltf["images"][texture["source"]]["mimeType"] == "image/webp":
            texture["extensions"] = {"EXT_texture_webp": {"source": texture.pop("source")}}
            for key in ("extensionsUsed", "extensionsRequired"):
                if "EXT_texture_webp" not in gltf.setdefault(key, []):
                    gltf[key].append("EXT_texture_webp")
    packed = b""
    for view, part in zip(views, parts):
        view["byteOffset"], view["byteLength"] = len(packed), len(part)
        packed += part + b"\0" * (-len(part) % 4)
    gltf["buffers"][0]["byteLength"] = len(packed)
    head = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode()
    head += b" " * (-len(head) % 4)
    path.write_bytes(
        struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(packed))
        + struct.pack("<I4s", len(head), b"JSON") + head
        + struct.pack("<I4s", len(packed), b"BIN\0") + packed
    )
    print(f"{path.name}: {len(raw) // 1024} KB -> {path.stat().st_size // 1024} KB")


for name in sys.argv[1:]:
    shrink(MODELS / f"{name}.glb")
