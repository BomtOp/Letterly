/** Every finished or half-finished string stored under a name, in JSON that is still arriving. */
function strings(json: string, name: string): string[] {
  const out: string[] = [];
  for (const m of json.matchAll(new RegExp(`"${name}"\\s*:\\s*"`, "g"))) {
    let i = m.index + m[0].length, s = "";
    for (; i < json.length && json[i] !== '"'; i++) {
      if (json[i] !== "\\") { s += json[i]; continue; }
      const c = json[++i];
      if (c === undefined) break;
      if (c === "u") { const hex = json.slice(i + 1, i + 5); if (hex.length < 4) break; s += String.fromCharCode(parseInt(hex, 16) || 32); i += 4; }
      else s += c === "n" ? "\n" : c === "t" ? " " : c === "r" ? "" : c;
    }
    out.push(s);
  }
  return out;
}
/** The words of an answer while it is being written, for somebody to read along. The answer itself is only used once it is whole and checked. */
export function soFar(json: string, read: (text: string) => string = (t) => t): string {
  const letter = strings(json, "letter").find((s) => s.trim()), text = letter ?? [...strings(json, "about"), ...strings(json, "value")].filter((s) => s.trim()).join("\n\n");
  // A blank that has only half arrived would show its brackets.
  return read(text.replace(/\{\{?[^{}]*\}?$/, "")).split("\n").map((l) => l.replace(/^#{1,3}\s*|^[\^>]\s+/g, "").replace(/\*\*|(?<=^|\s)_|_(?=\s|$)/g, "").replace(/^\|\s*|\s*\|\s*$/g, "").replace(/\s*\|\s*/g, "   ").replace(/^\[(space|page|signatures[^\]]*|photo[^\]]*|table[^\]]*)\]$/, "").replace(/^-{3,}$/, "")).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
