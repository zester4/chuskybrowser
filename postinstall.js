#!/usr/bin/env node
// Download Camoufox at installation time without spawning a shell or `npx`.
// Failures are warnings so restricted plugin-install environments can still
// install the JavaScript package and fetch the browser later.

import { accessSync, constants, existsSync, statSync } from 'node:fs';
import { platform } from 'node:os';
import { pathToFileURL } from 'node:url';
import { INSTALL_DIR } from 'camoufox';
import {
  BUNDLED_CAMOUFOX_RELEASE,
  downloadBundledCamoufox,
  downloadFingerprintModel,
  isBundledCamoufoxInstalled,
} from './lib/camoufox-download.js';

const EXTERNAL_EXECUTABLE_ENV_VARS = [
  'CAMOUFOX_EXECUTABLE',
  'CAMOUFOX_EXECUTABLE_PATH',
  'CHUSKY_EXECUTABLE_PATH',
];

function warn(message) {
  process.stderr.write(`[chuskybrowser] postinstall warning: ${message}\n`);
}

function fail(message) {
  warn(message);
  warn('The chuskybrowser engine may not have been downloaded.');
  warn('Run `npm run fetch-bin` manually before starting the server.');
  process.exit(0);
}

export function externalExecutableFromEnv(env = process.env) {
  for (const name of EXTERNAL_EXECUTABLE_ENV_VARS) {
    const value = (env[name] || '').trim();
    if (value) return { name, value };
  }
  return null;
}

function assertExternalExecutable(path) {
  if (!existsSync(path)) fail(`external browser engine executable does not exist: ${path}`);
  const stat = statSync(path);
  if (!stat.isFile()) fail(`external browser engine executable is not a file: ${path}`);
  if (platform() !== 'win32') {
    try {
      accessSync(path, constants.X_OK);
    } catch {
      fail(`external browser engine executable is not executable: ${path}`);
    }
  }
}

export async function main() {
  if (process.env.CHUSKY_SKIP_DOWNLOAD === '1' || process.env.CHUSKY_SKIP_DOWNLOAD === 'true') {
    process.stderr.write('[chuskybrowser] postinstall: skipping binary download (CHUSKY_SKIP_DOWNLOAD=1)\n');
    return;
  }

  const externalExecutable = externalExecutableFromEnv();
  if (externalExecutable) {
    assertExternalExecutable(externalExecutable.value);
    process.stdout.write(
      `[chuskybrowser] postinstall: ${externalExecutable.name} is set; skipping bundled engine download.\n`
    );
    return;
  }

  if (isBundledCamoufoxInstalled()) {
    process.stdout.write('[chuskybrowser] postinstall: Camoufox binary already cached.\n');
    try {
      await downloadFingerprintModel();
    } catch (error) {
      warn(`failed to download the fingerprint model: ${error instanceof Error ? error.message : String(error)}`);
      warn('  Manual fix: npm run fetch-bin');
    }
    return;
  }

  try {
    await downloadBundledCamoufox();
  } catch (error) {
    fail(`failed to download the chuskybrowser engine: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!isBundledCamoufoxInstalled()) {
    warn('Camoufox cache not populated after fetch.');
    warn(`  Expected Camoufox ${BUNDLED_CAMOUFOX_RELEASE} under: ${INSTALL_DIR}`);
    warn('  Manual fix: npm run fetch-bin');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => process.exit(0));
}
