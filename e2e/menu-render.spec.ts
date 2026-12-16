// Menu reader opens pages like a browser (src/lib/server/renderPage.ts): a page that draws its services with code
// after it loads, behind folded categories (like ABC's booking page), still gives back every service + price.
import { test, expect } from "@playwright/test";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { renderMenuText } from "../src/lib/server/renderPage";

const PAGE = `<!doctype html><html><body><div id="app">Loading…</div><script>
const CATS = { Pedicures: [["Spa Pedicure", 35], ["Deluxe Pedicure", 50]], Manicures: [["Classic Manicure", 20]], "Gel Color": [["Gel Manicure", 35]] };
function list() {
  const app = document.getElementById("app"); app.innerHTML = "<h2>Select Services</h2>";
  for (const c of Object.keys(CATS)) {
    const row = document.createElement("div"); row.style.cursor = "pointer"; row.style.padding = "12px";
    row.textContent = c + "  " + CATS[c].length + " services"; row.onclick = () => open(c); app.appendChild(row);
  }
}
function open(c) {   // a category replaces the list, like a new screen
  const app = document.getElementById("app");
  app.innerHTML = "<div id=back style='cursor:pointer'>Back</div><h3>" + c + "</h3>" + CATS[c].map(([n, p]) => "<p>" + n + " $" + p + "</p>").join("");
  document.getElementById("back").onclick = list;
}
setTimeout(list, 400);
</script></body></html>`;

test("menu reader: services drawn after load + behind folded categories are all read", async ({}, info) => {
  test.skip(info.project.name !== "desktop", "server code, run once");
  const srv = http.createServer((_q, r) => { r.setHeader("content-type", "text/html"); r.end(PAGE); });
  await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
  const port = (srv.address() as AddressInfo).port;
  try {
    const text = await renderMenuText(new URL(`http://127.0.0.1:${port}/`), { checkHost: async () => {}, budgetMs: 20_000 });
    for (const s of ["Spa Pedicure $35", "Deluxe Pedicure $50", "Classic Manicure $20", "Gel Manicure $35"]) expect(text).toContain(s);
  } finally { srv.close(); }
});

test("menu reader: a page asking for a private address is refused", async ({}, info) => {
  test.skip(info.project.name !== "desktop", "server code, run once");
  const blocked: string[] = [];
  await expect(renderMenuText(new URL("http://10.0.0.1/"), {
    checkHost: async (h) => { blocked.push(h); throw new Error("private"); }, budgetMs: 8_000,
  })).rejects.toThrow();
  expect(blocked).toContain("10.0.0.1");
});

const ACCORDION = `<!doctype html><html><body><main><h1>Our services</h1>
<section><button aria-expanded="false" onclick="this.setAttribute('aria-expanded','true');this.nextElementSibling.hidden=false">Waxing</button>
<div hidden><p>Eyebrow Wax $12</p><p>Full Face Wax $40</p></div></section>
<details><summary>Kids</summary><p>Kids Manicure $15</p></details></main></body></html>`;

test("menu reader: accordions and <details> sections open", async ({}, info) => {
  test.skip(info.project.name !== "desktop", "server code, run once");
  const srv = http.createServer((_q, r) => { r.setHeader("content-type", "text/html"); r.end(ACCORDION); });
  await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
  const port = (srv.address() as AddressInfo).port;
  try {
    const text = await renderMenuText(new URL(`http://127.0.0.1:${port}/`), { checkHost: async () => {}, budgetMs: 15_000 });
    for (const s of ["Eyebrow Wax $12", "Full Face Wax $40", "Kids Manicure $15"]) expect(text).toContain(s);
  } finally { srv.close(); }
});
