// ExtSettingsTab.jsx — capacity, refund rules, terms, restricted words, staff, background check.
import { useCallback, useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import {
    extPatchSettings, extGetRestricted, extAddRestricted, extDeleteRestricted, extPutStaff, extDeleteStaff, extRunSweep,
} from "../../../utils/adminExtApi.js";
import { INK, MUTED, HAIR, PRIMARY, BAD, GOOD, inputCls, Err, Switch, Field, Card } from "./adminUi.jsx";

export default function ExtSettingsTab({ token, settings, people, flash, onSettings, reloadPeople, refreshSummary }) {
    return (
        <section className="grid gap-3 lg:grid-cols-2">
            <SettingsForm token={token} settings={settings} flash={flash} onSettings={onSettings} />
            <TermsForm token={token} settings={settings} flash={flash} onSettings={onSettings} />
            <RestrictedCard token={token} flash={flash} />
            <StaffCard token={token} people={people} flash={flash} reload={reloadPeople} />
            <SweepCard token={token} flash={flash} refreshSummary={refreshSummary} />
        </section>
    );
}

function SaveButton({ busy, disabled, onClick, label = "Save changes" }) {
    return (
        <button type="button" disabled={disabled || busy} onClick={onClick}
            className="flex min-h-[40px] items-center gap-2 rounded-xl px-5 text-[13.5px] font-bold text-white disabled:opacity-40" style={{ background: PRIMARY }}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{label}
        </button>
    );
}

/* ---------------- capacity + refund numbers ---------------- */

function SettingsForm({ token, settings, flash, onSettings }) {
    const init = () => ({
        backlogCap: String(settings.backlog_cap),
        capacityPausedUntil: settings.capacity_paused_until || "",
        processingFee: String(settings.processing_fee),
        workDonePercent: String(settings.work_done_percent),
        freeRevisions: String(settings.free_revisions),
    });
    const [v, setV] = useState(init);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState(null);
    useEffect(() => { setV(init()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [settings]);
    const dirty = JSON.stringify(v) !== JSON.stringify(init());
    const set = (k) => (e) => setV({ ...v, [k]: e.target.value });

    const save = async () => {
        setBusy(true); setErr(null);
        const res = await extPatchSettings(token, {
            backlogCap: Number(v.backlogCap),
            capacityPausedUntil: v.capacityPausedUntil || null,
            processingFee: Number(v.processingFee),
            workDonePercent: Number(v.workDonePercent),
            freeRevisions: Number(v.freeRevisions),
        });
        setBusy(false);
        if (res?.success) { onSettings(res.settings); flash("Settings saved."); } else setErr(res?.message || "Couldn't save.");
    };

    return (
        <Card title="Capacity and refund rules">
            <div className="grid gap-3">
                <Field label="Most orders in the early stages"
                    hint="Counts New, Contacted, Brief confirmed and Creative in progress. At this number new orders pause and sellers see a notice.">
                    <input type="number" min="1" value={v.backlogCap} onChange={set("backlogCap")} className={inputCls} style={{ borderColor: HAIR }} />
                </Field>
                <Field label="Pause new orders until (date)" hint="Optional. Sellers see this as “Next available start date”. Clear it to reopen.">
                    <input type="date" value={v.capacityPausedUntil} onChange={set("capacityPausedUntil")} className={inputCls} style={{ borderColor: HAIR }} />
                </Field>
                <Field label="Processing fee kept on a 10-day auto-cancel (₹, with GST)">
                    <input type="number" min="0" value={v.processingFee} onChange={set("processingFee")} className={inputCls} style={{ borderColor: HAIR }} />
                </Field>
                <Field label="Share of the service fee kept once creative work started (%)" hint="Used by “By stage” refunds in stages 4 to 7.">
                    <input type="number" min="0" max="100" value={v.workDonePercent} onChange={set("workDonePercent")} className={inputCls} style={{ borderColor: HAIR }} />
                </Field>
                <Field label="Free creative revisions">
                    <input type="number" min="0" max="20" value={v.freeRevisions} onChange={set("freeRevisions")} className={inputCls} style={{ borderColor: HAIR }} />
                </Field>
            </div>
            <Err>{err}</Err>
            <div className="mt-3 flex justify-end"><SaveButton busy={busy} disabled={!dirty} onClick={save} /></div>
        </Card>
    );
}

/* ---------------- terms shown to sellers ---------------- */

function TermsForm({ token, settings, flash, onSettings }) {
    const initText = () => (Array.isArray(settings.terms) ? settings.terms.join("\n") : "");
    const [text, setText] = useState(initText);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState(null);
    useEffect(() => { setText(initText()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [settings]);
    const dirty = text.trim() !== initText().trim();

    const save = async () => {
        const terms = text.split("\n").map((x) => x.trim()).filter(Boolean);
        if (!terms.length) return setErr("Add at least one term.");
        setBusy(true); setErr(null);
        const res = await extPatchSettings(token, { terms });
        setBusy(false);
        if (res?.success) { onSettings(res.settings); flash("Terms saved. Sellers must accept the new wording on their next order."); } else setErr(res?.message || "Couldn't save.");
    };

    return (
        <Card title="Terms sellers accept before paying">
            <p className="mb-2 text-[12.5px]" style={{ color: MUTED }}>
                One term per line. Sellers see these on the Pay step. Changing the wording gives the terms a new version, so orders started with the old wording are refused and the seller accepts again.
                Current version: <b style={{ color: INK }}>{settings.terms_version}</b>.
            </p>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={12} aria-label="Terms, one per line" className={`${inputCls} py-2`} style={{ borderColor: HAIR }} />
            <Err>{err}</Err>
            <div className="mt-3 flex justify-end"><SaveButton busy={busy} disabled={!dirty} onClick={save} label="Save terms" /></div>
        </Card>
    );
}

/* ---------------- restricted words ---------------- */

function RestrictedCard({ token, flash }) {
    const [list, setList] = useState({ loading: true, terms: [], error: null });
    const [f, setF] = useState({ term: "", mode: "review", note: "" });
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState(null);

    const load = useCallback(async () => {
        const res = await extGetRestricted(token);
        if (res?.aborted) return;
        setList(res?.success ? { loading: false, terms: res.terms || [], error: null } : { loading: false, terms: [], error: res?.message || "Couldn't load the list." });
    }, [token]);
    useEffect(() => { load(); }, [load]);

    const add = async () => {
        setBusy(true); setErr(null);
        const res = await extAddRestricted(token, { term: f.term, mode: f.mode, note: f.note });
        setBusy(false);
        if (res?.success) { setF({ term: "", mode: f.mode, note: "" }); flash("Word saved."); load(); } else setErr(res?.message || "Couldn't save.");
    };
    const remove = async (id) => {
        const res = await extDeleteRestricted(token, id);
        if (res?.success) { flash("Word removed."); load(); } else flash(res?.message || "Couldn't remove.");
    };

    return (
        <Card title="Restricted words">
            <p className="mb-2 text-[12.5px]" style={{ color: MUTED }}>
                Checked against the seller's offer, notes, product name and category words when they pay. Whole words only.
                <b> Block</b> refuses the order before any money moves. <b>Check</b> lets it through but flags the order for the team.
            </p>
            <Err>{list.error}</Err>
            {list.loading ? <p className="text-[13px]" style={{ color: MUTED }}>Loading…</p> : (
                <ul className="mb-3 flex max-h-56 flex-wrap gap-1.5 overflow-auto" data-lenis-prevent>
                    {list.terms.length === 0 && <li className="text-[13px]" style={{ color: MUTED }}>No words yet.</li>}
                    {list.terms.map((t) => (
                        <li key={t.id} title={t.note || undefined} className="flex items-center gap-1 rounded-full py-1 pl-3 pr-1.5 text-[12.5px] font-bold"
                            style={{ background: t.mode === "block" ? "#FDECEA" : "#FEF6E7", color: t.mode === "block" ? BAD : "#92600A" }}>
                            {t.term} <span className="font-semibold opacity-70">· {t.mode === "block" ? "block" : "check"}</span>
                            <button type="button" aria-label={`Remove ${t.term}`} onClick={() => remove(t.id)} className="grid h-6 w-6 place-items-center rounded-full hover:bg-black/10"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                        </li>
                    ))}
                </ul>
            )}
            <div className="grid gap-2 sm:grid-cols-[1fr_120px]">
                <input value={f.term} maxLength={40} onChange={(e) => setF({ ...f, term: e.target.value })} placeholder="Word, e.g. tobacco" aria-label="Word" className={inputCls} style={{ borderColor: HAIR }} />
                <select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })} aria-label="What to do" className={inputCls} style={{ borderColor: HAIR }}>
                    <option value="review">Check</option><option value="block">Block</option>
                </select>
            </div>
            <input value={f.note} maxLength={200} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Note for the team (optional)" aria-label="Note" className={`${inputCls} mt-2`} style={{ borderColor: HAIR }} />
            <Err>{err}</Err>
            <div className="mt-3 flex justify-end"><SaveButton busy={busy} disabled={f.term.trim().length < 2} onClick={add} label="Add word" /></div>
        </Card>
    );
}

/* ---------------- marketing team ---------------- */

function StaffCard({ token, people, flash, reload }) {
    const [busyId, setBusyId] = useState(null);
    const [err, setErr] = useState(null);

    const put = async (p, patch) => {
        setBusyId(p.id); setErr(null);
        const cur = p.staff || { role: "executive", on_duty: true };
        const res = await extPutStaff(token, { userId: p.id, role: patch.role ?? cur.role, onDuty: patch.onDuty ?? cur.on_duty });
        setBusyId(null);
        if (res?.success) { flash("Team updated."); reload(); } else setErr(res?.message || "Couldn't save.");
    };
    const remove = async (p) => {
        setBusyId(p.id); setErr(null);
        const res = await extDeleteStaff(token, p.id);
        setBusyId(null);
        if (res?.success) { flash("Removed from the marketing team."); reload(); } else setErr(res?.message || "Couldn't remove.");
    };

    return (
        <Card title="Marketing team">
            <p className="mb-2 text-[12.5px]" style={{ color: MUTED }}>
                New orders go automatically to the executive on duty with the fewest open orders. If nobody is on duty, all admins are notified instead.
            </p>
            <Err>{err}</Err>
            {people.length === 0 ? <p className="text-[13px]" style={{ color: MUTED }}>No admin accounts found.</p> : (
                <ul className="grid gap-2">
                    {people.map((p) => (
                        <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5" style={{ borderColor: HAIR }}>
                            <div className="min-w-0">
                                <p className="truncate text-[13.5px] font-bold" style={{ color: INK }}>{p.name || p.email}</p>
                                {p.name && p.email && <p className="truncate text-[12px]" style={{ color: MUTED }}>{p.email}</p>}
                            </div>
                            {p.staff ? (
                                <div className="flex flex-wrap items-center gap-3 text-[12.5px] font-bold">
                                    <select aria-label={`Role of ${p.name || p.email}`} value={p.staff.role} disabled={busyId === p.id} onChange={(e) => put(p, { role: e.target.value })}
                                        className="min-h-[34px] rounded-lg border bg-white px-2 text-[13px]" style={{ borderColor: HAIR }}>
                                        <option value="executive">Executive</option><option value="lead">Lead</option>
                                    </select>
                                    <span className="flex items-center gap-2" style={{ color: p.staff.on_duty ? GOOD : MUTED }}>
                                        On duty <Switch on={p.staff.on_duty} disabled={busyId === p.id} label={`${p.name || p.email} is on duty`} onChange={(on) => put(p, { onDuty: on })} />
                                    </span>
                                    <button type="button" disabled={busyId === p.id} onClick={() => remove(p)} className="rounded-lg px-2 py-1" style={{ background: "#FDECEA", color: BAD }}>Remove</button>
                                </div>
                            ) : (
                                <button type="button" disabled={busyId === p.id} onClick={() => put(p, {})} className="min-h-[34px] rounded-lg border px-3 text-[12.5px] font-bold" style={{ borderColor: HAIR }}>Add to team</button>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}

/* ---------------- background check ---------------- */

function SweepCard({ token, flash, refreshSummary }) {
    const [busy, setBusy] = useState(false);
    const [last, setLast] = useState(null);
    const [err, setErr] = useState(null);

    const run = async () => {
        setBusy(true); setErr(null);
        const res = await extRunSweep(token);
        setBusy(false);
        if (res?.success) {
            setLast({ n: Number(res.actions) || 0, at: new Date() });
            flash(res.actions ? `Background check done: ${res.actions} change${res.actions === 1 ? "" : "s"}.` : "Background check done: nothing to do.");
            refreshSummary?.();
        } else setErr(res?.message || "Couldn't run the check.");
    };

    return (
        <Card title="Background check">
            <p className="text-[12.5px]" style={{ color: MUTED }}>
                Runs on its own every 30 minutes. It holds orders when a seller goes silent, sends approval reminders, auto-cancels after 10 days of silence,
                pauses a live campaign when its product goes out of stock, flags day 3 and day 7 checks, and alerts you about late orders.
                Run it now if you do not want to wait.
            </p>
            <Err>{err}</Err>
            <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-[12.5px]" style={{ color: MUTED }}>{last ? `Last run here: ${last.n} change${last.n === 1 ? "" : "s"}.` : ""}</p>
                <SaveButton busy={busy} onClick={run} label="Run now" />
            </div>
        </Card>
    );
}