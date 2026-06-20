# `dither-cli.ts`

Command-line dithering tool. It reuses the exact same algorithm implementations the web app uses (`src/utils/algorithms/*`), so output matches what you'd get in the browser at [ditheringstudio.com](https://ditheringstudio.com/). Image decoding/encoding is done with [`@napi-rs/canvas`](https://github.com/Brooooooklyn/canvas), which implements the same Canvas API (`drawImage`, `getImageData`, `putImageData`) the app already relies on.

The script is plain TypeScript run through [`tsx`](https://github.com/privatenumber/tsx) — no build step required.

## Requirements

```bash
npm install
```

This installs `@napi-rs/canvas` (image decode/encode) and `tsx` (lets Node run the `.ts` file directly) as part of the project's normal dependencies.

## Running it

```bash
node --import tsx scripts/dither-cli.ts <input> [options]
```

`<input>` is a path to an image file (PNG, JPEG, WEBP, etc. — anything `@napi-rs/canvas` can decode). If no `-o/--output` is given, the result is written next to the input as `<input>-dithered<ext>`.

## Options

| Flag | Does | Example |
| --- | --- | --- |
| `-o, --output <path>` | Where to write the dithered image. Format is picked from the extension (`.png`, `.jpg`/`.jpeg`, `.webp`). | `-o out/photo-dithered.webp` |
| `-a, --algo <id\|slug>` | Which dithering algorithm to run, by numeric id or slug. Defaults to `1` (Floyd–Steinberg). Run `--list` to see all ids/slugs. | `-a floyd-steinberg` or `-a 1` |
| `-t, --threshold <0-255>` | Threshold used by the algorithm to decide black vs. white (or, with `--palette`, biases which palette color is picked). Defaults to `128`. | `-t 96` |
| `-p, --palette <id>` | Map output to a built-in color palette instead of black/white. Run `--list-palettes` to see all ids. | `-p gb` |
| `--invert` | Invert the result (black ↔ white, or invert source tone before palette mapping). | `--invert` |
| `--serpentine` | Use serpentine (boustrophedon / alternating left-right) scanning instead of a fixed left-to-right scan, where the algorithm supports it. Reduces directional artifacts in error-diffusion algorithms. | `--serpentine` |
| `-r, --resolution <px>` | Process at a reduced working resolution (max dimension in pixels), then upscale back to the original size with nearest-neighbor interpolation. Produces the "chunky pixel" look at full resolution. Omit to process at full resolution. | `-r 128` |
| `--list` | Print all available algorithms (id + name) and exit. | `--list` |
| `--list-palettes` | Print all available palettes (id + name) and exit. | `--list-palettes` |
| `-h, --help` | Print usage and exit. | `--help` |

## Examples

Basic Floyd–Steinberg dither, default settings, output written to `photo-dithered.png`:

```bash
node --import tsx scripts/dither-cli.ts photo.png
```

Pick an algorithm by slug, custom threshold, explicit output path:

```bash
node --import tsx scripts/dither-cli.ts photo.jpg -a atkinson -t 110 -o out/atkinson.png
```

Same, picking the algorithm by numeric id instead of slug (id `5` = Stucki):

```bash
node --import tsx scripts/dither-cli.ts photo.jpg -a 5 -o out/stucki.png
```

Bayer ordered dithering with serpentine scanning and inverted output:

```bash
node --import tsx scripts/dither-cli.ts photo.png -a bayer-8x8 --serpentine --invert -o out/bayer8-inverted.png
```

Map to a Game Boy 4-color palette:

```bash
node --import tsx scripts/dither-cli.ts photo.png -a floyd-steinberg -p gb -o out/gameboy.png
```

PICO-8 palette with Bayer 4×4 ordered dithering:

```bash
node --import tsx scripts/dither-cli.ts photo.png -a bayer-4x4 -p pico8 -o out/pico8.png
```

Chunky low-res look: process at a 64px working resolution, then upscale to the original size with hard pixel edges:

```bash
node --import tsx scripts/dither-cli.ts photo.png -a 1 -r 64 -o out/chunky.png
```

Export as WEBP instead of PNG (format is inferred from the output extension):

```bash
node --import tsx scripts/dither-cli.ts photo.png -a stucki -o out/stucki.webp
```

List every algorithm id/slug, then every palette id:

```bash
node --import tsx scripts/dither-cli.ts --list
node --import tsx scripts/dither-cli.ts --list-palettes
```

## Available algorithms

Run `--list` for the live list; as of writing:

| Id | Slug | Name |
| --- | --- | --- |
| 1 | `floyd-steinberg` | Floyd–Steinberg |
| 19 | `false-floyd-steinberg` | False Floyd–Steinberg |
| 3 | `atkinson` | Atkinson |
| 12 | `sierra-lite` | Sierra Lite |
| 4 | `burkes` | Burkes |
| 5 | `stucki` | Stucki |
| 6 | `sierra` | Sierra |
| 7 | `jarvis-judice-ninke` | Jarvis–Judice–Ninke |
| 13 | `two-row-sierra` | Two-Row Sierra |
| 14 | `stevenson-arce` | Stevenson–Arce |
| 18 | `ostromoukhov` | Ostromoukhov |
| 21 | `adaptive-fs-3x3` | Adaptive FS 3×3 |
| 22 | `adaptive-fs-7x7` | Adaptive FS 7×7 |
| 23 | `sierra-2-4a` | Sierra 2-4A |
| 26 | `custom-kernel` | Custom Kernel |
| 27 | `riemersma` | Riemersma |
| 16 | `bayer-2x2` | Bayer 2×2 |
| 2 | `bayer-4x4` | Bayer 4×4 |
| 8 | `bayer-8x8` | Bayer 8×8 |
| 20 | `bayer-16x16` | Bayer 16×16 |
| 24 | `bayer-32x32` | Bayer 32×32 |
| 17 | `blue-noise-64x64` | Blue Noise 64×64 |
| 15 | `binary-threshold` | Binary Threshold |
| 9 | `halftone` | Halftone |
| 10 | `random-threshold` | Random Threshold |
| 11 | `dot-diffusion-simple` | Dot Diffusion (Simple) |
| 28 | `posterize` | Posterize |
| 29 | `woodcut` | Woodcut |
| 30 | `stipple` | Stipple |

`25` (`ascii-mosaic`) exists in the web app but is **not supported** by the CLI — it depends on a browser-only canvas text-measurement path. Passing `-a ascii-mosaic` or `-a 25` exits with an error.

## Available palettes

Run `--list-palettes` for the live list; includes `gb` (Game Boy), `nes`, `pico8`, `db16`/`db32` (DawnBringer), `cga16`, `ega16`, `solarized`, `gray4`/`gray8`, `c64`, `websafe16`, `amiga32`, `msx`, `zx_spectrum`, `atari_st`, `apple2`, and a few stylized sets (`impressionist`, `art_deco`, `synthwave`, `vaporwave`, `bauhaus`).

## Internal functions (for contributors)

These aren't part of the CLI surface, but document how the script is wired up if you're modifying it:

| Function | Does |
| --- | --- |
| `parseArgs(argv)` | Parses `process.argv`, handles `--help`/`--list`/`--list-palettes` short-circuits, validates `--threshold`/`--resolution`, returns an `Options` object (or `null` if a short-circuit flag printed something and the program should exit). |
| `resolveAlgorithmId(algo)` | Resolves the `-a/--algo` value (numeric id or slug string) to an `AlgorithmMeta` via `findAlgorithm`/`getAlgorithmIdFromSlug`. Throws with a helpful message if not found. |
| `resolvePalette(paletteId)` | Resolves the `-p/--palette` value to an array of `[r,g,b]` colors via `findPalette`. Returns `undefined` if no palette was requested. |
| `defaultOutputPath(input)` | Builds the default `<input>-dithered<ext>` output path when `-o/--output` isn't given. |
| `encodeCanvas(canvas, outputPath)` | Picks the encoding format (`png`/`jpeg`/`webp`) from the output path's extension and returns the encoded `Buffer`. |
| `listAlgorithms()` / `listPalettes()` | Print the `--list` / `--list-palettes` output. |
| `printHelp()` | Prints `--help` usage text. |
| `main()` | Orchestrates the whole run: parse args → resolve algorithm/palette → load image → downscale to working resolution (if `-r` given) → run the algorithm → upscale back to original size with nearest-neighbor → encode → write file. |
