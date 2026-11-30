---
name: openai-image-tools
description: Use when the user wants to generate a brand-new image from text, or to create a new image from one or more existing reference images while preserving key visual elements, product items, character traits, materials, or composition cues. Also covers mask-based localized edits (inpainting) and painting a mask from a source image.
---

# OpenAI Image Tools

Use the scripts in this skill folder for image generation and editing work.

The scripts live alongside this `SKILL.md`. Reference them with the variable
`SKILL_DIR=".agents/skills/openai-image-tools"` (relative to the project root) and run
them with `python3`.

## When To Use Which Script

Use `generate_image.py` when:
- The user wants a brand-new image from a text prompt.
- There are no input images to preserve or transform.
- The request is an initial concept render, first-pass mockup, or a fresh standalone scene.

Use `edit_image.py` when:
- The user provides one or more existing images.
- The goal is to keep important visual elements from those images while producing a new result.
- The request is to restage, recombine, extend, or reinterpret supplied images into a different scene or composition.
- The user wants "based on this image", "using these references", "keep the product/character/materials", or similar.

Use `mask_edit_image.py` when:
- The user provides one or more source images and one mask image.
- The goal is to precisely edit only the masked region while preserving the rest of the image.
- The request mentions inpainting, mask editing, localized changes, or fine-grained retouching.
- Multiple reference images can be supplied alongside the mask to guide the edit (e.g., replace a region using a style from another image).

Use `mask_painter.html` when:
- The user needs to create a mask from a source image by painting directly on it.
- The request mentions brushing, manually marking an edit region, or exporting/copying a mask PNG.
- The fastest path is a local visual tool rather than image preprocessing code.

Default rule:
- No input images: use `generate_image.py`.
- One or more input images that materially guide the result: use `edit_image.py`.

## Environment

Before running any script, make sure these environment variables exist:
- `OPENAI_API_KEY`
- `OPENAI_BASE_URL`

For convenience, set the skill directory once per shell:

```bash
SKILL_DIR=".agents/skills/openai-image-tools"
```

## Commands

Generate a new image:

```bash
python3 "$SKILL_DIR/generate_image.py" \
  --prompt "A cute baby sea otter" \
  --out outputs/sea-otter.png
```

Generate a new image at a specific size:

```bash
python3 "$SKILL_DIR/generate_image.py" \
  --prompt "A cinematic cabin suspended over a cloud ocean at sunrise" \
  --size 1536x1024 \
  --out outputs/cabin.png
```

Edit from one reference image:

```bash
python3 "$SKILL_DIR/edit_image.py" \
  --prompt "Turn this product photo into a warm editorial bathroom scene while preserving the bottle design" \
  --image lotion.png \
  --out outputs/lotion-scene.png
```

Edit from multiple reference images:

```bash
python3 "$SKILL_DIR/edit_image.py" \
  --prompt "Create a photorealistic gift basket on a white background containing all supplied products, labeled Relax & Unwind" \
  --image body-lotion.png \
  --image bath-bomb.png \
  --image incense-kit.png \
  --image soap.png \
  --out outputs/gift-basket.png
```

Edit with a mask:

```bash
python3 "$SKILL_DIR/mask_edit_image.py" \
  --prompt "Replace the masked area with a red ceramic vase" \
  --image room.png \
  --mask room-mask.png \
  --out outputs/room-edited.png
```

Edit with a mask and multiple reference images:

```bash
python3 "$SKILL_DIR/mask_edit_image.py" \
  --prompt "Replace the wine cabinet in the second image with the wine cabinet from the masked area of the first image" \
  --image source-room.png \
  --image target-room.png \
  --mask source-room-mask.png \
  --out outputs/result.png
```

Create a mask by painting over the source image:

```bash
open "$SKILL_DIR/mask_painter.html"
```

Then:
- Upload the source image.
- Paint the region that should be editable.
- Use `Copy Mask` or `Download Mask`.
- Pass the exported PNG to `mask_edit_image.py` as `--mask`.

## Operating Notes

- **Always** output generated images under `outputs/` relative to the current working directory (the user's project root), even when the user does not specify an `--out` path. This is the default and mandatory output location.
- Create the output folder automatically before writing the file using `mkdir -p outputs`.
- When constructing the `--out` argument, always include the full path: `--out outputs/filename.png`.
- Only use a different `--out` path when the user explicitly specifies one. Do not overwrite the source image unless the user explicitly asks for that.
- For `edit_image.py`, verify every `--image` path exists before running.
- For `mask_edit_image.py`, verify all source images and the mask exist, are PNG files, the first source image and mask have the same dimensions, and the mask PNG includes an alpha channel.
- When the request mentions preserving products, identity, silhouette, materials, packaging, or other concrete source traits, prefer `edit_image.py`.
- When the request is ambiguous but includes source images, prefer `edit_image.py` because it preserves more user intent.
