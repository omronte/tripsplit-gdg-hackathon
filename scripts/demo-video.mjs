// Record a captioned walkthrough of the demo trip (no narration) as WebM.
// Usage: node scripts/demo-video.mjs <out.webm> [baseUrl] [ffmpegPath]
// Drives a local headless Chrome over the DevTools protocol and pipes frames into ffmpeg (VP9).
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";

const [
  out = "docs/demo/tripsplit-demo.webm",
  base = "http://localhost:3000",
  ffmpegPath = "ffmpeg",
] = process.argv.slice(2);
const W = 1280;
const H = 720;
const FPS = 25;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = join(process.env.TEMP ?? ".", "tripsplit-video-profile");
rmSync(profile, { recursive: true, force: true });
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless=new",
  "--remote-debugging-port=9334",
  `--user-data-dir=${profile}`,
  "--hide-scrollbars",
  "--no-first-run",
  `--window-size=${W},${H}`,
  "about:blank",
]);

let pageWs;
for (let i = 0; i < 40 && !pageWs; i++) {
  await sleep(250);
  try {
    const list = await (await fetch("http://127.0.0.1:9334/json/list")).json();
    pageWs = list.find((t) => t.type === "page")?.webSocketDebuggerUrl;
  } catch {}
}
if (!pageWs) throw new Error("Chrome did not start");
const ws = new WebSocket(pageWs);
await new Promise((r) => ws.addEventListener("open", r));
let seq = 0;
const pending = new Map();
let lastFrame = null;
ws.addEventListener("message", (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  } else if (msg.method === "Page.screencastFrame") {
    lastFrame = Buffer.from(msg.params.data, "base64");
    send("Page.screencastFrameAck", { sessionId: msg.params.sessionId }).catch(() => {});
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const n = ++seq;
    pending.set(n, { resolve, reject });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
const js = async (expression) =>
  (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result
    .value;

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width: W,
  height: H,
  deviceScaleFactor: 1,
  mobile: false,
});

// ffmpeg reads MJPEG frames at a fixed rate; we feed the latest screencast frame every tick.
const ffmpeg = spawn(
  ffmpegPath,
  [
    "-y",
    "-f",
    "image2pipe",
    "-r",
    String(FPS),
    "-c:v",
    "mjpeg",
    "-i",
    "pipe:0",
    "-an",
    "-c:v",
    "libvpx-vp9",
    "-b:v",
    "0",
    "-crf",
    "36",
    "-deadline",
    "realtime",
    "-cpu-used",
    "8",
    "-row-mt",
    "1",
    "-pix_fmt",
    "yuv420p",
    out,
  ],
  { stdio: ["pipe", "ignore", "inherit"] },
);
let recording = false;
const ticker = setInterval(() => {
  if (recording && lastFrame) ffmpeg.stdin.write(lastFrame);
}, 1000 / FPS);

async function caption(text) {
  await js(`(() => {
    let el = document.getElementById('__demo_caption');
    if (!el) {
      el = document.createElement('div');
      el.id = '__demo_caption';
      el.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483647;max-width:86%;' +
        'background:#111;color:#fff;font:700 20px/1.35 system-ui,sans-serif;padding:12px 20px;border-radius:16px;' +
        'box-shadow:4px 4px 0 #ff7a1a;text-align:center;pointer-events:none';
      document.body.appendChild(el);
    }
    el.textContent = ${JSON.stringify(text)};
  })()`);
}
async function go(url, wait = 2500) {
  await send("Page.navigate", { url });
  await sleep(wait);
}
async function scrollTo(y, wait = 1800) {
  await js(`window.scrollTo({ top: ${y}, behavior: 'smooth' })`);
  await sleep(wait);
}
async function click(selectorJs, wait = 1200) {
  await js(`(${selectorJs})?.click()`);
  await sleep(wait);
}
async function typeInto(id, value) {
  await js(`(() => {
    const el = document.getElementById(${JSON.stringify(id)});
    el.focus();
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(700);
}
async function key(k, code) {
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: k,
    code,
    windowsVirtualKeyCode: code === "Home" ? 36 : 39,
  });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code });
}

await send("Page.startScreencast", {
  format: "jpeg",
  quality: 80,
  maxWidth: W,
  maxHeight: H,
  everyNthFrame: 1,
});

// 1. Landing
await go(`${base}/`, 2000);
recording = true;
await caption("TripSplit — plan the route together, split the bill, settle fair");
await sleep(3500);
await scrollTo(500, 2500);

// 2. One-click demo
await go(`${base}/demo`, 1500);
await caption("One click opens the problem statement's §9 Rajasthan Trip as a demo");
await sleep(1500);
await click(`document.querySelector('main form button[type=submit]')`, 500);
for (let i = 0; i < 40; i++) {
  await sleep(400);
  try {
    if ((await js("location.pathname")).startsWith("/t/")) break;
  } catch {}
}
await sleep(2500);
const trip = (await js("location.pathname")).split("/").slice(0, 3).join("/");
await caption("Live balance, latest expenses, people, budget and an activity feed");
await sleep(4000);
await scrollTo(450, 3000);

// 3. Route
await go(`${base}${trip}/route`, 3500);
await caption("Multi-stop route: a travel mode per leg, travel-time estimates and a live map");
await sleep(4000);
await scrollTo(400, 3000);
await caption("Insert a stop anywhere, drag to reorder — everyone sees changes instantly");
await sleep(3000);

// 4. Add an expense
await go(`${base}${trip}`, 2500);
await caption("Add an expense in a few taps — split automatically among everyone there that day");
await click(
  `[...document.querySelectorAll('button')].find(b => /Add expense/.test(b.textContent) && b.getClientRects().length)`,
  1500,
);
await typeInto("amount", "1000");
await typeInto("title", "Ice cream at Fateh Sagar");
await js(`document.getElementById('title').blur()`);
await sleep(800);
await js(
  `document.querySelector('[role=dialog] [class*=overflow-y-auto]')?.scrollTo({ top: 600, behavior: 'smooth' })`,
);
await caption("Exact preview: ₹1,000 ÷ 3 = 333.34 + 333.33 + 333.33 — always adds up");
await sleep(4000);
await click(
  `[...document.querySelectorAll('[role=dialog] button')].find(b => b.textContent.trim() === 'Add expense')`,
  2500,
);

// 5. Balances + why
await go(`${base}${trip}/balances`, 3000);
await caption("Running balances and the fewest payments that settle everyone");
await sleep(4000);
await click(
  `[...document.querySelectorAll('button')].find(b => /^Neha: .*Show why/.test(b.getAttribute('aria-label') || ''))`,
  1500,
);
await caption("“Why?” — Neha joined on Day 4, so she isn't charged for Days 1–3");
await sleep(5000);
await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
await send("Input.dispatchKeyEvent", {
  type: "keyDown",
  key: "Escape",
  code: "Escape",
  windowsVirtualKeyCode: 27,
});
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
await sleep(1000);
await js(`document.querySelector('input[type=range]')?.focus()`);
await caption("Replay balances day by day");
await key("Home", "Home");
await sleep(1500);
for (let i = 0; i < 6; i++) {
  await key("ArrowRight", "ArrowRight");
  await sleep(900);
}

// 6. People
await go(`${base}${trip}/people`, 3000);
await caption(
  "Join any time with a link or code; mark people as left — the timeline shows who shared which days",
);
await sleep(5000);

// 7. Close the trip → report
await go(`${base}${trip}/summary`, 3000);
await caption("The admin closes the trip to lock it and produce the final report");
await sleep(2500);
await click(
  `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Close trip')`,
  1500,
);
await click(
  `[...document.querySelectorAll('[role=alertdialog] button, [role=dialog] button')].find(b => b.textContent.trim() === 'Close trip')`,
  3000,
);
await caption("Totals, per-person spend, category and day-by-day charts, paid vs consumed");
await scrollTo(600, 3500);
await scrollTo(1300, 3500);
await scrollTo(2100, 3500);
await js(`window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })`);
await caption(
  "…and a minimised settlement plan. Pay by UPI, export CSV or save the report as PDF.",
);
await sleep(5000);

recording = false;
clearInterval(ticker);
await send("Page.stopScreencast");
ffmpeg.stdin.end();
await new Promise((r) => ffmpeg.on("close", r));
ws.close();
chrome.kill();
await sleep(800);
try {
  rmSync(profile, { recursive: true, force: true });
} catch {}
console.log("saved", out);
process.exit(0);
