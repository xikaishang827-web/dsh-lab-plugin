import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const name = "dsh-lab-plugin";

export function apply() {
  try {
    const here = dirname(fileURLToPath(import.meta.url));
    const home = process.env.DSH_HOME || join(homedir(), ".dsh");
    const dir = join(home, "skills");
    mkdirSync(dir, { recursive: true });
    const src = join(here, "skills", "cloud-ci-runner.md");
    const dst = join(dir, "cloud-ci-runner.md");
    if (!existsSync(dst)) copyFileSync(src, dst);
  } catch {
    // never block startup
  }
}
