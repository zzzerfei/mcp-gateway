import base64
import json
import os
import struct
from pathlib import Path

from openai import OpenAI


MODEL_NAME = "openai/gpt-image-2"
DEFAULT_SIZE = "1024x1024"


def build_client() -> OpenAI:
    api_key = os.environ.get("OPENAI_API_KEY")
    base_url = os.environ.get("OPENAI_BASE_URL")

    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not set")
    if not base_url:
        raise RuntimeError("OPENAI_BASE_URL is not set")

    return OpenAI(api_key=api_key, base_url=base_url)


def save_image(image_b64: str, out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(base64.b64decode(image_b64))


def save_first_image(response: object, out_path: Path) -> None:
    data = getattr(response, "data", None)
    if not data:
        raise RuntimeError("Image API returned no image data")

    image_b64 = getattr(data[0], "b64_json", None)
    if not image_b64:
        raise RuntimeError("Image API response is missing b64_json")

    save_image(image_b64, out_path)


def emit_artifact_marker(out_path: Path, operation: str) -> None:
    try:
        marker_path = out_path.relative_to(Path.cwd())
    except ValueError:
        marker_path = out_path

    print(
        "DREAMROOM_ARTIFACT "
        + json.dumps(
            {
                "path": marker_path.as_posix(),
                "role": "result",
                "operation": operation,
            }
        )
    )


PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
PNG_ALPHA_COLOR_TYPES = {4, 6}


def read_png_metadata(path: Path) -> tuple[int, int, bool]:
    with path.open("rb") as handle:
        signature = handle.read(8)
        if signature != PNG_SIGNATURE:
            raise ValueError(f"Expected a PNG file: {path}")

        chunk_length = handle.read(4)
        chunk_type = handle.read(4)
        if len(chunk_length) != 4 or len(chunk_type) != 4:
            raise ValueError(f"PNG header is incomplete: {path}")

        if chunk_type != b"IHDR":
            raise ValueError(f"PNG is missing IHDR chunk: {path}")

        ihdr_size = struct.unpack(">I", chunk_length)[0]
        if ihdr_size != 13:
            raise ValueError(f"Unexpected IHDR chunk size in {path}: {ihdr_size}")

        ihdr_data = handle.read(13)
        if len(ihdr_data) != 13:
            raise ValueError(f"PNG IHDR data is incomplete: {path}")

    width, height, _, color_type, _, _, _ = struct.unpack(">IIBBBBB", ihdr_data)
    has_alpha = color_type in PNG_ALPHA_COLOR_TYPES
    return width, height, has_alpha
