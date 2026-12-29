/** Draws the icons phones and computers put on their home screens, from src/app/icon.svg: npx tsx scripts/icons.ts */
import { mkdirSync, readFileSync } from "node:fs";
import sharp from "sharp";
const inside = readFileSync("src/app/icon.svg", "utf8").replace(/^<svg[^>]*>|<\/svg>\s*$/g, "");
/** A phone cuts its icons to a shape of its own, so the drawing keeps to the middle. */
const draw = (size: number, room: number, to: string) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}"><rect width="64" height="64" fill="#FFD23F"/><g transform="translate(${32 - 31.5 * room} ${32 - 32 * room}) scale(${room})">${inside}</g></svg>`)).png({ palette: true }).toFile(to);
mkdirSync("public/icons", { recursive: true });
void Promise.all([draw(192, 0.8, "public/icons/192.png"), draw(512, 0.8, "public/icons/512.png"), draw(512, 0.62, "public/icons/512-cut.png"), draw(180, 0.72, "src/app/apple-icon.png")]);
