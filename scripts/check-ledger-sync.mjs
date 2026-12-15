import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";
import { build } from "esbuild";
import { NextRequest } from "next/server.js";

const db = new DatabaseSync(":memory:");
db.exec(readFileSync("db/schema.sql", "utf8"));
db.exec(readFileSync("db/migrations/0008_user_ledgers.sql", "utf8"));
for (const token of ["1", "2"]) {
  db.prepare("INSERT INTO user_identities VALUES (?, 'email', ?, NULL)").run("a_" + token, token);
  db.prepare("INSERT INTO auth_sessions VALUES (?, ?, ?)").run(
    createHash("sha256").update(token.repeat(64)).digest("hex"), "a_" + token, Date.now() + 60000);
}
globalThis.ledgerDb = {
  prepare: sql => ({ bind: (...args) => () => ({ results: db.prepare(sql).all(...args), success: true }) }),
  batch: queries => queries.map(run => run()),
};
const { outputFiles } = await build({
  entryPoints: ["src/app/api/user/ledger/route.ts"], bundle: true, platform: "node", write: false,
  external: ["next/server"],
  plugins: [{ name: "test", setup(b) {
    b.onResolve({ filter: /^(server-only|@opennextjs\/cloudflare)$/ }, args => ({path:args.path, namespace:"stub"}));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
      contents: "export const getCloudflareContext = () => ({env:{NEWS_DB:globalThis.ledgerDb}});"
    }));
  }}],
});
const mod = { exports: {} };
new Function("module", "require", outputFiles[0].text)(mod, createRequire(import.meta.url));
const book = { holdings: [{symbol:"fund000043", name:"测试", units:10000}], hidden:false, days:{} };
async function request(token, revision, owner = token, site = "same-origin", value = book) {
  const method = revision === undefined ? "GET" : "PUT";
  return mod.exports[method](new NextRequest("https://example.org/api/user/ledger", {
    method, headers: { cookie: "ai_news_session=" + token.repeat(64), "content-type":"application/json",
      "x-expected-user-id":"a_" + owner, "sec-fetch-site":site },
    body: method === "PUT" ? JSON.stringify({ revision, book:value }) : undefined,
  }));
}
assert.equal((await request("0")).status, 401);
assert.equal((await request("1",0,"1","cross-site")).status, 403);
assert.equal((await request("1",0,"2")).status, 409);
assert.equal((await request("1",0,"1","same-origin",{})).status, 400);
assert.equal((await request("1",0)).status, 200);
assert.deepEqual((await (await request("1")).json()).book, book);
assert.equal((await (await request("2")).json()).book, null);
assert.equal((await request("1",0)).status, 409);
assert.equal((await request("1",1)).status, 200);
assert.equal((await request("1",1)).status, 409);
db.exec("DELETE FROM user_identities WHERE user_id='a_1'");
assert.equal(db.prepare("SELECT COUNT(*) n FROM user_ledgers").get().n, 0);
db.close();
console.log("Ledger sessions, validation, isolation, revisions and deletion passed");
