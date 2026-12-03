import { writeFile } from "node:fs/promises";
process.argv.push("--library");
const { fetchAzbykaMatthewChapters } = await import("./generate-psalter-data.mjs");
const chapters = await fetchAzbykaMatthewChapters("cs");
const verses = chapters.flatMap(c => c.verses);
if (verses.length !== 1071) throw new Error("Unexpected Matthew verse count: " + verses.length);
await writeFile(new URL("../gospel-cs.js", import.meta.url), "window.MATTHEW_CS = " + JSON.stringify(Object.fromEntries(verses.map(v => [v.chapter + ":" + v.number, v.text])), null, 2) + ";\n");
console.log("Loaded " + verses.length + " Matthew verses.");
