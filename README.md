# Filesystem Analyzer

Library-only TypeScript/npm package for read-only analysis of explicitly selected filesystem roots.

## First milestone

The first milestone scans accessible files and directories and returns:

- file and directory counts;
- total file bytes;
- the largest files;
- the largest directories (based on direct metadata in this milestone);
- timestamps and basic file metadata;
- access warnings; and
- scan duration.

Scanning never deletes, moves, or modifies files. Symbolic links are not followed by default.

## Usage

```ts
import { scan } from "filesystem-analyzer";

const report = await scan({
  roots: ["./projects"],
  largestLimit: 10,
  followSymlinks: false,
  onProgress(progress) {
    console.log(progress.currentPath, progress.bytesScanned);
  },
});

console.log(report.scannedBytes);
console.table(report.largestFiles);
```

`entries` contains the metadata observed during the scan. Cleanup, duplicate detection, and classification rules are intentionally not part of this first milestone.
