const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Which of a numbered list was meant. Asked for a number, models sometimes answer "Template 3", "3. Event permission" or just the name. */
export function picked<T extends { name: string }>(list: T[], said: string): T | undefined {
  const s = plain(said);
  const byName = list.filter((x) => ` ${s} `.includes(` ${plain(x.name)} `)).sort((a, b) => b.name.length - a.name.length)[0];
  return byName ?? list[Number(/\d+/.exec(s)?.[0]) - 1];
}
