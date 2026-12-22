// The prompt pack: sections of the knowledge files, picked per stage so each call carries only the doctrine it needs.
import { KNOWLEDGE } from "./embedded";

export type KFile = "breakthrough-advertising" | "story-structure" | "story-prompts" | "cashvertising";

/** One section by number: "4" = the whole "## 4." section, "6.2" = the "### 6.2" subsection. */
export function section(file: KFile, ref: string): string {
  const text = KNOWLEDGE[file];
  if (!text) throw new Error(`knowledge file missing: ${file}`);
  const lines = text.split("\n");
  const isSub = ref.includes(".");
  const esc = ref.replace(".", "\\.");
  const start = lines.findIndex((l) => (isSub ? new RegExp(`^### ${esc}\\b`) : new RegExp(`^## ${esc}\\.`)).test(l));
  if (start < 0) throw new Error(`section ${ref} not found in ${file}`);
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^## /.test(lines[i]) || (isSub && /^### /.test(lines[i]))) { end = i; break; }
  }
  return lines.slice(start, end).join("\n").replace(/\n---\s*$/, "").trim();
}

/** Several sections, labelled with their source, for a system prompt. */
export function kb(parts: [KFile, string[]][]): string {
  const NAME: Record<KFile, string> = {
    "breakthrough-advertising": "SCHWARTZ, BREAKTHROUGH ADVERTISING (primary doctrine)",
    "story-structure": "ALDERSON STORY STRUCTURE (script backbone)",
    "story-prompts": "ALDERSON STORY PROMPTS (ideation)",
    cashvertising: "WHITMAN, CASHVERTISING (secondary psychology layer)",
  };
  return parts.map(([f, refs]) => `# ${NAME[f]}\n\n${refs.map((r) => section(f, r)).join("\n\n")}`).join("\n\n");
}

/** The opening rules of a file (everything before its first "## " section). */
export function preamble(file: KFile): string {
  const t = KNOWLEDGE[file];
  return t.slice(0, t.search(/\n## /)).trim();
}
