#!/usr/bin/env -S node --import tsx
/**
 * Command-line dithering tool. Reuses the same algorithm implementations as the web app.
 *
 * Usage:
 *   node --import tsx scripts/dither-cli.ts <input> [options]
 *
 * Options:
 *   -o, --output <path>       Output file path (default: <input>-dithered.png)
 *   -a, --algo <id|slug>      Algorithm id or slug, e.g. 1 or floyd-steinberg (default: 1)
 *   -t, --threshold <0-255>   Threshold (default: 128)
 *   -p, --palette <id>        Palette id, e.g. gb, pico8, db16 (see --list-palettes)
 *   --invert                  Invert output
 *   --serpentine               Use serpentine (boustrophedon) scanning where supported
 *   -r, --resolution <px>     Max working dimension before nearest-neighbor upscale back to original size
 *   --list                    List available algorithms and exit
 *   --list-palettes           List available palettes and exit
 *   -h, --help                Show this help and exit
 */

import { createCanvas, loadImage } from '@napi-rs/canvas';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

import { algorithms, findAlgorithm } from '../src/utils/algorithms/index.ts';
import { getAlgorithmIdFromSlug } from '../src/utils/algorithmSlug.ts';
import { predefinedPalettes, findPalette } from '../src/utils/palettes.ts';

interface Options {
  input: string;
  output?: string;
  algo: string;
  threshold: number;
  invert: boolean;
  serpentine: boolean;
  palette?: string;
  resolution?: number;
}

function printHelp(): void {
  console.log(`Dithering Studio CLI

Usage:
  node --import tsx scripts/dither-cli.ts <input> [options]

Options:
  -o, --output <path>       Output file path (default: <input>-dithered.png)
  -a, --algo <id|slug>      Algorithm id or slug, e.g. 1 or floyd-steinberg (default: 1)
  -t, --threshold <0-255>   Threshold (default: 128)
  -p, --palette <id>        Palette id, e.g. gb, pico8, db16 (see --list-palettes)
  --invert                  Invert output
  --serpentine              Use serpentine (boustrophedon) scanning where supported
  -r, --resolution <px>     Max working dimension before nearest-neighbor upscale back to original size
  --list                    List available algorithms and exit
  --list-palettes           List available palettes and exit
  -h, --help                Show this help and exit`);
}

function listAlgorithms(): void {
  console.log('Available algorithms:');
  for (const a of algorithms) {
    console.log(`  ${String(a.id).padStart(2)}  ${a.name}`);
  }
}

function listPalettes(): void {
  console.log('Available palettes:');
  for (const p of predefinedPalettes) {
    console.log(`  ${p.id.padEnd(8)} ${p.name}`);
  }
}

function parseArgs(argv: string[]): Options | null {
  if (argv.includes('-h') || argv.includes('--help')) {
    printHelp();
    return null;
  }
  if (argv.includes('--list')) {
    listAlgorithms();
    return null;
  }
  if (argv.includes('--list-palettes')) {
    listPalettes();
    return null;
  }

  let input: string | undefined;
  let output: string | undefined;
  let algo = '1';
  let threshold = 128;
  let invert = false;
  let serpentine = false;
  let palette: string | undefined;
  let resolution: number | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case '-o':
      case '--output':
        output = argv[++i];
        break;
      case '-a':
      case '--algo':
        algo = argv[++i];
        break;
      case '-t':
      case '--threshold':
        threshold = Number(argv[++i]);
        break;
      case '-p':
      case '--palette':
        palette = argv[++i];
        break;
      case '--invert':
        invert = true;
        break;
      case '--serpentine':
        serpentine = true;
        break;
      case '-r':
      case '--resolution':
        resolution = Number(argv[++i]);
        break;
      default:
        if (!arg.startsWith('-') && !input) input = arg;
        else throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!input) throw new Error('Missing required <input> image path. Use --help for usage.');
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 255) throw new Error('--threshold must be a number between 0 and 255');
  if (resolution !== undefined && (!Number.isFinite(resolution) || resolution <= 0)) throw new Error('--resolution must be a positive number');

  return { input, output, algo, threshold, invert, serpentine, palette, resolution };
}

function resolveAlgorithmId(algo: string) {
  const asNumber = Number(algo);
  if (Number.isFinite(asNumber)) {
    const found = findAlgorithm(asNumber);
    if (found) return found;
    throw new Error(`No algorithm with id ${asNumber}. Use --list to see available algorithms.`);
  }
  const id = getAlgorithmIdFromSlug(algo);
  if (id === undefined) throw new Error(`Unknown algorithm "${algo}". Use --list to see available algorithms.`);
  const found = findAlgorithm(id);
  if (!found) throw new Error(`Unknown algorithm "${algo}". Use --list to see available algorithms.`);
  return found;
}

function resolvePalette(paletteId: string | undefined) {
  if (!paletteId) return undefined;
  const p = findPalette(paletteId);
  if (!p) throw new Error(`Unknown palette "${paletteId}". Use --list-palettes to see available palettes.`);
  return p.colors;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!options) return;

  const algorithm = resolveAlgorithmId(options.algo);
  if (algorithm.id === 25) {
    throw new Error('ASCII Mosaic is not supported by the CLI (it relies on a browser-only canvas measurement path).');
  }
  const palette = resolvePalette(options.palette);

  const image = await loadImage(options.input);
  const originalWidth = image.width;
  const originalHeight = image.height;

  const maxDim = Math.max(originalWidth, originalHeight);
  const scale = options.resolution ? Math.min(1, Math.max(16, options.resolution) / maxDim) : 1;
  const workingWidth = Math.max(1, Math.round(originalWidth * scale));
  const workingHeight = Math.max(1, Math.round(originalHeight * scale));

  const workingCanvas = createCanvas(workingWidth, workingHeight);
  const workingCtx = workingCanvas.getContext('2d');
  workingCtx.drawImage(image, 0, 0, workingWidth, workingHeight);
  const imageData = workingCtx.getImageData(0, 0, workingWidth, workingHeight);

  const result = algorithm.run({
    srcData: imageData.data as unknown as Uint8ClampedArray,
    width: workingWidth,
    height: workingHeight,
    params: {
      pattern: algorithm.id,
      threshold: options.threshold,
      invert: options.invert,
      serpentine: options.serpentine,
      isErrorDiffusion: algorithm.category === 'Error Diffusion',
      palette
    }
  });

  const outData = result instanceof Uint8ClampedArray ? result : (result as ImageData).data;
  const ditheredImageData = workingCtx.createImageData(workingWidth, workingHeight);
  ditheredImageData.data.set(outData);
  workingCtx.putImageData(ditheredImageData, 0, 0);

  let finalCanvas = workingCanvas;
  if (workingWidth !== originalWidth || workingHeight !== originalHeight) {
    finalCanvas = createCanvas(originalWidth, originalHeight);
    const finalCtx = finalCanvas.getContext('2d');
    finalCtx.imageSmoothingEnabled = false;
    finalCtx.drawImage(workingCanvas, 0, 0, originalWidth, originalHeight);
  }

  const outputPath = options.output ?? defaultOutputPath(options.input);
  const buffer = await encodeCanvas(finalCanvas, outputPath);
  await writeFile(outputPath, buffer);

  console.log(`Dithered "${options.input}" with ${algorithm.name} -> "${outputPath}"`);
}

function defaultOutputPath(input: string): string {
  const ext = path.extname(input) || '.png';
  const base = input.slice(0, -ext.length || undefined);
  return `${base}-dithered${ext}`;
}

async function encodeCanvas(canvas: ReturnType<typeof createCanvas>, outputPath: string): Promise<Buffer> {
  const ext = path.extname(outputPath).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return canvas.encode('jpeg');
  if (ext === '.webp') return canvas.encode('webp');
  return canvas.encode('png');
}

main().catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : err}`);
  process.exitCode = 1;
});
