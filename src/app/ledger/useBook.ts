import { useEffect, useRef, useState } from "react";
import { cleanBook, mergeBooks, type Book } from "@/lib/ledger";
import { useAppState } from "@/components/AppProviders";

const key = "trendlens.ledger.v1";
const endpoint = "/api/user/ledger";
const empty: Book = { holdings: [], days: {}, hidden: false };

function readLocal() {
  const raw = localStorage.getItem(key);
  if (!raw) return empty;
  const book = cleanBook(JSON.parse(raw));
  if (!book) throw new Error();
  return book;
}

export function useBook(editing: boolean, enabled = true) {
  const { authStatus, authRevision } = useAppState();
  const [book, setBook] = useState<Book>();
  const [bookEpoch, setBookEpoch] = useState(-1);
  const [owner, setOwner] = useState("");
  const [local, setLocal] = useState<Book>();
  const [issue, setIssue] = useState("");
  const [saving, setSaving] = useState(false);
  const writing = useRef(false);
  const revision = useRef(-1);
  const guestLoaded = useRef(false);
  const generation = useRef(0);
  const authEpoch = useRef(authRevision);
  authEpoch.current = authRevision;

  useEffect(() => {
    revision.current = -1;
    guestLoaded.current = false;
    setOwner("");
    setLocal(undefined);
    setIssue("");
  }, [authRevision, enabled]);

  useEffect(() => {
    if (!enabled || authStatus === "loading") return;
    const currentOwner = bookEpoch === authRevision ? owner : "";
    async function load() {
      if (writing.current || document.hidden) return;
      const id = ++generation.current;
      try {
        const res = await fetch(endpoint, { cache: "no-store" });
        const data = await res.json();
        if (id !== generation.current) return;
        if (res.status === 401 && !data.expired && authStatus !== "authenticated" && !currentOwner) {
          const guest = readLocal();
          guestLoaded.current = true;
          setBook(old => JSON.stringify(old) === JSON.stringify(guest) ? old : guest);
          setBookEpoch(authRevision);
          setIssue("");
          return;
        }
        if (res.status === 401 || (currentOwner && data.userId && currentOwner !== data.userId)) {
          setBook(undefined);
          setIssue("登录状态已变化，请刷新账本。");
          return;
        }
        if (!res.ok || !data.userId) throw new Error();
        if (currentOwner && revision.current === data.revision) return;
        if (editing && (revision.current >= 0 || guestLoaded.current)) {
          setIssue("云端账本已更新，请关闭编辑后刷新。");
          return;
        }
        const next = cleanBook(data.book ?? empty);
        if (!next) throw new Error();
        revision.current = data.revision;
        setOwner(data.userId);
        setBook(next);
        setBookEpoch(authRevision);
        setIssue("");
        try {
          const guest = readLocal();
          const canImport = guest.holdings.some(h => !next.holdings.some(n => n.symbol === h.symbol)) ||
            Object.keys(guest.days).some(k => !(k in next.days));
          setLocal(canImport ? guest : undefined);
        } catch {
          setIssue("无法读取本机旧账本，云端数据仍可使用。");
        }
      } catch {
        if (id === generation.current) setIssue("账本读取失败，请检查网络或存储权限后刷新。");
      }
    }
    void load();
    const timer = window.setInterval(load, 60000);
    const storage = (event: StorageEvent) => {
      if (event.key === key && !currentOwner) void load();
    };
    document.addEventListener("visibilitychange", load);
    window.addEventListener("storage", storage);
    window.addEventListener("pageshow", load);
    return () => {
      ++generation.current;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("storage", storage);
      window.removeEventListener("pageshow", load);
    };
  }, [owner, editing, enabled, bookEpoch, authRevision, authStatus, saving]);

  async function persist(next: Book) {
    if (writing.current) return "正在同步，请稍后重试。";
    const clean = cleanBook(next);
    if (bookEpoch !== authRevision || !enabled || (authStatus === "authenticated" && !owner)) return "账号正在同步，请稍后再试。";
    if (!book || !clean) return "请检查份额、成本或账本容量（最多 500 只）。";
    writing.current = true;
    ++generation.current;
    setSaving(true);
    try {
      if (owner) {
        const res = await fetch(endpoint, {
          method: "PUT",
          headers: { "Content-Type": "application/json", "X-Expected-User-Id": owner },
          body: JSON.stringify({ book: clean, revision: revision.current }),
        });
        if ([401, 409].includes(res.status)) throw new Error("conflict");
        if (!res.ok) throw new Error();
        const result = await res.json();
        if (authEpoch.current !== authRevision) throw new Error("conflict");
        revision.current = result.revision;
      } else {
        localStorage.setItem(key, JSON.stringify(clean));
      }
      setBook(clean);
      setIssue("");
      return "";
    } catch (err) {
      const message = err instanceof Error && err.message === "conflict"
        ? "账号或云端账本已变化，未覆盖数据。请刷新后重试。"
        : "保存失败，请检查网络或浏览器存储后重试。";
      if (authEpoch.current === authRevision) setIssue(message);
      return message;
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  async function importLocal() {
    if (!local || !book || !owner) return;
    if (!window.confirm("将本机持仓和日历合并到当前账号？重复记录保留云端版本，本机原件仍会保留。")) return;
    if (!(await persist(mergeBooks(book, local)))) setLocal(undefined);
  }
  const ready = enabled && bookEpoch === authRevision;
  return { book: ready ? book : undefined, owner: ready ? owner : "", local: ready ? local : undefined, issue, saving, persist, importLocal };
}
