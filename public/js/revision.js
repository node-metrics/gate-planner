/* revision.js — simple revision tracking: one "last revised" date per topic, plus weak topics. */
const RevisionState = { subject: "" };

Views.revision = function () {
  const st = RevisionState, today = todayStr();
  const pool = Syllabus.topics.filter(t => {
    if (st.subject && t.subjectId !== st.subject) return false;
    const d = Store.getTopic(t.id);
    return d.status === "Completed" || d.status === "Needs Revision";
  }).sort((a, b) => {
    const A = Store.getTopic(a.id), B = Store.getTopic(b.id);
    if ((A.status === "Needs Revision") !== (B.status === "Needs Revision")) return A.status === "Needs Revision" ? -1 : 1;
    return (A.lastRevised || "").localeCompare(B.lastRevised || "");     // never revised first, then oldest
  });

  const weakFlagged = Syllabus.topics.filter(t => Store.getTopic(t.id).weak);
  const mentions = {};
  Store.testlog().forEach(l => l.weakTopics.split(",").map(x => x.trim()).filter(Boolean).forEach(w => {
    const k = w.toLowerCase(); mentions[k] = mentions[k] || { name: w, n: 0 }; mentions[k].n++;
  }));

  view.innerHTML = `
    <div class="page-head"><div><h1>Revision</h1>
      <p class="muted">Completed topics, with the date you last revised each one. Oldest first, so the topics you have not seen for longest come to the top.</p></div>
      <select id="rv-subject" aria-label="Filter by subject">${subjectOptions(st.subject, "All subjects")}</select></div>

    <div class="card"><h2>To revise (${pool.length})</h2>
      ${pool.length ? `<ul class="list">${pool.map(t => { const d = Store.getTopic(t.id); return `
        <li class="plan-row" data-id="${t.id}">
          <span class="grow"><a href="#/chapter/${t.chapterId}">${esc(t.name)}</a>${d.status === "Needs Revision" ? ` <span class="badge soon">Needs revision</span>` : ""}${d.weak ? ` <span class="badge overdue">Weak</span>` : ""}
            <div class="muted">${topicLabel(t)} · ${d.lastRevised ? "Last revised " + fmtDate(d.lastRevised) : "Not revised yet"}</div></span>
          <input type="date" data-last value="${d.lastRevised}" aria-label="Last revised date">
          <button type="button" data-today>Revised today</button></li>`; }).join("")}</ul>`
        : `<p class="empty">Nothing here yet. Topics appear once they are marked Completed or Needs Revision.</p>`}</div>

    <div class="card" style="margin-top:14px"><h2>Weak topics</h2>
      <p class="muted">Flag a topic as weak in the Subjects page. Topics you list as weak in test logs are counted below.</p>
      <ul class="list">
        ${weakFlagged.map(t => `<li class="row"><a href="#/chapter/${t.chapterId}">${esc(t.name)}</a><span class="muted">${topicLabel(t)}</span></li>`).join("")}
        ${Object.values(mentions).sort((a, b) => b.n - a.n).map(w => `<li class="row"><span>${esc(w.name)}</span><span class="muted">in ${w.n} test log(s)</span></li>`).join("")}
        ${!weakFlagged.length && !Object.keys(mentions).length ? `<li class="empty">No weak topics recorded yet.</li>` : ""}
      </ul></div>`;

  document.getElementById("rv-subject").onchange = e => { st.subject = e.target.value; Views.revision(); };
  view.querySelectorAll("[data-today]").forEach(b => (b.onclick = () => {
    const id = b.closest("[data-id]").dataset.id;
    Store.updateTopic(id, { lastRevised: today, ...(Store.getTopic(id).status === "Needs Revision" ? { status: "Completed" } : {}) });
    Views.revision();
  }));
  view.querySelectorAll("[data-last]").forEach(i => (i.onchange = () => {
    Store.updateTopic(i.closest("[data-id]").dataset.id, { lastRevised: i.value }); Views.revision();
  }));
};
