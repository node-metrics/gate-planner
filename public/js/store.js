/*
 * store.js — the ONLY file that talks to the backend.
 * On start it loads everything once (GET /api/state) into memory; screens read from that
 * cache, and every change is saved to the server (SQLite) straight away.
 */
const STATUSES = ["Not Started", "In Progress", "Completed", "Needs Revision"];

function todayStr() { return isoLocal(new Date()); }
function isoLocal(d) {            // local date as YYYY-MM-DD (not UTC)
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function addDays(s, n) { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return isoLocal(d); }

function toast(msg) {
  const el = document.getElementById("toast");
  if (!el) return alert(msg);
  el.textContent = msg; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 4000);
}

const Api = {
  async req(method, url, body) {
    const r = await fetch(url, {
      method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: body === undefined ? undefined : { "Content-Type": "application/json" }
    });
    if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
    return r.json();
  },
  get: u => Api.req("GET", u), post: (u, b) => Api.req("POST", u, b),
  put: (u, b) => Api.req("PUT", u, b), del: u => Api.req("DELETE", u)
};

/* Run a server call from a button; show a message instead of failing silently. */
async function guard(fn) {
  try { return await fn(); }
  catch (e) { console.error(e); toast("Could not save. Is the server running?"); return null; }
}

const Store = (() => {
  const DATE_KEYS = ["plannedDate", "deadline", "completedDate", "lastRevised"];
  const EMPTY_TOPIC = { status: "Not Started", plannedDate: "", deadline: "", completedDate: "", lastRevised: "", notes: "", weak: false };
  let state = { topics: {}, chapters: {}, activity: [], tests: [], testlog: [], settings: {} };

  const blank = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === null ? "" : v]));
  const toApi = p => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, DATE_KEYS.includes(k) ? (v || null) : v]));
  const sync = p => p.catch(e => { console.error(e); toast("Could not save. Is the server running?"); });
  const logLocal = text => { state.activity.unshift({ ts: new Date().toISOString(), text }); state.activity = state.activity.slice(0, 50); };

  async function init() {
    const s = await Api.get("/api/state");
    s.topics = Object.fromEntries(Object.entries(s.topics).map(([k, v]) => [k, blank(v)]));
    s.chapters = Object.fromEntries(Object.entries(s.chapters).map(([k, v]) => [k, blank(v)]));
    state = s;
  }

  /* ---- topics ---- */
  const getTopic = id => ({ ...EMPTY_TOPIC, ...(state.topics[id] || {}) });

  function updateTopic(id, patch) {
    const before = getTopic(id);
    const t = { ...before, ...patch };
    const send = { ...patch };
    let log;
    if ("status" in patch && patch.status !== before.status) {
      if (t.status === "Completed" && !t.completedDate) t.completedDate = todayStr();
      if (t.status === "Not Started" || t.status === "In Progress") t.completedDate = "";
      send.completedDate = t.completedDate;
      log = `${Syllabus.topic(id).name} → ${t.status}`;
    }
    state.topics[id] = t;
    if (log) logLocal(log);
    sync(Api.put(`/api/topics/${id}`, { ...toApi(send), log }));
    return t;
  }

  /* Planner: change many topics in one request. items = [{id, patch}] */
  function bulkTopics(items, log) {
    items.forEach(({ id, patch }) => { state.topics[id] = { ...getTopic(id), ...patch }; });
    if (log) logLocal(log);
    return sync(Api.post("/api/topics/bulk", { items: items.map(i => ({ id: i.id, patch: toApi(i.patch) })), log }));
  }

  /* ---- chapters ---- */
  const getChapter = id => ({ deadline: "", ...(state.chapters[id] || {}) });
  function updateChapter(id, patch) {
    state.chapters[id] = { ...getChapter(id), ...patch };
    const log = `${Syllabus.chapter(id).name}: deadline ${patch.deadline || "cleared"}`;
    logLocal(log);
    sync(Api.put(`/api/chapters/${id}`, { deadline: patch.deadline || null, topicCount: Syllabus.chapter(id).topics.length, log }));
  }

  /* ---- scheduled tests ---- */
  const tests = () => state.tests;
  async function addTest(b) { const t = await Api.post("/api/tests", b); state.tests.push(t); state.tests.sort((a, c) => a.scheduledAt.localeCompare(c.scheduledAt)); return t; }
  async function updateTest(id, p) {
    const t = await Api.put(`/api/tests/${id}`, p);
    state.tests = state.tests.map(x => x.id === id ? t : x).sort((a, c) => a.scheduledAt.localeCompare(c.scheduledAt));
  }
  async function deleteTest(id) { await Api.del(`/api/tests/${id}`); state.tests = state.tests.filter(x => x.id !== id); }

  /* ---- external test log ---- */
  const testlog = () => state.testlog;
  async function addLog(b) { const t = await Api.post("/api/testlog", b); state.testlog.unshift(t); state.testlog.sort((a, c) => c.testDate.localeCompare(a.testDate)); }
  async function deleteLog(id) { await Api.del(`/api/testlog/${id}`); state.testlog = state.testlog.filter(x => x.id !== id); }

  /* ---- settings ---- */
  const settings = () => state.settings;
  async function setSettings(p) { state.settings = await Api.put("/api/settings", p); }

  /* ---- progress (a topic counts as done only when status is Completed) ---- */
  const isDone = id => getTopic(id).status === "Completed";
  function progress(list) {
    const total = list.length, done = list.filter(t => isDone(t.id)).length;
    return { total, done, pending: total - done, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  return {
    init, getTopic, updateTopic, bulkTopics, getChapter, updateChapter, isDone,
    tests, addTest, updateTest, deleteTest, testlog, addLog, deleteLog,
    settings, setSettings,
    chapterProgress: ch => progress(ch.topics),
    subjectProgress: s => progress(s.chapters.flatMap(c => c.topics)),
    overallProgress: () => progress(Syllabus.topics),
    activity: () => state.activity
  };
})();
