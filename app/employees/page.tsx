"use client";
import { createWorkspaceRows, WorkspaceSaveError } from "@/lib/workspace-create";
import { useRecordDraft } from "@/components/RecordDrafts";
import { validAmount } from "@/lib/record-amounts";
import InvitationStatus from "@/components/InvitationStatus";
import EmployeePermissions from "@/components/EmployeePermissions";
import TeamAccess from "@/components/TeamAccess";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import {useWorkspace} from "@/lib/use-workspace";
import { Modal } from "@/components/ui/Modal";
import { Confirm } from "@/components/ui/Confirm";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { money } from "@/lib/utils";
import { UserCog, Plus, Pencil, Trash2, Mail, Phone } from "lucide-react";
import type { Employee } from "@/lib/types";
import { useBusinessCurrency, useBusinessRole } from "@/lib/business-context";

const empty = { name: "", email: "", phone: "", role: "Technician", hourly_rate: 0, active: true, working_start:"08:00", working_end:"17:00" };

export default function EmployeesPage() {
  const { push } = useToast();
  const currency = useBusinessCurrency();
  const role = useBusinessRole();
  const {db:supabase,workspace}=useWorkspace();
  const scope=workspace?`${workspace.userId}:${workspace.id}:${role}`:"";const liveScope=useRef(scope);liveScope.current=scope;
  const requestSequence=useRef(0),saveLock=useRef(false);
  const [loadError,setLoadError]=useState("");
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Employee[]>([]);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState<any>(empty);
  const draft = useRecordDraft("employee",modal&&!editing,form);
  const [saveError,setSaveError]=useState("");
  const [saving, setSaving] = useState(false);
  const [delTarget, setDelTarget] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("employee");
  const [inviting, setInviting] = useState(false);

  async function load(){if(!workspace||liveScope.current!==scope)return;const sequence=++requestSequence.current;setLoading(true);setLoadError("");const {data,error}=await supabase.from("employees").select("*").eq("business_id",workspace.id).order("created_at",{ascending:false});if(sequence!==requestSequence.current||liveScope.current!==scope)return;if(error)setLoadError("Unable to load employees. Please retry.");else setItems(data||[]);setLoading(false);}
  useEffect(()=>{setItems([]);setModal(false);setEditing(null);setDelTarget(null);setLoading(true);if(workspace)void load();return()=>{requestSequence.current++};},[scope]);

  async function sendInvite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setInviting(true);
    const { data, error } = await supabase.functions.invoke("invite-employee", {
      body: { email: inviteEmail.trim().toLowerCase(), role: inviteRole },
    });
    if (error || data?.error) {
      push(data?.error || error?.message || "Could not send invitation", "error");
    } else {
      push(data?.message || "Invitation sent");
      setInviteEmail("");
      setInviteRole("employee");
    }
    setInviting(false);
  }

  function openNew() { if(saveLock.current)return; setSaveError(""); setEditing(null); setForm(draft.restore({...empty,draftIds:[crypto.randomUUID()]})); setModal(true); }
  function openEdit(e: Employee) {
    setSaveError("");
    setEditing(e);
    setForm({ name: e.name, email: e.email || "", phone: e.phone || "", role: e.role, hourly_rate: e.hourly_rate, active: e.active,working_start:e.working_start?.slice(0,5)||"08:00",working_end:e.working_end?.slice(0,5)||"17:00" });
    setModal(true);
  }

  function closeForm() { if (!saveLock.current) setModal(false); }

  async function save() {
    if(saveLock.current)return;
    setSaveError("");
    if(!workspace||liveScope.current!==scope){setSaveError("Workspace changed. Reopen this form.");return;}
    if(!["owner","admin","manager"].includes(workspace.role)){setSaveError("You don't have permission to save this record.");return;}
    if(!form.name.trim()){setSaveError("Enter an employee name");return;}
    if(!validAmount(Number(form.hourly_rate))){setSaveError("Enter a non-negative hourly rate with up to two decimal places.");return;}
    if(!form.working_start||!form.working_end||form.working_start>=form.working_end){setSaveError("Working start must precede working end");return;}
    saveLock.current=true;setSaving(true);
    try{
    const { data: { user } } = await supabase.auth.getUser();
    if(!user||user.id!==workspace.userId||liveScope.current!==scope){setSaveError("Session or workspace changed. Reopen the record.");return;}
    const {email,phone,role,active,working_start,working_end} = form;
    const payload = { name:form.name.trim(), email, phone, role, active, working_start, working_end, hourly_rate: Number(form.hourly_rate) };
    if (editing) {
      const {data,error}=await supabase.from("employees").update(payload).eq("business_id",workspace.id).eq("id",editing.id).select("id").maybeSingle();
      if(liveScope.current!==scope)return;
      if(error||!data)setSaveError(error?.message||"Employee changed or access unavailable. Refresh and try again.");
      else { setItems((p) => p.map((x) => (x.id === editing.id ? { ...x, ...payload } : x))); push("Employee updated"); setModal(false); }
    } else {
      const ids = form.draftIds;
      setForm({...form,attempted:true});
      const [data] = await createWorkspaceRows(supabase, "employees", [
        { ...payload,id:ids[0],user_id:user.id,business_id:workspace.id }
      ],ids,!!form.attempted);
      if(liveScope.current!==scope)return;
      setItems(p=>[data,...p.filter(row=>row.id!==data.id)]);
      draft.clear();push("Employee added");setModal(false);
    }
    }catch(error){
      if(liveScope.current===scope)setSaveError(error instanceof WorkspaceSaveError ? error.message : "Could not confirm the save. Check Employees before retrying.");
    }finally{saveLock.current=false;setSaving(false);}
  }

  async function confirmDelete() {
    if(!delTarget||!workspace||!["owner","admin","manager"].includes(workspace.role)||deleting||liveScope.current!==scope)return;
    setDeleting(true);
    const {data,error}=await supabase.from("employees").delete().eq("business_id",workspace.id).eq("id",delTarget.id).select("id").maybeSingle();
    if(liveScope.current!==scope){setDeleting(false);return;}
    if(error||!data)push(error?.message||"Employee changed or access unavailable. Refresh and try again.","error");
    else { setItems((p) => p.filter((x) => x.id !== delTarget.id)); push("Employee deleted"); }
    setDeleting(false);
    setDelTarget(null);
  }

  if (role === "loading") {
    return <div className="card h-40 animate-pulse" />;
  }

  if (role === "employee") {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-semibold">Access restricted</h1>
        <p className="text-sm text-slate-500 mt-2">Employee accounts do not have permission to manage the team.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Employees</h1>
          <p className="text-sm text-slate-500 mt-1">Assign jobs to your team.</p>
        </div>
        <button className="btn-primary self-start sm:self-auto" onClick={openNew}><Plus className="h-4 w-4" /> Add employee</button>
      </div>

      <form onSubmit={sendInvite} className="card p-4 space-y-3">
        <div>
          <h2 className="font-semibold">Invite an employee to sign in</h2>
          <p className="text-xs text-slate-500 mt-1">
            Add their employee profile below first, using the same email address, then send their secure workspace invitation.
          </p>
        </div>
        <div className="grid sm:grid-cols-[1fr_160px_auto] gap-2">
          <input
            className="input"
            type="email"
            required
            placeholder="employee@company.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
          />
          <select className="input" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
            <option value="employee">Employee</option>
            {["owner","admin"].includes(role)&&<option value="manager">Manager</option>}
          </select>
          <button className="btn-secondary" type="submit" disabled={inviting}>
            {inviting ? "Sending..." : "Send invitation"}
          </button>
        </div>
      </form>

      <div className="flex flex-wrap gap-2"><Link href="/schedule" className="btn-secondary">Team schedule</Link><Link href="/employee-performance" className="btn-secondary">Performance dashboard</Link></div><details className="card p-4"><summary className="font-semibold cursor-pointer">Team accounts & permissions</summary><div className="mt-4 space-y-3"><InvitationStatus/><TeamAccess/><EmployeePermissions/></div></details>
      {loadError ? (<div className="card space-y-3" role="alert"><p>{loadError}</p><button className="btn-secondary" onClick={()=>void load()}>Retry</button></div>) : loading ? (
        <div className="space-y-2">{[...Array(4)].map((_, i) => <div key={i} className="card h-16 animate-pulse" />)}</div>
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState icon={<UserCog className="h-6 w-6" />} title="No employees yet" description="Add your team to start assigning jobs."
            action={<button className="btn-primary" onClick={openNew}><Plus className="h-4 w-4" /> Add employee</button>} />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-slate-100">
            {items.map((e) => (
              <li key={e.id} className="p-4 flex flex-wrap items-center gap-3 group">
                <div className="w-9 h-9 rounded-full bg-brand-50 text-brand-700 grid place-items-center text-sm font-bold shrink-0">
                  {e.name[0]?.toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{e.name} {!e.active && <span className="badge bg-slate-100 text-slate-500 ml-1">Inactive</span>}</p>
                  <p className="text-xs text-slate-500">{e.role} · {money(e.hourly_rate, currency)}/hr · {e.working_start?.slice(0,5)||"08:00"}–{e.working_end?.slice(0,5)||"17:00"}</p>
                </div>
                <div className="hidden sm:flex items-center gap-3 text-xs text-slate-500">
                  {e.email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{e.email}</span>}
                  {e.phone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{e.phone}</span>}
                </div>
                <div className="flex w-full justify-end sm:w-auto gap-1"><Link className="btn-secondary" href={"/jobs?employee="+encodeURIComponent(e.id)}>Jobs</Link>
                  <button className="min-w-11 min-h-11 grid place-items-center rounded hover:bg-slate-100" aria-label={"Edit "+e.name} onClick={() => openEdit(e)}><Pencil className="h-3.5 w-3.5" /></button>
                  <button className="min-w-11 min-h-11 grid place-items-center rounded hover:bg-red-50 text-red-600" aria-label={"Delete "+e.name} onClick={() => setDelTarget(e)}><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Modal error={saveError} open={modal} onClose={closeForm} title={editing ? "Edit employee" : "Add employee"}
        footer={<>{!editing&&<button className="btn-secondary" disabled={saving} onClick={()=>{draft.clear();setModal(false)}}>Discard draft</button>}<button className="btn-secondary" disabled={saving} onClick={closeForm}>{editing?"Cancel":"Keep draft & close"}</button>
          <button className="btn-primary fh-save-record" onClick={save} disabled={saving}>{saving ? "Saving..." : "Save"}</button></>}>
        <fieldset className="min-w-0 space-y-3" disabled={saving} onChangeCapture={()=>setSaveError("")}>
          {!editing&&<p className="text-xs text-slate-500">Unfinished employee details stay in this session. Signing out or refreshing clears them.</p>}
          <div><label htmlFor="employee-name" className="label">Name *</label><input id="employee-name" required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="grid sm:grid-cols-2 gap-3"><label className="label">Working start<input className="input" type="time" value={form.working_start} onChange={e=>setForm({...form,working_start:e.target.value})}/></label><label className="label">Working end<input className="input" type="time" value={form.working_end} onChange={e=>setForm({...form,working_end:e.target.value})}/></label></div>
          <div><label className="label">Email</label><input className="input" type="email" aria-label="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><label className="label">Phone</label><input className="input" type="tel" aria-label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Role</label><input className="input" aria-label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} /></div>
            <div><label className="label">Hourly rate ({currency})</label><input className="input" type="number" min="0" inputMode="decimal" aria-label="Hourly rate" step="0.01" value={form.hourly_rate} onChange={(e) => setForm({ ...form, hourly_rate: e.target.value })} /></div>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Active</label>
        </fieldset>
      </Modal>

      <Confirm open={!!delTarget} onClose={() => setDelTarget(null)} onConfirm={confirmDelete} loading={deleting}
        title="Delete employee?" message={`Remove "${delTarget?.name}"? Remove sign-in access separately using Team account access. Records linked to timesheets may prevent deletion.`} />
    </div>
  );
}
