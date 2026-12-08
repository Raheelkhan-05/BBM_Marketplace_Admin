// ExtOrderDrawer.jsx — one external order: brief, next step, creatives, report, refund, messages, full event log.
import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, ImagePlus, Loader2, MessageCircle, Phone, X } from "lucide-react";
import { money, fmtDateTime } from "../../growSeller/ads/adsHelpers.js";
import {
    extGetOrder, extTransition, extAssign, extAdminMessage, extAddCreative, extAdminCancel, extComplete, extGoodwill, extAddReport,
} from "../../../utils/adminExtApi.js";
import {
    INK, MUTED, HAIR, PRIMARY, GOOD, BAD, WARN, inputCls, statusLabel, slaInfo, waLink, T_LABELS, Pill, Err, Field, Card, Modal,
} from "./adminUi.jsx";

const NEXT = {
    paid: [{ to: "contacted", label: "Mark as contacted", primary: true }],
    contacted: [{ to: "brief_confirmed", label: "Brief confirmed", primary: true }],
    brief_confirmed: [{ to: "creative_in_progress", label: "Start creative", primary: true }],
    creative_in_progress: [{ to: "awaiting_approval", label: "Send to seller for approval", primary: true, needs: "creative" }],
    awaiting_approval: [
        { to: "compliance_check", label: "Record approval (WhatsApp or phone)", note: "approval" },
        { to: "creative_in_progress", label: "Back to creative", note: "back" },
    ],
    compliance_check: [
        { to: "campaign_setup", label: "Compliance passed: set up campaign", primary: true },
        { to: "creative_in_progress", label: "Send back to creative", note: "back" },
    ],
    campaign_setup: [{ to: "live", label: "Campaign is live", primary: true }],
    completed: [{ to: "report_sent", label: "Send report to seller", primary: true, needs: "report" }],
    report_sent: [{ to: "closed", label: "Close order", primary: true }],
};
const HOLDABLE = ["paid", "contacted", "brief_confirmed", "creative_in_progress", "awaiting_approval", "compliance_check", "campaign_setup", "live"];
const NO_CANCEL = ["cancelled", "closed", "completed", "report_sent"];

export default function ExtOrderDrawer({ id, token, people, onClose, onChanged, flash }) {
    const [d, setD] = useState({ loading: true, order: null, events: [], reports: [], error: null });
    const [modal, setModal] = useState(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState(null);
    const [msg, setMsg] = useState("");
    const [internal, setInternal] = useState(false);
    const [cr, setCr] = useState({ url: "", kind: "link", note: "" });
    const fileRef = useRef(null);

    const load = useCallback(async (silent = false) => {
        if (!silent) setD((s) => ({ ...s, loading: true, error: null }));
        const res = await extGetOrder(token, id);
        if (res?.aborted) return;
        if (res?.success) setD({ loading: false, order: res.order, events: res.events || [], reports: res.reports || [], error: null });
        else setD((s) => ({ ...s, loading: false, error: res?.message || "Couldn't load this order." }));
    }, [token, id]);
    useEffect(() => { load(); }, [load]);
    useEffect(() => {
        const h = (e) => { if (e.key === "Escape" && !modal) onClose(); };
        document.addEventListener("keydown", h);
        return () => document.removeEventListener("keydown", h);
    }, [onClose, modal]);

    // runs a request, refreshes on success. Returns { ok, message }.
    const exec = async (fn, okMsg) => {
        setBusy(true);
        const res = await fn();
        setBusy(false);
        if (res?.success) { if (okMsg) flash(okMsg); await load(true); onChanged?.(); return { ok: true }; }
        return { ok: false, message: res?.message || "Something went wrong." };
    };
    const go = async (fn, okMsg) => { setErr(null); const r = await exec(fn, okMsg); if (!r.ok) setErr(r.message); return r.ok; };

    const o = d.order;
    const body = (() => {
        if (d.loading && !o) return <p className="py-16 text-center text-[13px]" style={{ color: MUTED }}>Loading…</p>;
        if (!o) return <div className="p-5"><Err>{d.error}</Err></div>;

        const creatives = Array.isArray(o.creatives) ? o.creatives : [];
        const finalReport = d.reports.some((r) => r.kind === "final");
        const sla = slaInfo(o);
        const b = o.brief || {};
        const t = b.targeting;
        const staff = people.filter((p) => p.staff || p.id === o.assigned_to);
        const assignable = staff.length ? staff : people;
        const next = o.status === "on_hold"
            ? [{ to: o.held_from || "paid", label: `Resume (back to “${statusLabel(o.held_from || "paid")}”)`, primary: true }]
            : NEXT[o.status] || [];
        const phone = b.contact || o.seller?.whatsapp_number;
        const wa = waLink(b.contact || o.seller?.whatsapp_number);
        const liveDay = o.status === "live" && o.go_live_at ? Math.max(1, Math.ceil((Date.now() - new Date(o.go_live_at).getTime()) / 86400000)) : null;
        const left = Number(o.amount) - Number(o.refund_amount);
        const messages = d.events.filter((e) => e.kind === "message" || e.kind === "note");

        const sendMsg = async () => {
            const text = msg.trim(); if (!text) return;
            if (await go(() => extAdminMessage(token, id, text, internal), internal ? "Note saved." : "Message sent to the seller.")) setMsg("");
        };
        const addCreative = async (files) => {
            const form = new FormData();
            for (const f of files || []) form.append("files", f);
            if (cr.url.trim()) { form.append("url", cr.url.trim()); form.append("kind", cr.kind); }
            if (cr.note.trim()) form.append("note", cr.note.trim());
            if (!(files?.length || cr.url.trim())) return setErr("Upload a picture or paste a link.");
            if (await go(() => extAddCreative(token, id, form), "Creative added.")) setCr({ url: "", kind: "link", note: "" });
        };

        return (
            <div className="grid gap-3 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                        <h2 className="text-[20px] font-extrabold leading-tight" style={{ color: INK }}>{o.order_no}</h2>
                        <p className="text-[13px]" style={{ color: MUTED }}>{o.service_name} · {o.option_name}{o.qty_label === "day" ? ` · ${o.qty} days` : ""}</p>
                        <p className="text-[13px] font-semibold" style={{ color: INK }}>{o.seller?.display_name} <span style={{ color: MUTED }}>· {[o.seller?.city, o.seller?.state].filter(Boolean).join(", ")}</span></p>
                    </div>
                    <div className="text-right"><Pill s={o.status} /><p className="mt-1 text-[16px] font-extrabold" style={{ color: INK }}>{money(o.amount)}</p></div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                    {sla && <span className="rounded-full px-2.5 py-1 font-bold" style={{ background: sla.late ? "#FDECEA" : "#F1F4F6", color: sla.late ? BAD : sla.seller ? WARN : MUTED }}>{sla.text}</span>}
                    {liveDay && o.qty_label === "day" && <span className="rounded-full px-2.5 py-1 font-bold" style={{ background: "#E7F6EE", color: GOOD }}>Day {Math.min(liveDay, o.qty)} of {o.qty}</span>}
                    {o.status === "on_hold" && o.hold_reason && <span className="rounded-full px-2.5 py-1 font-bold" style={{ background: "#FEF6E7", color: WARN }}>Hold: {o.hold_reason}</span>}
                    <label className="ml-auto flex items-center gap-2 font-semibold" style={{ color: MUTED }}>
                        Assigned to
                        <select aria-label="Assign to" value={o.assigned_to || ""} disabled={busy} className="min-h-[34px] rounded-lg border bg-white px-2 text-[13px]" style={{ borderColor: HAIR }}
                            onChange={(e) => go(() => extAssign(token, id, e.target.value || null), "Assignment saved.")}>
                            <option value="">Unassigned</option>
                            {assignable.map((p) => <option key={p.id} value={p.id}>{p.name || p.email}</option>)}
                        </select>
                    </label>
                </div>

                {o.needs_review && (
                    <p className="rounded-xl px-3 py-2 text-[13px] font-semibold" style={{ background: "#FEF6E7", color: WARN }}>
                        The brief contains a word from the restricted list. Read it carefully before any creative work. Refund if the product has to be blocked.
                    </p>
                )}
                <Err>{err}</Err>

                {/* next step */}
                <Card title="Next step">
                    {NO_CANCEL.includes(o.status) && !next.length ? <p className="text-[13px]" style={{ color: MUTED }}>Nothing more to do on this order.</p> : (
                        <div className="flex flex-wrap gap-2">
                            {next.map((n) => {
                                const blocked = (n.needs === "creative" && !creatives.length) || (n.needs === "report" && !finalReport);
                                return (
                                    <button key={n.label} type="button" disabled={busy || blocked}
                                        onClick={() => (n.note ? setModal({ type: "note", n }) : go(() => extTransition(token, id, { to: n.to }), "Status updated."))}
                                        className="min-h-[40px] rounded-xl px-4 text-[13.5px] font-bold disabled:opacity-40"
                                        style={n.primary ? { background: PRIMARY, color: "#fff" } : { border: `1px solid ${HAIR}` }}>{n.label}</button>
                                );
                            })}
                            {o.status === "live" && (
                                <>
                                    <button type="button" disabled={busy} onClick={() => setModal({ type: "report", kind: "interim" })} className="min-h-[40px] rounded-xl border px-4 text-[13.5px] font-bold" style={{ borderColor: HAIR }}>Add progress update</button>
                                    <button type="button" disabled={busy} onClick={() => setModal({ type: "complete" })} className="min-h-[40px] rounded-xl px-4 text-[13.5px] font-bold text-white" style={{ background: PRIMARY }}>Campaign ended: reconcile spend</button>
                                </>
                            )}
                            {HOLDABLE.includes(o.status) && (
                                <button type="button" disabled={busy} onClick={() => setModal({ type: "note", n: { to: "on_hold", label: "Put on hold", hold: true } })} className="min-h-[40px] rounded-xl border px-4 text-[13.5px] font-bold" style={{ borderColor: HAIR }}>Put on hold</button>
                            )}
                            {!NO_CANCEL.includes(o.status) && (
                                <button type="button" disabled={busy} onClick={() => setModal({ type: "cancel" })} className="min-h-[40px] rounded-xl px-4 text-[13.5px] font-bold" style={{ background: "#FDECEA", color: BAD }}>Cancel and refund</button>
                            )}
                        </div>
                    )}
                    {o.status === "creative_in_progress" && !creatives.length && <p className="mt-2 text-[12.5px]" style={{ color: MUTED }}>Add at least one creative below before sending it for approval.</p>}
                    {o.status === "completed" && !finalReport && <p className="mt-2 text-[12.5px]" style={{ color: MUTED }}>Add the final report first. It is the main tool for the renewal.</p>}
                    {o.status === "campaign_setup" && <p className="mt-2 text-[12.5px]" style={{ color: MUTED }}>A second person should review the campaign before it goes live.</p>}
                    {o.status === "live" && <p className="mt-2 text-[12.5px]" style={{ color: MUTED }}>Check delivery on day 3 and day 7. Widen the audience or change the creative if delivery is weak.</p>}
                </Card>

                {/* contact + brief */}
                <Card title="Brief" right={
                    <div className="flex gap-1.5">
                        {phone && <a href={`tel:${String(phone).replace(/[^\d+]/g, "")}`} className="flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-bold" style={{ borderColor: HAIR }}><Phone className="h-4 w-4" aria-hidden="true" />Call</a>}
                        {wa && <a href={wa} target="_blank" rel="noreferrer" className="flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-bold" style={{ borderColor: HAIR }}><MessageCircle className="h-4 w-4" aria-hidden="true" />WhatsApp</a>}
                    </div>}>
                    <dl className="grid gap-1.5 text-[13px]">
                        <Row k="Contact" v={`${b.contact || "–"}${o.seller?.contact_person ? ` (${o.seller.contact_person})` : ""}`} />
                        <Row k="Promote" v={b.target === "product" ? `Product: ${b.promote_name || ""}${b.brand_name ? ` (${b.brand_name})` : ""}` : b.target === "shop" ? "Whole shop" : "–"} />
                        {b.shop_slug && <Row k="Shop" v={b.shop_slug} />}
                        {b.offer && <Row k="Offer" v={b.offer} />}
                        {b.notes && <Row k="Notes" v={b.notes} />}
                    </dl>
                    {t && (
                        <div className="mt-3 rounded-xl border p-3 text-[13px]" style={{ borderColor: HAIR, background: "#FBFCFC" }}>
                            <p className="mb-1 text-[11.5px] font-extrabold uppercase tracking-wide" style={{ color: MUTED }}>Audience to set up in the ad account</p>
                            <ul className="grid gap-1">
                                <li><b>Location:</b> {T_LABELS.location[t.location] || t.location}{t.location_text ? ` (${t.location_text})` : ""}</li>
                                <li><b>Buyer types:</b> {(t.buyer_types || []).map((k) => T_LABELS.buyer[k] || k).join(", ")}</li>
                                {t.category_interests?.length > 0 && <li><b>Category interest:</b> {t.category_interests.join(", ")}</li>}
                                <li><b>Business size:</b> {T_LABELS.size[t.business_size] || t.business_size}</li>
                                <li><b>Language:</b> {(t.languages || []).map((k) => T_LABELS.lang[k] || k).join(", ")}</li>
                                <li><b>Age and gender:</b> {t.age_min} to {t.age_max}, {T_LABELS.gender[t.gender] || t.gender}</li>
                            </ul>
                        </div>
                    )}
                    {Array.isArray(b.images) && b.images.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                            {b.images.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Seller picture" className="h-16 w-16 rounded-lg border object-cover" style={{ borderColor: HAIR }} loading="lazy" /></a>)}
                        </div>
                    )}
                </Card>

                {/* money */}
                <Card title="Money">
                    <dl className="grid max-w-sm gap-1 text-[13px]">
                        <Row k="Ad budget" v={money(o.ad_budget)} />
                        <Row k="BBM service fee" v={money(o.service_fee)} />
                        <Row k={`GST (${Number(o.gst_percent)}%)`} v={money(o.gst_amount)} />
                        <Row k="Paid by seller" v={money(o.amount)} bold />
                        {Number(o.refund_amount) > 0 && <Row k="Returned to seller" v={money(o.refund_amount)} />}
                        {o.spent_amount != null && <Row k="Real ad spend" v={money(o.spent_amount)} />}
                        <Row k="Treatment" v={["completed", "report_sent", "closed"].includes(o.status) ? "Counted as revenue" : o.status === "cancelled" ? "Cancelled" : "Held as service in progress"} />
                    </dl>
                    {left > 0 && !["cancelled"].includes(o.status) && (
                        <button type="button" className="mt-3 text-[13px] font-bold underline" style={{ color: PRIMARY }} onClick={() => setModal({ type: "goodwill", max: left })}>Give a goodwill credit</button>
                    )}
                </Card>

                {/* creatives */}
                <Card title={`Creatives${o.approved_version ? ` · version ${o.approved_version} approved` : ""}`}>
                    {creatives.length === 0 ? <p className="text-[13px]" style={{ color: MUTED }}>None yet.</p> : (
                        <ul className="grid gap-2 sm:grid-cols-2">
                            {creatives.map((c, i) => (
                                <li key={`${c.url}-${i}`} className="rounded-xl border p-2 text-[12.5px]" style={{ borderColor: Number(c.version) === Number(o.approved_version) ? GOOD : HAIR }}>
                                    {c.kind === "image" ? <a href={c.url} target="_blank" rel="noreferrer"><img src={c.url} alt="" className="mb-1 max-h-40 w-full rounded-lg object-contain" loading="lazy" /></a>
                                        : <a href={c.url} target="_blank" rel="noreferrer" className="mb-1 flex items-center gap-1.5 font-bold" style={{ color: PRIMARY }}><ExternalLink className="h-4 w-4" aria-hidden="true" />Open {c.kind}</a>}
                                    <p style={{ color: MUTED }}>v{c.version} · {fmtDateTime(c.added_at)}{c.note ? ` · ${c.note}` : ""}</p>
                                </li>
                            ))}
                        </ul>
                    )}
                    {!NO_CANCEL.includes(o.status) && (
                        <div className="mt-3 grid gap-2 rounded-xl border p-3" style={{ borderColor: HAIR }}>
                            <p className="text-[12px] font-bold" style={{ color: MUTED }}>Add a new version (each upload or link becomes the next version)</p>
                            <div className="grid gap-2 sm:grid-cols-[1fr_110px]">
                                <input value={cr.url} onChange={(e) => setCr({ ...cr, url: e.target.value })} placeholder="https:// link to a video or design" className={inputCls} style={{ borderColor: HAIR }} aria-label="Creative link" />
                                <select value={cr.kind} onChange={(e) => setCr({ ...cr, kind: e.target.value })} className={inputCls} style={{ borderColor: HAIR }} aria-label="Link type">
                                    <option value="link">Link</option><option value="video">Video</option><option value="image">Image link</option>
                                </select>
                            </div>
                            <input value={cr.note} maxLength={300} onChange={(e) => setCr({ ...cr, note: e.target.value })} placeholder="Note for the seller (optional)" className={inputCls} style={{ borderColor: HAIR }} aria-label="Note" />
                            <div className="flex flex-wrap gap-2">
                                <button type="button" disabled={busy || !cr.url.trim()} onClick={() => addCreative(null)} className="min-h-[38px] rounded-xl px-4 text-[13px] font-bold text-white disabled:opacity-40" style={{ background: PRIMARY }}>Add link</button>
                                <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="flex min-h-[38px] items-center gap-1.5 rounded-xl border px-4 text-[13px] font-bold" style={{ borderColor: HAIR }}><ImagePlus className="h-4 w-4" aria-hidden="true" />Upload pictures</button>
                                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { const fl = Array.from(e.target.files || []); e.target.value = ""; if (fl.length) addCreative(fl); }} />
                            </div>
                        </div>
                    )}
                </Card>

                {/* reports */}
                <Card title="Reports" right={!["cancelled"].includes(o.status) && (
                    <button type="button" className="text-[13px] font-bold underline" style={{ color: PRIMARY }} onClick={() => setModal({ type: "report", kind: ["completed", "report_sent"].includes(o.status) ? "final" : "interim" })}>Add report</button>)}>
                    {d.reports.length === 0 ? <p className="text-[13px]" style={{ color: MUTED }}>No reports yet.</p> : (
                        <ul className="grid gap-2">
                            {d.reports.map((r) => (
                                <li key={r.id} className="rounded-xl border p-2.5 text-[12.5px]" style={{ borderColor: HAIR }}>
                                    <b>{r.kind === "final" ? "Final report" : "Progress update"}</b> <span style={{ color: MUTED }}>· {fmtDateTime(r.created_at)}</span>
                                    <p className="mt-0.5">Reach {r.data.reach} · Clicks {r.data.clicks} · Chats {r.data.chats} · Visits {r.data.visits} · {r.data.result_label || "Results"} {r.data.results} · Spend {money(r.data.spend)}{r.data.cost_per_result != null ? ` · ${money(r.data.cost_per_result)} per result` : ""}</p>
                                    {r.data.recommendation && <p style={{ color: MUTED }}>Next: {r.data.recommendation}</p>}
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>

                {/* messages */}
                <Card title="Messages and internal notes">
                    <ul className="grid max-h-80 gap-2 overflow-auto" data-lenis-prevent>
                        {messages.length === 0 && <li className="text-[13px]" style={{ color: MUTED }}>No messages yet.</li>}
                        {messages.map((e) => (
                            <li key={e.id} className="rounded-xl p-2.5 text-[13px]" style={{ background: e.kind === "note" ? "#FEF6E7" : e.actor_type === "seller" ? "#F1F4F6" : "#E6F3F5" }}>
                                <p className="text-[11.5px] font-bold" style={{ color: MUTED }}>{e.kind === "note" ? "Internal note" : e.actor_type === "seller" ? "Seller" : "Team"} · {fmtDateTime(e.at)}</p>
                                <p className="whitespace-pre-wrap break-words">{e.note}</p>
                            </li>
                        ))}
                    </ul>
                    <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={2} maxLength={1000} aria-label="Message" placeholder={internal ? "Internal note (the seller cannot see this)" : "Message to the seller"} className={`${inputCls} mt-3 py-2`} style={{ borderColor: HAIR }} />
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-[13px] font-semibold"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} className="accent-[#0B5563]" /> Internal note only</label>
                        <button type="button" disabled={busy || !msg.trim()} onClick={sendMsg} className="min-h-[38px] rounded-xl px-4 text-[13px] font-bold text-white disabled:opacity-40" style={{ background: PRIMARY }}>{internal ? "Save note" : "Send to seller"}</button>
                    </div>
                </Card>

                {/* event log */}
                <details className="rounded-2xl border bg-white p-4" style={{ borderColor: HAIR }}>
                    <summary className="cursor-pointer text-[14.5px] font-extrabold">Event log (evidence for disputes)</summary>
                    <ol className="mt-2 grid gap-1.5 text-[12.5px]">
                        {d.events.map((e) => (
                            <li key={e.id} style={{ color: e.visible ? INK : WARN }}>
                                <span style={{ color: MUTED }}>{fmtDateTime(e.at)}</span> · {e.actor_type} · <b>{e.kind}</b>
                                {e.to_status ? ` · ${statusLabel(e.from_status || "")} → ${statusLabel(e.to_status)}` : ""}{e.note ? ` · ${e.note}` : ""}{e.visible ? "" : " (internal)"}
                            </li>
                        ))}
                    </ol>
                </details>

                {modal?.type === "note" && (
                    <NoteModal n={modal.n} onClose={() => setModal(null)}
                        onSubmit={(note) => exec(() => extTransition(token, id, { to: modal.n.to, note }), "Status updated.")} />
                )}
                {modal?.type === "cancel" && <CancelModal order={o} onClose={() => setModal(null)} onSubmit={(body) => exec(() => extAdminCancel(token, id, body), "Order cancelled. The seller was told and refunded.")} />}
                {modal?.type === "complete" && <CompleteModal order={o} onClose={() => setModal(null)} onSubmit={(spend) => exec(() => extComplete(token, id, spend), "Campaign completed. Unspent budget was returned.")} />}
                {modal?.type === "goodwill" && <GoodwillModal max={modal.max} onClose={() => setModal(null)} onSubmit={(body) => exec(() => extGoodwill(token, id, body), "Goodwill credit added.")} />}
                {modal?.type === "report" && <ReportModal kind={modal.kind} finalOk={["completed", "report_sent"].includes(o.status)} onClose={() => setModal(null)} onSubmit={(kind, data) => exec(() => extAddReport(token, id, { kind, data }), "Report saved.")} />}
            </div>
        );
    })();

    return (
        <div className="fixed inset-0 z-50 flex bg-black/40" role="dialog" aria-modal="true" aria-label="Order details" onMouseDown={(e) => { if (e.target === e.currentTarget && !modal) onClose(); }}>
            <div className="relative ml-auto h-full w-full max-w-3xl overflow-auto bg-[#F7F9FA]" data-lenis-prevent>
                <button type="button" onClick={onClose} aria-label="Close" className="sticky left-full top-3 z-10 float-right mr-3 mt-3 rounded-full border bg-white p-2 shadow" style={{ borderColor: HAIR }}><X className="h-5 w-5" /></button>
                {body}
            </div>
        </div>
    );
}

function Row({ k, v, bold }) {
    return <div className="flex justify-between gap-3"><dt style={{ color: MUTED }}>{k}</dt><dd className={`text-right ${bold ? "font-extrabold" : "font-semibold"} break-words`}>{v}</dd></div>;
}

/* ---------------- modals ---------------- */

function useSubmit(onSubmit, onClose) {
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState(null);
    const run = async (...args) => {
        setBusy(true); setErr(null);
        const r = await onSubmit(...args);
        setBusy(false);
        if (r.ok) onClose(); else setErr(r.message);
    };
    return { busy, err, run };
}

function Actions({ onClose, busy, disabled, label, danger }) {
    return (
        <div className="mt-4 flex gap-2.5">
            <button type="button" onClick={onClose} className="flex-1 rounded-2xl border px-4 py-3 text-[14px] font-bold" style={{ borderColor: HAIR }}>Close</button>
            <button type="submit" disabled={busy || disabled} className="flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-3 text-[14px] font-bold text-white disabled:opacity-45" style={{ background: danger ? BAD : PRIMARY }}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{label}
            </button>
        </div>
    );
}

function NoteModal({ n, onClose, onSubmit }) {
    const [note, setNote] = useState(n.note === "approval" ? "Seller approved on WhatsApp." : "");
    const { busy, err, run } = useSubmit(onSubmit, onClose);
    const need = n.hold || n.note === "back" || n.note === "approval";
    return (
        <Modal title={n.label} onClose={onClose}>
            <form onSubmit={(e) => { e.preventDefault(); run(note.trim()); }}>
                <div className="mt-3">
                    <Field label={n.hold ? "Reason (the seller sees this)" : n.note === "back" ? "What must change (the seller sees this)" : "Note for the record (when and how they approved)"}>
                        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500} className={`${inputCls} py-2`} style={{ borderColor: HAIR }} />
                    </Field>
                </div>
                <Err>{err}</Err>
                <Actions onClose={onClose} busy={busy} disabled={need && note.trim().length < 5} label="Confirm" />
            </form>
        </Modal>
    );
}

const STAGE_HELP = {
    auto: "By stage: 100% before creative work starts. Once creative or setup is in progress, the ad budget in full plus the service fee minus work done. While live, only the unspent days of ad budget.",
    full: "Refund everything the seller has not already been refunded.",
    none: "No refund (use when the seller broke the rules).",
    custom: "Type the exact amount to return.",
};

function CancelModal({ order, onClose, onSubmit }) {
    const [reason, setReason] = useState("");
    const [mode, setMode] = useState("auto");
    const [amount, setAmount] = useState("");
    const [work, setWork] = useState("");
    const { busy, err, run } = useSubmit(onSubmit, onClose);
    const left = Number(order.amount) - Number(order.refund_amount);
    const ok = reason.trim().length >= 5 && (mode !== "custom" || (Number(amount) >= 0 && amount !== "" && Number(amount) <= left));
    return (
        <Modal title="Cancel order and refund" onClose={onClose}>
            <form onSubmit={(e) => { e.preventDefault(); run({ reason: reason.trim(), mode, amount: mode === "custom" ? Number(amount) : null, workPercent: mode === "auto" && work !== "" ? Number(work) : null }); }}>
                <p className="mt-1 text-[13px]" style={{ color: MUTED }}>{order.order_no} · paid {money(order.amount)} · can still return up to {money(left)}</p>
                <div className="mt-3">
                    <Field label="Reason (the seller sees this)"><textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={300} className={`${inputCls} py-2`} style={{ borderColor: HAIR }} /></Field>
                </div>
                <fieldset className="mt-3">
                    <legend className="mb-1.5 text-[12px] font-bold" style={{ color: MUTED }}>Refund</legend>
                    {[["auto", "By stage (recommended)"], ["full", "Full refund"], ["none", "No refund"], ["custom", "Exact amount"]].map(([k, t]) => (
                        <label key={k} className="mb-1.5 flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5" style={{ borderColor: mode === k ? PRIMARY : HAIR, background: mode === k ? "#E6F3F5" : "#fff" }}>
                            <input type="radio" name="refund" checked={mode === k} onChange={() => setMode(k)} className="mt-1 accent-[#0B5563]" />
                            <span><b className="block text-[13.5px]">{t}</b><span className="text-[12px]" style={{ color: MUTED }}>{STAGE_HELP[k]}</span></span>
                        </label>
                    ))}
                </fieldset>
                {mode === "custom" && <div className="mt-2"><Field label="Amount to return (₹, with GST)"><input type="number" min="0" step="0.01" max={left} value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} style={{ borderColor: HAIR }} /></Field></div>}
                {mode === "auto" && <div className="mt-2"><Field label="Work already done (%)" hint="Optional. Leave empty to use the default from Settings."><input type="number" min="0" max="100" value={work} onChange={(e) => setWork(e.target.value)} className={inputCls} style={{ borderColor: HAIR }} /></Field></div>}
                <Err>{err}</Err>
                <Actions onClose={onClose} busy={busy} disabled={!ok} label="Cancel order" danger />
            </form>
        </Modal>
    );
}

function CompleteModal({ order, onClose, onSubmit }) {
    const [spend, setSpend] = useState(String(order.ad_budget));
    const { busy, err, run } = useSubmit(onSubmit, onClose);
    const s = Math.min(Math.max(Number(spend) || 0, 0), Number(order.ad_budget));
    const back = Math.round((Number(order.ad_budget) - s) * (1 + Number(order.gst_percent) / 100) * 100) / 100;
    return (
        <Modal title="Campaign ended: reconcile spend" onClose={onClose}>
            <form onSubmit={(e) => { e.preventDefault(); run(Number(spend)); }}>
                <p className="mt-1 text-[13px]" style={{ color: MUTED }}>Enter the real amount the platform spent. We never charge more than the plan ({money(order.ad_budget)}).</p>
                <div className="mt-3"><Field label="Real ad spend (₹, before GST)"><input type="number" min="0" step="0.01" max={order.ad_budget} value={spend} onChange={(e) => setSpend(e.target.value)} className={inputCls} style={{ borderColor: HAIR }} /></Field></div>
                <p className="mt-2 text-[13px] font-semibold">{back > 0 ? `${money(back)} (with GST) will be returned to the seller.` : "Nothing to return."}</p>
                <Err>{err}</Err>
                <Actions onClose={onClose} busy={busy} disabled={spend === "" || Number(spend) < 0} label="Complete campaign" />
            </form>
        </Modal>
    );
}

function GoodwillModal({ max, onClose, onSubmit }) {
    const [amount, setAmount] = useState("");
    const [reason, setReason] = useState("");
    const { busy, err, run } = useSubmit(onSubmit, onClose);
    return (
        <Modal title="Goodwill credit" onClose={onClose}>
            <form onSubmit={(e) => { e.preventDefault(); run({ amount: Number(amount), reason: reason.trim() }); }}>
                <p className="mt-1 text-[13px]" style={{ color: MUTED }}>Use after an SLA breach or a mistake by our team. You can give up to {money(max)}.</p>
                <div className="mt-3 grid gap-3">
                    <Field label="Amount (₹)"><input type="number" min="1" step="0.01" max={max} value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                    <Field label="Reason (the seller sees this)"><input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                </div>
                <Err>{err}</Err>
                <Actions onClose={onClose} busy={busy} disabled={!(Number(amount) > 0 && Number(amount) <= max) || reason.trim().length < 5} label="Add credit" />
            </form>
        </Modal>
    );
}

function ReportModal({ kind: k0, finalOk, onClose, onSubmit }) {
    const [kind, setKind] = useState(k0);
    const [v, setV] = useState({ reach: "", clicks: "", chats: "", visits: "", results: "", resultLabel: "chats", spend: "", summary: "", recommendation: "" });
    const { busy, err, run } = useSubmit(onSubmit, onClose);
    const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
    const num = (k, label) => <Field label={label}><input type="number" min="0" value={v[k]} onChange={set(k)} className={inputCls} style={{ borderColor: HAIR }} /></Field>;
    const ok = kind === "interim" || (v.summary.trim().length >= 10 && v.recommendation.trim().length >= 10);
    return (
        <Modal title="Add report" onClose={onClose}>
            <form onSubmit={(e) => { e.preventDefault(); run(kind, { ...v }); }}>
                <div className="mt-3 flex gap-2">
                    {[["interim", "Progress update"], ["final", "Final report"]].map(([k, l]) => (
                        <button key={k} type="button" disabled={k === "final" && !finalOk} onClick={() => setKind(k)} className="min-h-[38px] flex-1 rounded-xl border text-[13px] font-bold disabled:opacity-40"
                            style={{ borderColor: kind === k ? PRIMARY : HAIR, background: kind === k ? "#E6F3F5" : "#fff" }}>{l}</button>
                    ))}
                </div>
                {!finalOk && <p className="mt-1 text-[12px]" style={{ color: MUTED }}>The final report can be added once the campaign is completed.</p>}
                <div className="mt-3 grid grid-cols-2 gap-3">
                    {num("reach", "People reached")}{num("clicks", "Clicks")}{num("chats", "WhatsApp chats")}{num("visits", "Shop or product visits")}
                    {num("results", "Results (what the seller wanted)")}
                    <Field label="Result is called"><input value={v.resultLabel} maxLength={40} onChange={set("resultLabel")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                    {num("spend", "Real ad spend (₹)")}
                </div>
                <div className="mt-3 grid gap-3">
                    <Field label="What happened (the seller reads this)"><textarea value={v.summary} onChange={set("summary")} rows={3} maxLength={1000} className={`${inputCls} py-2`} style={{ borderColor: HAIR }} /></Field>
                    <Field label="What we suggest next (the seller reads this)"><textarea value={v.recommendation} onChange={set("recommendation")} rows={3} maxLength={1000} className={`${inputCls} py-2`} style={{ borderColor: HAIR }} /></Field>
                </div>
                <Err>{err}</Err>
                <Actions onClose={onClose} busy={busy} disabled={!ok} label="Save report" />
            </form>
        </Modal>
    );
}