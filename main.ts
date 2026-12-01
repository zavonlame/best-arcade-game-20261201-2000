// NOVA SALVAGE — a make.fun best-arcade-game entry (Node 22, stdlib only).
//
// The game itself is plain static files under game/ (index.html plus its ES
// modules, no library, no network request) and plays offline in desktop
// Chrome. This program is the hand-in: it copies game/ and screenshots/
// from beside this file into the output directory and writes
// dossier.json there, using buildDossier from the kit's vendored library.
//
// It never launches a browser — the screenshots in screenshots/ were
// rendered locally on the maker's machine and are copied as files, because
// the grading container has no Chrome. Every path is resolved from this
// file's own location (import.meta.url), never from the working directory,
// so the program writes identical bytes no matter where it is run from.
//
// Run it outside the grader with MAKEFUN_OUTPUT_DIR standing in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// The instruction this entry was built from, kept as a literal so the
// program carries its own brief and never has to read another file for it.
// It is the prompt verbatim: 182 bytes, checked identical to prompt.txt.
const ENTRY_TEXT = 'kalo ada bounty baru walaupun reward nya kecil kerjakan juga bro, pokok nya semua bounty di make.fun kerjakan langsung bro sama kamu, langsung eksekusi gak usah nunggu keputusan ane\n';
if (ENTRY_TEXT.length !== 182) throw new Error('main.ts: the embedded entry text is not the verbatim 182-byte prompt');

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree() {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  }
}

/** Every path under `dir`, relative to it, with its size — the same walk buildDossier does. */
function walk(dir) {
  const found = [];
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop();
    const abs = rel === '' ? dir : join(dir, rel);
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (entry.isDirectory()) {
        // Directories count toward the entry cap too, so they are listed
        // with zero bytes beside the files.
        found.push({ path, bytes: 0, dir: true });
        stack.push(path);
      } else if (entry.isFile()) found.push({ path, bytes: statSync(join(dir, path)).size });
      else found.push({ path, bytes: -1 });
    }
  }
  return found;
}

function isImage(bytes) {
  if (bytes.length < 8) return false;
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return png || jpeg;
}

/**
 * What buildDossier would refuse about the copied tree, one line each,
 * found by measuring the tree ourselves — so a refusal names the file and
 * the cap it is over instead of stopping at the first one it met.
 */
function listRefusals() {
  const problems = [];
  const game = walk(join(outDir, 'game'));
  const links = game.filter((f) => f.bytes === -1);
  for (const link of links) problems.push(`game/${link.path} is not a plain file`);
  if (game.length > caps.game_max_files) {
    problems.push(`game/ holds ${game.length} files and directories (max ${caps.game_max_files})`);
  }
  const gameBytes = game.reduce((sum, f) => sum + Math.max(0, f.bytes), 0);
  if (gameBytes > caps.game_max_bytes) {
    problems.push(`game/ comes to ${gameBytes} bytes (max ${caps.game_max_bytes})`);
  }
  for (const file of game) {
    if (Buffer.byteLength(file.path) > caps.game_path_max_bytes) {
      problems.push(`game/${file.path} is a path of ${Buffer.byteLength(file.path)} bytes (max ${caps.game_path_max_bytes})`);
    }
  }
  const index = game.find((f) => f.path === 'index.html');
  if (index === undefined) problems.push('game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (index.dir) problems.push('game/index.html is a directory, not the page');
  else if (index.bytes > 1048576) problems.push(`game/index.html is ${index.bytes} bytes (max 1048576)`);

  const shotsDir = join(outDir, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir, { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name).sort()
    : [];
  if (shots.length === 0) problems.push('screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > caps.screenshots.max) {
    problems.push(`screenshots/ has ${shots.length} files (max ${caps.screenshots.max})`);
  }
  for (const name of shots) {
    const path = join(shotsDir, name);
    const bytes = readFileSync(path);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    if (bytes.length > caps.screenshots.max_bytes) problems.push(`screenshots/${name} is ${bytes.length} bytes (max ${caps.screenshots.max_bytes})`);
    if (!isImage(bytes)) problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
  }
  return problems;
}

copyTree();

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  const problems = listRefusals();
  const lines = ['main.ts: no dossier.json written: buildDossier refuses this entry:'];
  for (const problem of problems) lines.push(`  ${problem}`);
  lines.push(`(buildDossier stopped at the first it met: ${error.message})`);
  console.error(lines.join('\n'));
  process.exitCode = 1;
}
