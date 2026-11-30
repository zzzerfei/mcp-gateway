import argparse
import sys
from contextlib import ExitStack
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
        description="Edit one or more reference images and save the result as a PNG file."
    )
    parser.add_argument("--prompt", required=True, help="Prompt for image editing.")
    parser.add_argument(
        "--out", "--output", dest="out", required=True, help="Output PNG path."
    )
    parser.add_argument(
        "--image",
        action="append",
        required=True,
        help="Reference image path. Repeat this flag for multiple input images.",
    )
    parser.add_argument(
        "--size",
        default=DEFAULT_SIZE,
        help=f"Output size for the edited image. Default: {DEFAULT_SIZE}.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    out_path = Path(args.out)
    image_paths = [Path(value) for value in args.image]

    for image_path in image_paths:
        if not image_path.exists():
            raise FileNotFoundError(f"Reference image not found: {image_path}")

    client = build_client()
    with ExitStack() as stack:
        images = [stack.enter_context(image_path.open("rb")) for image_path in image_paths]
        response = client.images.edit(
            model=MODEL_NAME,
            image=images,
            prompt=args.prompt,
            size=args.size,
        )

    save_first_image(response, out_path)
    print(f"Saved image to {out_path}")
    emit_artifact_marker(out_path, "edit")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
