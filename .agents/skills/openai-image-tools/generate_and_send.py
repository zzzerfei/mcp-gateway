import argparse
import shutil
import subprocess
import sys
from contextlib import ExitStack
from pathlib import Path


SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from image_common import DEFAULT_SIZE, MODEL_NAME, build_client, save_first_image


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate or edit an image, then send it back to the active cc-connect session."
    )
    subparsers = parser.add_subparsers(dest="mode", required=True)

    generate = subparsers.add_parser("generate", help="Generate a new image from text.")
    generate.add_argument("--prompt", required=True, help="Prompt for image generation.")
    generate.add_argument("--out", required=True, help="Output PNG path.")
    generate.add_argument(
        "--size",
        default=DEFAULT_SIZE,
        help=f"Output size for generation. Default: {DEFAULT_SIZE}.",
    )
    generate.add_argument(
        "--skip-send",
        action="store_true",
        help="Save the image locally but skip cc-connect send.",
    )

    edit = subparsers.add_parser("edit", help="Edit one or more reference images.")
    edit.add_argument("--prompt", required=True, help="Prompt for image editing.")
    edit.add_argument("--out", required=True, help="Output PNG path.")
    edit.add_argument(
        "--image",
        action="append",
        required=True,
        help="Reference image path. Repeat this flag for multiple input images.",
    )
    edit.add_argument(
        "--skip-send",
        action="store_true",
        help="Save the image locally but skip cc-connect send.",
    )

    return parser.parse_args()


def resolve_cc_connect_binary() -> str:
    binary = shutil.which("cc-connect")
    if binary:
        return binary

    fallback = SCRIPT_DIR.parents[3] / "cc-connect" / "cc-connect"
    if fallback.exists():
        return str(fallback)

    raise RuntimeError("cc-connect binary not found; cannot auto-send the image")


def send_image(out_path: Path) -> None:
    binary = resolve_cc_connect_binary()
    subprocess.run([binary, "send", "--image", str(out_path.resolve())], check=True)


def generate_image(prompt: str, out_path: Path, size: str) -> None:
    client = build_client()
    response = client.images.generate(
        model=MODEL_NAME,
        prompt=prompt,
        n=1,
        size=size,
    )
    save_first_image(response, out_path)


def edit_image(prompt: str, out_path: Path, image_paths: list[str]) -> None:
    resolved_paths = [Path(value) for value in image_paths]
    for image_path in resolved_paths:
        if not image_path.exists():
            raise FileNotFoundError(f"Reference image not found: {image_path}")

    client = build_client()
    with ExitStack() as stack:
        images = [stack.enter_context(image_path.open("rb")) for image_path in resolved_paths]
        response = client.images.edit(
            model=MODEL_NAME,
            image=images,
            prompt=prompt,
        )

    save_first_image(response, out_path)


def main() -> int:
    args = parse_args()
    out_path = Path(args.out)

    if args.mode == "generate":
        generate_image(args.prompt, out_path, args.size)
    elif args.mode == "edit":
        edit_image(args.prompt, out_path, args.image)
    else:
        raise RuntimeError(f"Unsupported mode: {args.mode}")

    print(f"Saved image to {out_path}")

    if not args.skip_send:
        send_image(out_path)
        print(f"Sent image via cc-connect from {out_path}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
