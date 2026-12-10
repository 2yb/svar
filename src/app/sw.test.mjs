import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";

async function worker() {
  const handlers = {};
  const stores = new Map();
  const key = (request) => new URL(typeof request === "string" ? request : request.url, "https://svar.test").href;
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        async put(request, response) { store.set(key(request), response.clone()); },
        async addAll(requests) {
          for (const request of requests) store.set(key(request), new Response("icon"));
        },
      };
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
    async match(request) {
      for (const store of stores.values()) {
        const response = store.get(key(request));
        if (response) return response.clone();
      }
    },
  };
  let fetchImpl = async () => { throw new Error("offline"); };
  runInNewContext(await readFile(new URL("../../public/sw.js", import.meta.url), "utf8"), {
    URL, Response, caches,
    fetch: (request) => fetchImpl(request),
    self: {
      location: { origin: "https://svar.test" },
      addEventListener(type, handler) { handlers[type] = handler; },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
  });
  return {
    stores, caches,
    setFetch(fn) { fetchImpl = fn; },
    async lifecycle(type) {
      let work;
      handlers[type]({ waitUntil(promise) { work = promise; } });
      await work;
    },
    async request(url, mode = "navigate") {
      let response;
      handlers.fetch({
        request: { url: new URL(url, "https://svar.test").href, method: "GET", mode },
        respondWith(promise) { response = promise; },
      });
      return response;
    },
  };
}

test("offline navigation never caches protected project pages", async () => {
  const sw = await worker();
  await sw.lifecycle("install");
  sw.setFetch(async () => new Response("private project data"));
  assert.equal(await (await sw.request("/")).text(), "private project data");
  sw.setFetch(async () => { throw new Error("offline"); });
  const fallback = await (await sw.request("/")).text();
  assert.match(fallback, /offline/i);
  assert.doesNotMatch(fallback, /private project data/);
  assert.equal(await sw.caches.match("/"), undefined);
});

test("activation removes old SVAR caches without deleting unrelated caches", async () => {
  const sw = await worker();
  await sw.lifecycle("install");
  await sw.caches.open("svar-shell-old");
  await sw.caches.open("svarp-shell-old");
  await sw.caches.open("another-app");
  await sw.lifecycle("activate");
  assert.equal(sw.stores.has("another-app"), true);
  assert.equal(sw.stores.has("svar-shell-old"), false);
  assert.equal(sw.stores.has("svarp-shell-old"), false);
  assert.ok(await sw.caches.match("/__svar_offline_shell__"));
});
