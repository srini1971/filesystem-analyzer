import type { Stats } from "node:fs";

export type ScanEntryKind = "file" | "directory" | "symlink" | "other";

export type ScanEntry = {
  path: string;
  kind: ScanEntryKind;
  sizeBytes: number;
  modifiedAt?: Date;
  createdAt?: Date;
  accessedAt?: Date;
  extension?: string;
  hidden: boolean;
};

export type ScanWarning = {
  path: string;
  code: string;
  message: string;
};

export type ScanProgress = {
  currentPath: string;
  filesScanned: number;
  directoriesScanned: number;
  bytesScanned: number;
};

export type ScanOptions = {
  roots: string[];
  /** Follow symbolic links. Defaults to false. */
  followSymlinks?: boolean;
  /** Include hidden entries. Defaults to true. */
  includeHidden?: boolean;
  /** Maximum number of largest files/directories returned. Defaults to 20. */
  largestLimit?: number;
  signal?: AbortSignal;
  onProgress?: (progress: ScanProgress) => void;
};

export type ScanReport = {
  roots: string[];
  entries: ScanEntry[];
  largestFiles: ScanEntry[];
  largestDirectories: ScanEntry[];
  scannedFiles: number;
  scannedDirectories: number;
  scannedBytes: number;
  durationMs: number;
  warnings: ScanWarning[];
};

export type StatsLike = Pick<Stats, "isFile" | "isDirectory" | "isSymbolicLink" | "size" | "mtime" | "birthtime" | "atime">;
