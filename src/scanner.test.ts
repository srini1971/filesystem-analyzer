import { mkdtemp, mkdir, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { scan } from "./index.js";

describe("scan", () => {
  it("returns file metadata and totals without modifying the root", async () => {
    const root = await mkdtemp(join(tmpdir(), "filesystem-analyzer-"));
    await mkdir(join(root, "nested"));
    await writeFile(join(root, "small.txt"), "small");
    await writeFile(join(root, "nested", "large.bin"), Buffer.alloc(32));

    const report = await scan({ roots: [root], largestLimit: 1 });

    expect(report.scannedFiles).toBe(2);
    expect(report.scannedDirectories).toBe(2);
    expect(report.scannedBytes).toBe(37);
    expect(report.largestFiles).toHaveLength(1);
    expect(report.largestFiles[0]?.path).toBe(join(root, "nested", "large.bin"));
    expect(report.warnings).toHaveLength(0);
  });

  it("does not follow symbolic links by default", async () => {
    const root = await mkdtemp(join(tmpdir(), "filesystem-analyzer-"));
    const target = await mkdtemp(join(tmpdir(), "filesystem-analyzer-target-"));
    await writeFile(join(target, "outside.txt"), "outside");
    await symlink(target, join(root, "linked"), "junction");

    const report = await scan({ roots: [root] });

    expect(report.entries.some((entry) => entry.path === join(root, "linked") && entry.kind === "symlink")).toBe(true);
    expect(report.entries.some((entry) => entry.path === join(target, "outside.txt"))).toBe(false);
  });

  it("supports cancellation", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(scan({ roots: [tmpdir()], signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
  });
});
