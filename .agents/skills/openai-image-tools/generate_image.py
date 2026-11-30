import argparse
import sys
from pathlib import Path


SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from image_common import (
    DEFAULT_SIZE,
    MODEL_NAME,
    build_client,
    emit_artifact_marker,
    save_first_image,
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate an image and save it as a PNG file."
    )
    parser.add_argument("--prompt", required=True, help="Prompt for image generation.")
    parser.add_argument(
        "--out", "--output", dest="out", required=True, help="Output PNG path."
    )
    parser.add_argument(
        "--size",
        default=DEFAULT_SIZE,
        help=f"Output size for generation. Default: {DEFAULT_SIZE}.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    out_path = Path(args.out)
    client = build_client()
    response = client.images.generate(
        model=MODEL_NAME,
        prompt=args.prompt,
        n=1,
        size=args.size,
    )
    save_first_image(response, out_path)
    print(f"Saved image to {out_path}")
    emit_artifact_marker(out_path, "generate")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
