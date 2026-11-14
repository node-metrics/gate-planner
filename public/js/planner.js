/* planner.js — create study plans, see daily/weekly/monthly schedules, reschedule unfinished topics. */
const PlannerState = { range: "week", subject: "s1", chapter: "s1-c1", start: "", end: "", per: "", setDeadline: true };

/* Spread topic ids over start..end. perDay is optional; if empty, topics are spread evenly. */
function distribute(ids, start, end, perDay) {
  const days = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  const per = perDay > 0 ? perDay : Math.max(1, Math.ceil(ids.length / days.length));
  const items = ids.map((id, i) => ({ id, date: days[Math.min(Math.floor(i / per), days.length - 1)] }));
  return { items, overflow: per * days.length < ids.length ? ids.length - per * days.length : 0 };
}
const topicLabel = t => `${esc(Syllabus.subject(t.subjectId).name)} · ${esc(Syllabus.chapter(t.chapterId).name)}`;

Views.planner = function () {
  const st = PlannerState, today = todayStr();
  if (!st.start) st.start = today;
  const subj = Syllabus.subject(st.subject);
  if (!Syllabus.chapter(st.chapter) || Syllabus.chapter(st.chapter).subjectId !== st.subject) st.chapter = subj.chapters[0].id;
  const ch = Syllabus.chapter(st.chapter);
  const open = ch.topics.filter(t => !Store.isDone(t.id));

  const span = { day: 1, week: 7, month: 30 }[st.range];
  const last = addDays(today, span - 1);
  const planned = Syllabus.topics.filter(t => { const d = Store.getTopic(t.id); return d.plannedDate && d.plannedDate >= today && d.plannedDate <= last; })
    .sort((a, b) => Store.getTopic(a.id).plannedDate.localeCompare(Store.getTopic(b.id).plannedDate));
  const overdue = Syllabus.topics.filter(t => { const d = Store.getTopic(t.id); return d.plannedDate && d.plannedDate < today && d.status !== "Completed"; })
    .sort((a, b) => Store.getTopic(a.id).plannedDate.localeCompare(Store.getTopic(b.id).plannedDate));

  const row = t => { const d = Store.getTopic(t.id); const done = d.status === "Completed"; return `
    <li class="plan-row ${done ? "is-done" : ""}" data-id="${t.id}">
      <input type="checkbox" data-done ${done ? "checked" : ""} aria-label="Mark completed">
      <span class="grow"><a href="#/chapter/${t.chapterId}">${esc(t.name)}</a><div class="muted">${topicLabel(t)}</div></span>
      <input type="date" data-plan-date value="${d.plannedDate}" aria-label="Planned date"></li>`; };

  const byDate = {};
  planned.forEach(t => (byDate[Store.getTopic(t.id).plannedDate] ||= []).push(t));

  view.innerHTML = `
    <h1>Planner</h1>
    <p class="muted">Pick topics, choose your own dates, and the planner spreads them across the days.</p>

    <div class="card">
      <h2>Create a plan</h2>
      <form id="plan-form" class="form">
        <label>Subject<select id="pl-subject">${Syllabus.subjects.map(s => `<option value="${s.id}" ${s.id === st.subject ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>
        <label>Chapter<select id="pl-chapter">${subj.chapters.map(c => `<option value="${c.id}" ${c.id === st.chapter ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
        <div class="wide">
          ${open.length ? `<label class="check"><input type="checkbox" id="pl-all" checked> Select all topics</label>
          ${open.map(t => `<label class="check"><input type="checkbox" name="pl-topic" value="${t.id}" checked> ${esc(t.name)}</label>`).join("")}`
            : `<p class="empty">Every topic in this chapter is completed.</p>`}
        </div>
        <label>Start date<input type="date" id="pl-start" value="${st.start}" required></label>
        <label>Target completion date<input type="date" id="pl-end" value="${st.end}" required></label>
        <label>Topics per day (optional)<input type="number" id="pl-per" min="1" value="${st.per}" placeholder="auto"></label>
        <label class="check"><input type="checkbox" id="pl-dl" ${st.setDeadline ? "checked" : ""}> Also set the target date as the chapter deadline</label>
        <div class="wide"><button type="submit" ${open.length ? "" : "disabled"}>Create plan</button></div>
      </form>
    </div>

    ${overdue.length ? `
    <div class="card" style="margin-top:14px">
      <div class="row"><h2>Overdue (${overdue.length})</h2></div>
      <ul class="list">${overdue.map(row).join("")}</ul>
      <form id="resched-form" class="form inline">
        <label>New start date<input type="date" id="rs-start" value="${today}" required></label>
        <label>Topics per day<input type="number" id="rs-per" min="1" value="3" required></label>
        <button type="submit">Reschedule all overdue</button>
      </form>
    </div>` : ""}

    <div class="card" style="margin-top:14px">
      <div class="row"><h2>Schedule</h2>
        <div class="tabs">${[["day", "Daily"], ["week", "Weekly"], ["month", "Monthly"]].map(([k, l]) => `<button type="button" data-range="${k}" class="${st.range === k ? "on" : ""}">${l}</button>`).join("")}</div>
      </div>
      ${planned.length ? Object.keys(byDate).sort().map(d => `
        <h3 class="day-head">${fmtDate(d)}${d === today ? " (today)" : ""}</h3><ul class="list">${byDate[d].map(row).join("")}</ul>`).join("")
        : `<p class="empty">Nothing planned in this range.</p>`}
    </div>`;

  /* ---- events ---- */
  const $ = id => document.getElementById(id);
  const keep = () => { st.start = $("pl-start").value; st.end = $("pl-end").value; st.per = $("pl-per").value; st.setDeadline = $("pl-dl").checked; };
  $("pl-subject").onchange = e => { keep(); st.subject = e.target.value; Views.planner(); };
  $("pl-chapter").onchange = e => { keep(); st.chapter = e.target.value; Views.planner(); };
  if ($("pl-all")) $("pl-all").onchange = e => view.querySelectorAll('[name="pl-topic"]').forEach(c => (c.checked = e.target.checked));

  $("plan-form").onsubmit = async e => {
    e.preventDefault(); keep();
    const ids = [...view.querySelectorAll('[name="pl-topic"]:checked')].map(c => c.value);
    if (!ids.length) return toast("Select at least one topic.");
    if (st.end < st.start) return toast("The target date must be on or after the start date.");
    const { items, overflow } = distribute(ids, st.start, st.end, Number(st.per));
    await guard(async () => {
      await Store.bulkTopics(items.map(i => ({ id: i.id, patch: { plannedDate: i.date, deadline: st.end } })), `Planned ${ids.length} topic(s) in ${ch.name}`);
      if (st.setDeadline) Store.updateChapter(ch.id, { deadline: st.end });
    });
    toast(overflow ? `Plan created, but ${overflow} topic(s) did not fit and were put on the target date.` : "Plan created.");
    st.end = ""; st.per = ""; Views.planner();
  };

  const rs = $("resched-form");
  if (rs) rs.onsubmit = async e => {
    e.preventDefault();
    const start = $("rs-start").value, per = Number($("rs-per").value);
    const end = addDays(start, Math.ceil(overdue.length / per) - 1);
    const { items } = distribute(overdue.map(t => t.id), start, end, per);
    await guard(() => Store.bulkTopics(items.map(i => ({ id: i.id, patch: { plannedDate: i.date } })), `Rescheduled ${items.length} overdue topic(s)`));
    Views.planner();
  };

  view.querySelectorAll("[data-range]").forEach(b => (b.onclick = () => { st.range = b.dataset.range; Views.planner(); }));
  view.querySelectorAll("[data-done]").forEach(c => (c.onchange = () => { Store.updateTopic(c.closest("[data-id]").dataset.id, { status: c.checked ? "Completed" : "Not Started" }); Views.planner(); }));
  view.querySelectorAll("[data-plan-date]").forEach(i => (i.onchange = () => { Store.updateTopic(i.closest("[data-id]").dataset.id, { plannedDate: i.value }); Views.planner(); }));
};
