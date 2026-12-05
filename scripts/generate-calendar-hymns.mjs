import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, writeFile } from "node:fs/promises";
const run = promisify(execFile);
const target = new URL("../calendar-hymns.js", import.meta.url);
const clean = value => value.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&ndash;/g, "–").replace(/&mdash;/g, "—").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const fixedFeasts = new Set(["01-07", "01-19", "02-15", "04-07", "08-19", "08-28", "09-21", "09-27", "12-04"]);
const start = process.argv[2] || new Date().toISOString().slice(0, 10);
const days = Number(process.argv[3] || 60);
let data = {};
try { data = JSON.parse((await readFile(target, "utf8")).replace(/^window.CALENDAR_HYMNS = /, "").replace(/;\s*$/, "")); } catch {}
const dates = Array.from({ length: days }, (_, i) => new Date(Date.parse(start + "T12:00:00Z") + i * 86400000).toISOString().slice(0, 10));
let cursor = 0;
async function worker() {
  while (cursor < dates.length) {
    const date = dates[cursor++];
    if (Object.hasOwn(data, date) && process.argv[4] !== "--refresh") continue;
    const { stdout: html } = await run("curl", ["-sSL", "--fail", "--retry", "2", "--max-time", "40", "https://azbyka.ru/days/" + date], { maxBuffer: 5000000 });
    if (!html.includes('id="tropari"')) throw new Error("Missing calendar content: " + date);
    const items = html.split('class="tropary-item"').slice(1);
    const hymns = [];
    for (const [index, item] of items.entries()) {
      const title = clean(item.match(/class="block_title"[^>]*>([\s\S]*?)<\/h2>/)?.[1] || "");
      if (/^В (понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье)/i.test(title)) continue;
      // Weekday-proper hymns are rendered separately; only keep specific commemorations here.
      if (/^(?:святым?\\s+)?(?:апостолам|пророкам)$/i.test(title)) continue;
      const movingFeast = /Вход[а-я]* Господ[а-я]* в Иерусалим|Вознесению Господню|Пятидесятниц|Святой Троиц/i.test(title);
      if (!/апостол|пророк/i.test(title) && !movingFeast && !(fixedFeasts.has(date.slice(5)) && index === 0)) continue;
      const troparion = item.match(/>Тропарь<\/span>[\s\S]*?<\/h3>\s*<div>\s*<p>([\s\S]*?)<\/p>/);
      if (!troparion) continue;
      const churchSlavonic = clean(troparion[1]);
      const translated = item.match(/class="taks-explanation-info"[^>]*>([\s\S]*?)<\/div>/);
      const kontakionBlock = item.match(/>Кондак<\/span>([\s\S]*?)(?=<h3|$)/)?.[1] || "";
      const kontakion = kontakionBlock.match(/<\/h3>\s*<div>\s*<p>([\s\S]*?)<\/p>/)?.[1];
      const kontakionTranslation = kontakionBlock.match(/class="taks-explanation-info"[^>]*>([\s\S]*?)<\/div>/)?.[1];
      hymns.push({ title, churchSlavonic, synodal: translated ? clean(translated[1]) : churchSlavonic,
        kontakion: kontakion ? { churchSlavonic: clean(kontakion), synodal: clean(kontakionTranslation || kontakion) } : null });
    }
    data[date] = hymns;
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
await writeFile(target, "window.CALENDAR_HYMNS = " + JSON.stringify(Object.fromEntries(Object.entries(data).sort()), null, 2) + ";\n");
console.log("Calendar dates: " + Object.keys(data).length);
