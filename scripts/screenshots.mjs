// Capture the README screenshots from a running build: node scripts/screenshots.mjs docs/screenshots http://localhost:3000
// Drives a local headless Chrome over the DevTools protocol (no extra packages); opens a fresh demo trip.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const [outDir, base = "http://localhost:3100"] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const profile = join(process.env.TEMP ?? ".", "tripkhata-shots-profile");
rmSync(profile, { recursive: true, force: true });
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless=new",
  "--remote-debugging-port=9333",
  `--user-data-dir=${profile}`,
  "--hide-scrollbars",
  "--no-first-run",
  "about:blank",
]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pageWs;
for (let i = 0; i < 40 && !pageWs; i++) {
  await sleep(250);
  try {
    const list = await (await fetch("http://127.0.0.1:9333/json/list")).json();
    pageWs = list.find((t) => t.type === "page")?.webSocketDebuggerUrl;
  } catch {}
}
if (!pageWs) throw new Error("Chrome did not start");

const ws = new WebSocket(pageWs);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0;
const pending = new Map();
const listeners = [];
ws.addEventListener("message", (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  } else if (msg.method) listeners.forEach((l) => l(msg));
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, { resolve, reject });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
const evaluate = async (expression) =>
  (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result
    .value;
const loaded = () =>
  new Promise((resolve) => {
    const l = (m) => {
      if (m.method === "Page.loadEventFired") {
        listeners.splice(listeners.indexOf(l), 1);
        resolve();
      }
    };
    listeners.push(l);
  });

await send("Page.enable");
await send("Runtime.enable");

async function size(kind) {
  if (kind === "phone")
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
  else
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
}
async function go(url, wait = 2500) {
  const done = loaded();
  await send("Page.navigate", { url });
  await done;
  await sleep(wait);
}
async function shot(name) {
  await evaluate("window.scrollTo(0,0)");
  await sleep(300);
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(outDir, `${name}.png`), Buffer.from(data, "base64"));
  console.log("saved", name);
}

// Signed out: landing page.
await size("desktop");
await go(`${base}/`);
await shot("landing-desktop");
await size("phone");
await go(`${base}/`);
await shot("landing-phone");

// Open the demo (signs in a guest and creates the pre-filled trip).
await size("desktop");
await go(`${base}/demo`);
await evaluate(`document.querySelector('main form button[type=submit]').click()`);
for (let i = 0; i < 60; i++) {
  await sleep(500);
  try {
    if ((await evaluate("location.pathname")).startsWith("/t/")) break;
  } catch {}
}
const tripPath = (await evaluate("location.pathname")).split("/").slice(0, 3).join("/");
console.log("trip", tripPath);
await sleep(2000);

const pages = [
  ["overview", ""],
  ["route", "/route"],
  ["expenses", "/expenses"],
  ["balances", "/balances"],
  ["insights", "/summary"],
  ["people", "/people"],
];
for (const [name, path] of pages) {
  await size("desktop");
  await go(`${base}${tripPath}${path}`, name === "route" ? 4500 : 2500);
  await shot(`${name}-desktop`);
}
for (const [name, path] of pages) {
  await size("phone");
  await go(`${base}${tripPath}${path}`, name === "route" ? 4500 : 2500);
  await shot(`${name}-phone`);
}

// Expense sheet on a phone.
await size("phone");
await go(`${base}${tripPath}`);
await evaluate(
  `[...document.querySelectorAll('button')].find(b => /Add expense/.test((b.getAttribute('aria-label')||'') + b.textContent) && b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden')?.click()`,
);
await sleep(1200);
await send("Page.captureScreenshot", { format: "png" }).then(({ data }) =>
  writeFileSync(join(outDir, "add-expense-phone.png"), Buffer.from(data, "base64")),
);
console.log("saved add-expense-phone");

ws.close();
chrome.kill();
await sleep(1000);
try {
  rmSync(profile, { recursive: true, force: true });
} catch {}
process.exit(0);
