import { JSDOM } from "jsdom";

const rawHtml = `<!DOCTYPE html><html lang="en"><head><title>Scanlyz | The Best Website Security Scanner</title></head><body><h1>Welcome</h1></body></html>`;
const selector = "title";
const snippet = `<title>Scanlyz | The Best Website Security Scanner</title>`;

const dom = new JSDOM(rawHtml);
const doc = dom.window.document;

const el = doc.querySelector(selector);
if (el) {
    el.setAttribute("data-scanlyz-target", "START");
}

const spacedHtml = doc.documentElement.outerHTML
    .replace(/>\s*</g, '>\n<')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

let beautifiedLines: string[] = [];
let indent = 0;

for (let line of spacedHtml) {
    if (line.match(/^<\//)) {
        indent = Math.max(0, indent - 1);
    }
    beautifiedLines.push('  '.repeat(indent) + line);
    if (line.match(/^<[^\/!]/) && !line.match(/\/>$/) && !line.match(/^(<img|<input|<br|<meta|<link|<hr)/i)) {
        indent++;
    }
}

const markerIndex = beautifiedLines.findIndex(l => l.includes('data-scanlyz-target="START"'));
console.log("Marker Index:", markerIndex);

if (markerIndex === -1) {
    const cleanSnippet = snippet.trim().split('\n')[0];
    const idx = beautifiedLines.findIndex(l => l.includes(cleanSnippet));
    console.log("Fallback Snippet Index:", idx);
}
