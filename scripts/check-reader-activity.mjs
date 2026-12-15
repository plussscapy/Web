// Run with Node 22.13+ from the project root. No network or production credentials.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { build } from "esbuild";

const db = new DatabaseSync(":memory:");
const read = path => readFileSync(path, "utf8");
db.exec(read("db/schema.sql"));
db.exec(`
  INSERT INTO sources(id,name,tier,market,ingest_type,homepage_url,description)
    VALUES ('s','s','media','cn','rss','','');
  INSERT INTO articles(id,title,channel,source_id,source_name,source_tier,source_url,
    published_at,published_label,read_time,bookmark_count,excerpt,key_points_json,paragraphs_json)
    VALUES ('test','test','A股','s','s','media','','2026-01-01','','',42,'','[]','[]');
  INSERT INTO user_identities(user_id,provider,identifier) VALUES ('a_one','email','one'),('a_two','email','two');
`);
const count = () => db.prepare("SELECT bookmark_count FROM articles WHERE id='test'").get().bookmark_count;
const migration = read("db/migrations/0007_reader_activity.sql");
db.exec(migration);
db.exec(migration);
assert.equal(count(), 0);
const plan = db.prepare("EXPLAIN QUERY PLAN SELECT id FROM articles ORDER BY is_lead DESC, is_secondary_focus DESC, julianday(published_at) DESC, id DESC LIMIT 120").all();
assert.match(JSON.stringify(plan), /idx_articles_feed_order/);

// Test the crawler's actual queries against both fresh and upgraded databases.
const editorialBuild = await build({
  entryPoints: ["crawler/src/editorial.ts"], bundle: true, write: false, platform: "node", format: "esm",
});
const { editorialCandidatesSql, editorialFocusUpdates } = await import(
  "data:text/javascript;base64," + Buffer.from(editorialBuild.outputFiles[0].contents).toString("base64")
);
const resetSql = editorialFocusUpdates([])[0].sql;
function checkEditorialPlans() {
  const explain = sql => db.prepare("EXPLAIN QUERY PLAN " + sql).all().map(row => row.detail).join(" ");
  assert.match(explain(editorialCandidatesSql), /SEARCH a USING INDEX idx_articles_editorial_time/);
  assert.match(explain(resetSql), /idx_articles_active_focus/);
}
checkEditorialPlans();
db.exec("DROP INDEX idx_articles_editorial_time; DROP INDEX idx_articles_active_focus;");
db.exec("UPDATE articles SET is_secondary_focus=4, published_at=datetime('now') WHERE id='test'");
const candidates = db.prepare(editorialCandidatesSql).all();
const editorialMigration = read("db/migrations/0009_editorial_indexes.sql");
db.exec(editorialMigration);
db.exec(editorialMigration);
checkEditorialPlans();
assert.deepEqual(db.prepare(editorialCandidatesSql).all(), candidates);
assert.equal(db.prepare(resetSql).run().changes, 1);
assert.equal(db.prepare(resetSql).run().changes, 0);

// Exercise the production store with a local D1-compatible binding.
globalThis.readerTestDb = {
  prepare: sql => ({bind: (...args) => () => ({results: db.prepare(sql).all(...args), success:true})}),
  batch: commands => commands.map(run => run()),
};
const { outputFiles } = await build({
  entryPoints:["src/lib/db/user-store.ts"], bundle:true, write:false, platform:"node", format:"esm",
  plugins:[{name:"local-binding",setup(build) {
    build.onResolve({filter:/^(server-only|@opennextjs\/cloudflare)$/}, args => ({path:args.path,namespace:"local"}));
    build.onLoad({filter:/.*/,namespace:"local"}, () => ({
      contents:"export const getCloudflareContext = () => ({env:{NEWS_DB:globalThis.readerTestDb}});"
    }));
  }}],
});
const store = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));
for (let i=0;i<14;i++) await store.recordReadingHistory("a_one",String(i));
await store.recordReadingHistory("a_two","test");
const recent = await store.recordReadingHistory("a_one","7");
assert.deepEqual(recent.historyIds,["7","13","12","11","10","9","8","6","5","4"]);
assert.deepEqual((await store.getUserState("a_one")).historyIds,recent.historyIds);
await store.clearReadingHistory("a_one");
assert.deepEqual((await store.getUserState("a_two")).historyIds,["test"]);
for (const user of ["a_one","a_one","a_two"]) await store.toggleUserBookmark(user,"test",true);
assert.equal(count(),2);
assert.equal((await store.recordReadingHistory("a_one","test")).bookmarkCount,2);
await store.clearUserBookmarks("a_one");
assert.equal(count(),1);
await store.setUserBookmarks("a_one",["test","test"]);
assert.equal(count(),2);
assert.equal((await store.toggleUserBookmark("a_two","test",false)).bookmarkCount,1);
await store.resetUserState("a_one");
assert.equal(count(),0);
db.close();
console.log("Reader activity, bookmark counts, migration and feed index passed.");
