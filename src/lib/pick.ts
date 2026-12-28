const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Which of a numbered list was meant. Asked for a number, models sometimes answer "Template 3", "3. Event permission" or just the name. */
export function picked<T extends { name: string }>(list: T[], said: string): T | undefined {
  const s = plain(said);
  const byName = list.filter((x) => ` ${s} `.includes(` ${plain(x.name)} `)).sort((a, b) => b.name.length - a.name.length)[0];
  return byName ?? list[Number(/\d+/.exec(s)?.[0]) - 1];
}

const SMALL = /^(?:a|an|and|at|by|for|from|in|of|on|or|the|to|with)$/;
/** An event's name as a title. One that already has capitals is somebody's choice, and stays. */
export const titled = (s: string) => (/\p{Lu}/u.test(s) ? s : s.replace(/\p{L}[\p{L}'’]*/gu, (w, at: number) => (at && SMALL.test(w) ? w : w[0].toUpperCase() + w.slice(1))));
