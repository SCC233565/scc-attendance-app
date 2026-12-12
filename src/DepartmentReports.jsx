import React, { useState, useEffect, useMemo } from "react";
import { Loader2, CheckCircle2, AlertTriangle, Copy, Check, Download, Trash2, ChevronDown, RefreshCw } from "lucide-react";
import Papa from "papaparse";
import { supabase, supabaseUrl, supabaseAnonKey } from "./supabaseClient";

/* ---- Monthly Departmental Reports ----
   - /dr/<token>  : public form (no login). Department leaders pick their department and submit.
                    Goes through two token-checked database functions (report_departments, submit_department_report).
   - Reports tab  : admin-only list inside the Reports page (DepartmentReportsView). Row-level security
                    means only admins can read these rows. */

// [column, label, type (t text | a textarea | n number | m month | s select), required]
const SECTIONS = [
  ["Section 1 — General Information", [["department_id", "Department name", "s", 1], ["report_month", "Reporting month", "m", 1], ["leader_name", "Department leader’s name", "t", 1]]],
  ["Section 2 — Departmental Activities", [["activities", "Activities carried out this month", "a", 1], ["major_assignments", "Major assignments completed", "a"], ["activities_not_completed", "Activities that were not completed", "a"]]],
  ["Section 3 — Workers and Attendance", [["active_workers", "Total number of active workers", "n", 1], ["new_workers", "Number of new workers", "n"], ["inactive_workers", "Number of inactive workers", "n"], ["workers_commitment", "Workers’ commitment and punctuality", "a"]]],
  ["Section 4 — Achievements and Performance", [["major_achievements", "Major achievements", "a"], ["targets_accomplished", "Targets accomplished", "a"], ["testimonies", "Notable testimonies or successes", "a"]]],
  ["Section 5 — Challenges", [["challenges", "Challenges encountered", "a"], ["how_handled", "How the department handled them", "a"], ["needs_intervention", "Solutions requiring leadership intervention", "a"]]],
  ["Section 6 — Financial and Material Accountability", [["budget_allocated", "Budget allocated (₦)", "n"], ["total_expenditure", "Total expenditure (₦)", "n"], ["materials_available", "Materials and equipment available", "a"], ["additional_resources", "Additional resources needed", "a"]]],
  ["Section 7 — Next Month’s Plans", [["next_activities", "Proposed activities", "a"], ["next_targets", "Targets for next month", "a"], ["expected_outcomes", "Expected outcomes", "a"]]],
  ["Section 8 — Support from Leadership", [["support_required", "Support required", "a"], ["recommendations", "Recommendations", "a"], ["additional_comments", "Additional comments", "a"]]]
];
const FIELDS = SECTIONS.flatMap((s) => s[1]);
const DETAIL_FIELDS = FIELDS.slice(3); // everything after department / month / leader

const inputCls = "w-full border border-[#E9E2CC] rounded-md px-3 py-2.5 text-sm bg-white";
const btnCls = "w-full bg-[#4A0E52] hover:bg-[#63177A] text-white rounded-md py-2.5 text-sm text-center flex items-center justify-center gap-2 disabled:opacity-60";
const thisMonth = () => new Date().toISOString().slice(0, 7);
const monthLabel = (d) => new Date(d + "T00:00:00").toLocaleDateString(undefined, { month: "long", year: "numeric" });

async function rpc(fn, body) {
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}` },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const m = data.message || "";
      if (m.includes("invalid_link")) return { ok: false, closed: true };
      if (m.includes("too_many")) return { ok: false, error: "Too many reports are being submitted right now. Please try again in a few minutes." };
      if (m.includes("missing_fields")) return { ok: false, error: "Please fill in the department, month and your name." };
      return { ok: false, error: "Something went wrong. Please try again." };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: "No internet connection. Please try again." };
  }
}

function Shell({ children }) {
  return (
    <div className="min-h-screen bg-[#F7F3E9] flex items-start justify-center p-4 pt-8">
      <div className="w-full max-w-xl">
        <div className="bg-[#4A0E52] rounded-t-lg px-5 py-4 flex items-center gap-3">
          <img src="/logo.png" alt="SCC" style={{ maxHeight: "44px", maxWidth: "130px", width: "auto", height: "auto" }} />
        </div>
        <div className="bg-white rounded-b-lg border border-[#E9E2CC] border-t-0 p-6">{children}</div>
      </div>
    </div>
  );
}

/* ================= PUBLIC FORM (/dr/<token>) ================= */
export function PublicReportPage({ token }) {
  const [depts, setDepts] = useState(null);
  const [closed, setClosed] = useState(false);
  const [vals, setVals] = useState({ report_month: thisMonth() });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  useEffect(() => {
    (async () => {
      const r = await rpc("report_departments", { p_token: token });
      if (r.ok) setDepts(r.data); else if (r.closed) setClosed(true); else setError(r.error);
    })();
  }, [token]);

  const set = (k, v) => setVals((p) => ({ ...p, [k]: v }));

  const submit = async () => {
    const missing = FIELDS.find(([k, , , req]) => req && !String(vals[k] ?? "").trim());
    if (missing) { setError(`Please fill in: ${missing[1]}`); return; }
    setBusy(true); setError("");
    const payload = {};
    FIELDS.forEach(([k, , t]) => {
      const v = String(vals[k] ?? "").trim();
      payload[k] = t === "n" ? (v === "" ? 0 : Number(v)) : v;
    });
    payload.report_month = payload.report_month + "-01";
    const r = await rpc("submit_department_report", { p_token: token, p_data: payload });
    setBusy(false);
    if (r.ok) setDone(vals.leader_name); else if (r.closed) setClosed(true); else setError(r.error);
  };

  if (closed) return <Shell><p className="text-sm text-red-600 flex items-start gap-1.5"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> This report link is not valid or has been closed. Please ask the church office for the correct link.</p></Shell>;
  if (done) return (
    <Shell>
      <div className="text-center py-6">
        <CheckCircle2 className="w-10 h-10 text-green-600 mx-auto mb-3" />
        <h1 className="font-display text-xl text-[#4A0E52] mb-1">Report submitted</h1>
        <p className="text-sm text-gray-500 mb-5">Thank you, {done}. Your departmental report has been received.</p>
        <button className="text-sm text-[#4A0E52] underline" onClick={() => { setDone(null); setVals({ report_month: thisMonth() }); }}>Submit another report</button>
      </div>
    </Shell>
  );
  if (!depts && !error) return <Shell><div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#4A0E52]" /></div></Shell>;

  return (
    <Shell>
      <div className="text-center mb-2">
        <p className="text-xs tracking-widest text-gray-500">SUPERNATURAL CITY CHURCH</p>
        <h1 className="font-display text-xl text-[#4A0E52]">Monthly Departmental Report</h1>
        <p className="text-sm text-gray-500 italic">Raising Kings, Priests, and Prophets</p>
      </div>
      {SECTIONS.map(([title, fs]) => (
        <div key={title} className="border border-[#E9E2CC] rounded-lg p-4 mt-4">
          <h2 className="text-sm font-medium text-[#4A0E52] mb-1">{title}</h2>
          {fs.map(([k, label, t, req]) => (
            <div key={k} className="mt-3">
              <label className="block text-sm font-medium mb-1">{label}{req ? <span className="text-red-600"> *</span> : null}</label>
              {t === "s" ? (
                <select className={inputCls} value={vals[k] || ""} onChange={(e) => set(k, e.target.value)}>
                  <option value="">Choose your department</option>
                  {(depts || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              ) : t === "a" ? (
                <textarea className={inputCls + " min-h-[88px]"} value={vals[k] || ""} onChange={(e) => set(k, e.target.value)} />
              ) : (
                <input className={inputCls} type={t === "n" ? "number" : t === "m" ? "month" : "text"} min={t === "n" ? 0 : undefined} inputMode={t === "n" ? "decimal" : undefined}
                  value={vals[k] ?? ""} onChange={(e) => set(k, e.target.value)} />
              )}
            </div>
          ))}
          {title.startsWith("Section 1") && (
            <div className="mt-3">
              <label className="block text-sm font-medium mb-1">Date of submission</label>
              <input className={inputCls + " bg-gray-50"} disabled value={new Date().toLocaleDateString()} />
            </div>
          )}
        </div>
      ))}
      {error && <p className="text-sm text-red-600 flex items-start gap-1.5 mt-4"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {error}</p>}
      <button className={btnCls + " mt-4"} onClick={submit} disabled={busy || !depts}>
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Submit report
      </button>
      <p className="text-xs text-gray-400 text-center mt-4">End of form — Thank you for submitting your departmental report.</p>
    </Shell>
  );
}

/* ================= ADMIN TAB (inside Reports) ================= */
export function DepartmentReportsView() {
  const [rows, setRows] = useState(null);
  const [link, setLink] = useState(null);
  const [err, setErr] = useState("");
  const [month, setMonth] = useState("");
  const [dept, setDept] = useState("All");
  const [openId, setOpenId] = useState(null);
  const [copied, setCopied] = useState(false);

  const load = async () => {
    setErr("");
    const [r, l] = await Promise.all([
      supabase.from("department_reports").select("*, departments(name)").order("report_month", { ascending: false }).order("created_at", { ascending: false }),
      supabase.from("report_link").select("token, open").eq("id", 1).maybeSingle()
    ]);
    if (r.error) setErr(r.error.message); else setRows(r.data || []);
    setLink(l.data || null);
  };
  useEffect(() => { load(); }, []);

  const url = link ? `${window.location.origin}/dr/${link.token}` : "";
  const deptNames = useMemo(() => [...new Set((rows || []).map((r) => r.departments?.name).filter(Boolean))].sort(), [rows]);
  const shown = (rows || []).filter((r) => (!month || r.report_month.startsWith(month)) && (dept === "All" || r.departments?.name === dept));

  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* ignore */ } };
  const toggleOpen = async () => { await supabase.from("report_link").update({ open: !link.open, updated_at: new Date().toISOString() }).eq("id", 1); load(); };
  const newLink = async () => {
    if (!window.confirm("Make a new link? The old link will stop working and you will need to send the new one to leaders.")) return;
    await supabase.from("report_link").update({ token: crypto.randomUUID().replace(/-/g, ""), open: true, updated_at: new Date().toISOString() }).eq("id", 1);
    load();
  };
  const remove = async (r) => {
    if (!window.confirm(`Delete the ${r.departments?.name || ""} report for ${monthLabel(r.report_month)}?`)) return;
    await supabase.from("department_reports").delete().eq("id", r.id);
    load();
  };
  const exportCsv = () => {
    const data = shown.map((r) => {
      const o = { Department: r.departments?.name || "", Month: r.report_month.slice(0, 7), Leader: r.leader_name };
      DETAIL_FIELDS.forEach(([k, label]) => { o[label] = r[k]; });
      o["Submitted at"] = r.created_at;
      return o;
    });
    const blob = new Blob(["\ufeff" + Papa.unparse(data)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `department-reports${month ? "-" + month : ""}.csv`;
    a.click();
  };

  return (
    <div>
      <div className="bg-white border border-[#E9E2CC] rounded-lg p-4 mb-4">
        <p className="text-sm font-medium text-[#4A0E52] mb-1">Link for department leaders</p>
        <p className="text-xs text-gray-500 mb-3">Send this link to your leaders. They choose their department, fill the form and submit. No login needed.</p>
        {link ? (
          <>
            <input readOnly value={url} onClick={(e) => e.target.select()} className={inputCls + " text-xs"} />
            <div className="flex flex-wrap gap-2 mt-2">
              <button onClick={copy} className="inline-flex items-center gap-1.5 text-xs border border-[#E9E2CC] rounded-md px-3 py-1.5 bg-white">{copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copied ? "Copied" : "Copy link"}</button>
              <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs border border-[#E9E2CC] rounded-md px-3 py-1.5 bg-white">Open form</a>
              <button onClick={toggleOpen} className="text-xs border border-[#E9E2CC] rounded-md px-3 py-1.5 bg-white">{link.open ? "Close link" : "Reopen link"}</button>
              <button onClick={newLink} className="inline-flex items-center gap-1.5 text-xs border border-[#E9E2CC] rounded-md px-3 py-1.5 bg-white"><RefreshCw className="w-3.5 h-3.5" /> New link</button>
            </div>
            <p className={`text-xs mt-2 ${link.open ? "text-green-700" : "text-red-600"}`}>{link.open ? "Link is open: anyone with it can submit a report." : "Link is closed: nobody can submit."}</p>
          </>
        ) : <p className="text-xs text-gray-400">{rows === null ? "Loading…" : "Link not available."}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="border border-[#E9E2CC] rounded-md px-2 py-1.5 text-sm bg-white" />
        <select value={dept} onChange={(e) => setDept(e.target.value)} className="border border-[#E9E2CC] rounded-md px-2 py-1.5 text-sm bg-white">
          <option value="All">All departments</option>
          {deptNames.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        {(month || dept !== "All") && <button onClick={() => { setMonth(""); setDept("All"); }} className="text-xs text-[#4A0E52] underline">Clear</button>}
        <button onClick={exportCsv} disabled={!shown.length} className="ml-auto inline-flex items-center gap-1.5 text-xs border border-[#E9E2CC] rounded-md px-3 py-1.5 bg-white disabled:opacity-50"><Download className="w-3.5 h-3.5" /> Export CSV</button>
      </div>

      {err && <p className="text-sm text-red-600 mb-3">{err}</p>}
      {rows === null && !err && <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#4A0E52]" /></div>}
      {rows && <p className="text-xs text-gray-500 mb-2">{shown.length} report{shown.length === 1 ? "" : "s"}</p>}
      {rows && !shown.length && <p className="text-sm text-gray-400 text-center py-8">No department reports yet.</p>}

      <div className="space-y-2">
        {shown.map((r) => {
          const open = openId === r.id;
          return (
            <div key={r.id} className="bg-white border border-[#E9E2CC] rounded-lg">
              <div onClick={() => setOpenId(open ? null : r.id)} className="flex items-center gap-3 p-3 cursor-pointer">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{r.departments?.name || "Department"} — {monthLabel(r.report_month)}</p>
                  <p className="text-xs text-gray-500 truncate">{r.leader_name} · submitted {new Date(r.created_at).toLocaleDateString()} · {r.active_workers} active workers</p>
                </div>
                {r.needs_intervention?.trim() && <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 shrink-0">Needs leadership</span>}
                <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`} />
              </div>
              {open && (
                <div className="border-t border-[#E9E2CC] p-3">
                  {DETAIL_FIELDS.map(([k, label]) => {
                    const v = r[k];
                    if (v === "" || v === null || v === undefined || (typeof v === "number" && v === 0 && !["active_workers"].includes(k))) return null;
                    return (
                      <div key={k} className="mb-3">
                        <p className="text-xs font-medium text-[#4A0E52]">{label}</p>
                        <p className="text-sm whitespace-pre-wrap">{typeof v === "number" && k.match(/budget|expenditure/) ? "₦" + v.toLocaleString() : String(v)}</p>
                      </div>
                    );
                  })}
                  <button onClick={() => remove(r)} className="inline-flex items-center gap-1.5 text-xs text-red-600 mt-1"><Trash2 className="w-3.5 h-3.5" /> Delete this report</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
