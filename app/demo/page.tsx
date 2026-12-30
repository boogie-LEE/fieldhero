"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const sample = [
  { id: 1, title: "Install water pump", customer: "Sample Farm", status: "scheduled" },
  { id: 2, title: "Service air conditioner", customer: "Sample Office", status: "in-progress" },
  { id: 3, title: "Inspect electrical panel", customer: "Sample Workshop", status: "completed" },
];

export default function Demo() {
  const [jobs, setJobs] = useState(sample);
  const [title, setTitle] = useState("");
  const [tab, setTab] = useState("jobs");
  const latestStatus = useRef<HTMLSelectElement>(null);
  const revealNewJob = useRef(false);

  useEffect(() => {
    // Only move focus on creation. Status changes and tab switches must stay put.
    if (!revealNewJob.current) return;
    revealNewJob.current = false;
    const status = latestStatus.current;
    status?.focus({ preventScroll: true });
    status?.parentElement?.scrollIntoView({ block: "nearest" });
  }, [jobs]);

  const totals = [
    ["Jobs", jobs.length],
    ["Completed", jobs.filter(j => j.status === "completed").length],
    ["Sample customers", 3],
  ] as const;

  return (
    <main className="fh-public min-h-screen">
      <div className="max-w-5xl mx-auto p-5 sm:p-10 space-y-5">
        <header className="flex justify-between flex-wrap gap-3">
          <Link href="/" className="font-bold text-xl">FieldHero</Link>
          <Link href="/signup" className="btn-primary">Create real workspace</Link>
        </header>
        <section className="rounded-2xl bg-blue-700 text-white p-6">
          <p className="text-xs uppercase tracking-widest">Interactive demo • fictional data</p>
          <h1 className="text-3xl font-bold mt-2">Sample Field Services</h1>
          <p className="mt-2">Explore without registration. Changes exist only in this browser tab and never enter production records.</p>
        </section>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {totals.map(([label, value]) => (
            <section key={label} className="card min-w-0 p-2 sm:p-4 [overflow-wrap:anywhere]">
              <p className="text-xs">{label}</p>
              <strong className="text-2xl">{value}</strong>
            </section>
          ))}
        </div>
        <div className="flex gap-2 flex-wrap">
          {["jobs", "customers", "invoices"].map(t => (
            <button key={t} aria-pressed={t === tab}
              className={t === tab ? "btn-primary capitalize" : "btn-secondary capitalize"}
              onClick={() => setTab(t)}>{t}</button>
          ))}
          <button className="btn-secondary" onClick={() => {
            setJobs(sample);
            setTitle("");
            setTab("jobs");
          }}>Reset demo</button>
        </div>
        {tab === "jobs" ? (
          <section className="card p-3 sm:p-5 space-y-3">
            <form className="flex flex-wrap gap-2" onSubmit={event => {
              event.preventDefault();
              const name = title.trim();
              if (!name) return;
              revealNewJob.current = true;
              setJobs(old => [...old, {
                id: old.length + 1, title: name, customer: "Sample Farm", status: "scheduled",
              }]);
              setTitle("");
            }}>
              <input aria-label="Sample job title" className="input min-w-0 w-full sm:flex-1 text-base"
                required maxLength={100} pattern={".*\\S.*"} title="Enter a job title with at least one non-space character."
                placeholder="Try creating a job" value={title} onChange={event => setTitle(event.target.value)} />
              <button className="btn-primary">Add sample job</button>
            </form>
            {jobs.map((job, index) => (
              <div key={job.id} className="border-t pt-3 flex flex-wrap items-center justify-between gap-3 scroll-my-4">
                <div className="min-w-0 max-w-full [overflow-wrap:anywhere]">
                  <strong>{job.title}</strong>
                  <p className="text-sm">{job.customer}</p>
                </div>
                <select ref={index === jobs.length - 1 ? latestStatus : null}
                  aria-label={"Status for " + job.title} className="input max-w-44 text-base" value={job.status}
                  onChange={event => {
                    const status = event.target.value;
                    setJobs(old => old.map(item => item.id === job.id ? { ...item, status } : item));
                  }}>
                  {["scheduled", "in-progress", "completed", "cancelled"].map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
            ))}
          </section>
        ) : (
          <section className="card p-5 space-y-3">
            {(tab === "customers"
              ? ["Sample Farm", "Sample Office", "Sample Workshop"]
              : ["DEMO-001 • R1,250 • Paid", "DEMO-002 • R850 • Outstanding", "DEMO-003 • R2,400 • Draft"]
            ).map(item => <p key={item} className="border-b pb-3">{item}</p>)}
          </section>
        )}
        <p className="text-sm text-slate-500">No real customers, payments or employee accounts are created.</p>
      </div>
    </main>
  );
}
