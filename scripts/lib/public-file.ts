/** public/ 配下のファイルかどうかを、パスの境界とシンボリックリンクまで確かめて判定する。 */
import { realpathSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { isSafeSitePath } from "../../src/lib/guide-schema";

export function publicFileExists(publicDir: string, sitePath: string): boolean {
  if (!isSafeSitePath(sitePath)) return false;
  try {
    const root = realpathSync(resolve(publicDir));
    const target = resolve(root, `.${sitePath}`);
    if (!target.startsWith(root + sep)) return false;
    const real = realpathSync(target);
    if (!real.startsWith(root + sep)) return false;
    return statSync(real).isFile();
  } catch {
    return false;
  }
}
