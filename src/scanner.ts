import { lstat, readdir } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";
import type { Dirent } from "node:fs";
import type { ScanEntry, ScanOptions, ScanProgress, ScanReport, ScanWarning } from "./types.js";

const DEFAULT_LARGEST_LIMIT = 20;

function isHidden(path: string): boolean {
  return basename(path).startsWith(".");
}

function entryFromStats(path: string, stats: Awaited<ReturnType<typeof lstat>>): ScanEntry {
  const kind = stats.isFile() ? "file" : stats.isDirectory() ? "directory" : stats.isSymbolicLink() ? "symlink" : "other";
  return {
    path,
    kind,
    sizeBytes: stats.isFile() ? Number(stats.size) : 0,
    modifiedAt: stats.mtime,
    createdAt: stats.birthtime,
    accessedAt: stats.atime,
    extension: stats.isFile() ? extname(path).toLowerCase() || undefined : undefined,
    hidden: isHidden(path),
  };
}

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("The scan was aborted.", "AbortError");
}

export async function scan(options: ScanOptions): Promise<ScanReport> {
  if (!options.roots?.length) throw new TypeError("scan() requires at least one root.");
  const startedAt = performance.now();
  const warnings: ScanWarning[] = [];
  const entries: ScanEntry[] = [];
  const visitedDirectories = new Set<string>();
  const roots = options.roots.map((root) => resolve(root));
  const includeHidden = options.includeHidden ?? true;
  const followSymlinks = options.followSymlinks ?? false;

  let scannedFiles = 0;
  let scannedDirectories = 0;
  let scannedBytes = 0;

  const reportProgress = (currentPath: string): void => {
    const progress: ScanProgress = { currentPath, filesScanned: scannedFiles, directoriesScanned: scannedDirectories, bytesScanned: scannedBytes };
    options.onProgress?.(progress);
  };

  const visit = async (path: string): Promise<void> => {
    checkAborted(options.signal);
    let stats;
    try {
      stats = await lstat(path);
    } catch (error) {
      warnings.push({ path, code: "STAT_FAILED", message: error instanceof Error ? error.message : String(error) });
      return;
    }

    const entry = entryFromStats(path, stats);
    if (!includeHidden && entry.hidden) return;
    if (entry.kind === "symlink" && !followSymlinks) {
      entries.push(entry);
      reportProgress(path);
      return;
    }

    if (entry.kind === "file") {
      entries.push(entry);
      scannedFiles++;
      scannedBytes += entry.sizeBytes;
      reportProgress(path);
      return;
    }

    if (entry.kind !== "directory") {
      entries.push(entry);
      reportProgress(path);
      return;
    }

    if (visitedDirectories.has(path)) return;
    visitedDirectories.add(path);
    entries.push(entry);
    scannedDirectories++;
    reportProgress(path);

    let children: Dirent[];
    try {
      children = await readdir(path, { withFileTypes: true });
    } catch (error) {
      warnings.push({ path, code: "READDIR_FAILED", message: error instanceof Error ? error.message : String(error) });
      return;
    }

    for (const child of children) {
      checkAborted(options.signal);
      if (!includeHidden && child.name.startsWith(".")) continue;
      await visit(resolve(path, child.name));
    }
  };

  for (const root of roots) await visit(root);

  const limit = Math.max(0, Math.floor(options.largestLimit ?? DEFAULT_LARGEST_LIMIT));
  // Roll file bytes up into every scanned parent directory so directory rankings
  // describe the space consumed by the complete subtree.
  const directorySizes = new Map(entries.filter((entry) => entry.kind === "directory").map((entry) => [entry.path, 0]));
  for (const entry of entries) {
    if (entry.kind !== "file") continue;
    for (const directory of directorySizes.keys()) {
      if (entry.path.startsWith(`${directory}/`) || entry.path.startsWith(`${directory}\\`)) {
        directorySizes.set(directory, (directorySizes.get(directory) ?? 0) + entry.sizeBytes);
      }
    }
  }
  for (const entry of entries) {
    if (entry.kind === "directory") entry.sizeBytes = directorySizes.get(entry.path) ?? 0;
  }

  const largestFiles = entries.filter((entry) => entry.kind === "file").sort((a, b) => b.sizeBytes - a.sizeBytes).slice(0, limit);
  const largestDirectories = entries.filter((entry) => entry.kind === "directory").sort((a, b) => b.sizeBytes - a.sizeBytes).slice(0, limit);

  return { roots, entries, largestFiles, largestDirectories, scannedFiles, scannedDirectories, scannedBytes, durationMs: performance.now() - startedAt, warnings };
}
