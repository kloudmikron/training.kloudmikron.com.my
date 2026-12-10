import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { parse as parseYaml } from "yaml";

export interface RawFile {
  path: string;
  data: unknown;
  parseError?: string;
}

/** All .yaml/.yml files under dir, recursively, sorted for stable output. */
export function readYamlDir(dir: string, root = dir): RawFile[] {
  let entries: string[];
  try {
    entries = readdirSync(dir).sort();
  } catch {
    return [];
  }
  const out: RawFile[] = [];
  for (const name of entries) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...readYamlDir(full, root));
    else if (/\.ya?ml$/.test(name)) {
      const path = relative(root, full).replaceAll("\\", "/");
      try {
        out.push({ path, data: parseYaml(readFileSync(full, "utf8")) });
      } catch (e) {
        out.push({ path, data: null, parseError: (e as Error).message });
      }
    }
  }
  return out;
}

export const stemOf = (path: string) => basename(path).replace(/\.ya?ml$/, "");
