import argparse
import sys
from contextlib import ExitStack
from pathlib import Path


SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from image_common import (
    MODEL_NAME,
    build_client,
    emit_artifact_marker,
    read_png_metadata,
    save_first_image,
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Edit one or more PNG images with a PNG mask and save the result as a PNG file."
    )
    parser.add_argument("--prompt", required=True, help="Prompt describing the masked edit.")
    parser.add_argument(
        "--image",
        action="append",
        required=True,
        help="Source PNG image path. Repeat this flag for multiple input images.",
    )
    parser.add_argument("--mask", required=True, help="PNG mask path with alpha channel.")
    parser.add_argument(
        "--out", "--output", dest="out", required=True, help="Output PNG path."
    )
    return parser.parse_args()


def validate_inputs(image_paths: list[Path], mask_path: Path) -> None:
    for image_path in image_paths:
        if not image_path.exists():
            raise FileNotFoundError(f"Source image not found: {image_path}")
    if not mask_path.exists():
        raise FileNotFoundError(f"Mask image not found: {mask_path}")

    first_width, first_height, _ = read_png_metadata(image_paths[0])
    mask_width, mask_height, mask_has_alpha = read_png_metadata(mask_path)

    if (first_width, first_height) != (mask_width, mask_height):
        raise ValueError(
            "First source image and mask must have identical dimensions: "
            f"{image_paths[0]} is {first_width}x{first_height}, "
            f"{mask_path} is {mask_width}x{mask_height}"
        )

    if not mask_has_alpha:
        raise ValueError(f"Mask PNG must include an alpha channel: {mask_path}")


def main() -> int:
    args = parse_args()
    image_paths = [Path(p) for p in args.image]
    mask_path = Path(args.mask)
    out_path = Path(args.out)

    validate_inputs(image_paths, mask_path)

    client = build_client()
    with ExitStack() as stack:
        images = [stack.enter_context(p.open("rb")) for p in image_paths]
        mask_file = stack.enter_context(mask_path.open("rb"))
        response = client.images.edit(
            model=MODEL_NAME,
            image=images,
            mask=mask_file,
            prompt=args.prompt,
        )

    save_first_image(response, out_path)
    print(f"Saved image to {out_path}")
    emit_artifact_marker(out_path, "mask_edit")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
