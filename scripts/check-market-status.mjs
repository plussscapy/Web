import { build } from "esbuild";
import assert from "node:assert/strict";
const { outputFiles } = await build({
  stdin: { contents: 'export * from "./src/lib/install-reminder"; export {quoteStatus} from "./src/lib/market-sessions"; export {GET} from "./src/app/api/market/macro/route";', resolveDir:process.cwd() },
  bundle:true, platform:"node", format:"esm", write:false
});
const {installReminderEligible,snoozeInstallReminder,quoteStatus,GET} = await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
const board = { id:"sse", market:"A股", price:1, quoteMode:"live", updatedAt:"2026-12-15 10:12:00" };
const now = "2026-12-15T02:13:00Z";
assert.equal(quoteStatus(board,now),"交易中");
assert.equal(quoteStatus({...board,price:0},now),"暂无报价");
assert.equal(quoteStatus({...board,quoteMode:"snapshot"},now),"快照");
assert.equal(quoteStatus(board,"2026-12-15T02:27:00Z"),"延迟15分");
assert.equal(quoteStatus(board,"2026-12-15T04:00:00Z"),"休市");
assert.equal(quoteStatus(board,"2026-12-16T02:13:00Z"),"历史");
assert.equal(quoteStatus({...board,market:"美股",updatedAt:"2026-12-14 16:00:00"},now),"已收盘");
assert.equal(quoteStatus({...board,market:"美股",updatedAt:"2026-07-01 10:00:00"},"2026-07-01T14:00:00Z"),"交易中");
const original=globalThis.fetch;
try {
  globalThis.fetch=async()=>{throw Error("offline")};
  const response=await GET();
  const data=await response.json();
  assert.equal(data.missing.length,5);
  assert.equal(data.readings.length,1);
  assert.match(data.readings[0].source,/历史快照/);
  assert.equal(response.headers.get("cache-control"),"no-store");
} finally { globalThis.fetch=original; }
console.log("Quote freshness, exchange time zones, missing macro readings and fallback passed");
function storage() {
  const data = new Map();
  return { getItem:key=>data.get(key) ?? null, setItem:(key,value)=>data.set(key,value) };
}
const local=storage(), session=storage();
const eligible=(tab,now=Date.now())=>installReminderEligible(local,tab,"never",now);
assert.equal(eligible(session),false);
assert.equal(eligible(session),false);
assert.equal(eligible(storage()),false);
assert.equal(eligible(storage()),true);
snoozeInstallReminder(local);
assert.equal(eligible(storage()),false);
assert.equal(eligible(storage(),Date.now()+31*86400000),true);
local.setItem("never","1");
assert.equal(eligible(storage(),Date.now()+31*86400000),false);
console.log("Install visit counts, snooze and permanent dismissal passed");
