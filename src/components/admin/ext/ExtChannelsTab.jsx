// ExtChannelsTab.jsx — run the owned channels: Web Push, Email, WhatsApp, Buyer Newsletter, audience limits.
import { useCallback, useEffect, useState } from "react";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { fmtDateTime, money } from "../../growSeller/ads/adsHelpers.js";
import * as api from "../../../utils/adminChannelsApi.js";
import { INK, MUTED, HAIR, PRIMARY, GOOD, BAD, WARN, inputCls, Pill, Err, Field, Card } from "./adminUi.jsx";
import ExtOrderDrawer from "./ExtOrderDrawer.jsx";

const SUBS = [["push", "Web push"], ["email", "Email"], ["whatsapp", "WhatsApp"], ["news", "Newsletter"], ["limits", "Audience limits"]];
const csv = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);
const iso = (v) => (v ? new Date(v).toISOString() : null);
const PRE = ["brief_confirmed", "creative_in_progress", "compliance_check", "campaign_setup"];

function useRun(flash, reload) {
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState(null);
    const run = async (fn, okMsg) => {
        setBusy(true); setErr(null);
        const r = await fn();
        setBusy(false);
        if (r?.success) { if (okMsg) flash(okMsg); reload(); return r; }
        setErr(r?.message || "Something went wrong.");
        return null;
    };
    return { busy, err, run };
}
function Btn({ children, onClick, disabled, busy, tone = "primary", type = "button" }) {
    const st = tone === "primary" ? { background: PRIMARY, color: "#fff" } : tone === "danger" ? { background: "#FDECEA", color: BAD } : { border: `1px solid ${HAIR}`, background: "#fff", color: INK };
    return (
        <button type={type} onClick={onClick} disabled={disabled || busy} className="flex min-h-[38px] items-center gap-2 rounded-xl px-4 text-[13px] font-bold disabled:opacity-40" style={st}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{children}
        </button>
    );
}
function Stats({ items }) {
    return (
        <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {items.map(([k, v]) => (
                <div key={k} className="rounded-xl px-3 py-2" style={{ background: "#F5F8F9" }}>
                    <dt className="text-[11px] font-bold uppercase tracking-wide" style={{ color: MUTED }}>{k}</dt>
                    <dd className="text-[15px] font-extrabold" style={{ color: INK }}>{v}</dd>
                </div>
            ))}
        </dl>
    );
}
function Head({ o, onOpen }) {
    return (
        <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
                <p className="text-[14.5px] font-extrabold" style={{ color: INK }}>{o.order_no} <span className="font-semibold" style={{ color: MUTED }}>· {o.option_name}</span></p>
                <p className="text-[13px]" style={{ color: INK }}>{o.seller?.display_name} <span style={{ color: MUTED }}>· paid {money(o.amount)}</span></p>
            </div>
            <div className="flex items-center gap-2"><Pill s={o.status} /><button type="button" onClick={() => onOpen(o.id)} className="text-[12.5px] font-bold underline" style={{ color: PRIMARY }}>Open order</button></div>
        </div>
    );
}
const Gate = ({ o }) => (PRE.includes(o.status) ? null : (
    <p className="mt-2 rounded-xl px-3 py-2 text-[12.5px] font-semibold" style={{ background: "#FEF6E7", color: WARN }}>
        {o.status === "on_hold" ? "This order is on hold." : "Open the order and move it to “Brief confirmed” first (call the seller, then press the status buttons)."}
    </p>
));

/* ---------------- web push ---------------- */
function PushCard({ o, camp, token, flash, reload, onOpen }) {
    const c = o.brief?.channel || {};
    const [f, setF] = useState({ title: c.title || "", body: c.body || "", cities: (c.cities || []).join(", "), categories: (c.categories || []).join(", "), when: "" });
    const { busy, err, run } = useRun(flash, reload);
    const locked = camp && ["queued", "sending", "done"].includes(camp.status);
    const ready = PRE.includes(o.status) && !locked;
    const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
    const est = o.brief?.reach_estimate;
    return (
        <Card tone={locked ? undefined : undefined}>
            <Head o={o} onOpen={onOpen} />
            <p className="mt-1 text-[12.5px]" style={{ color: MUTED }}>
                Seller asked for: {c.timing || "asap"}{est ? ` · matched ${est.matched} buyers when ordering (${est.push} with device alerts)` : ""} · wording is checked by you before it goes out.
            </p>
            {camp && (
                <>
                    <p className="mt-2 text-[13px] font-semibold" style={{ color: camp.status === "done" ? GOOD : INK }}>
                        {camp.status === "queued" ? `Scheduled for ${fmtDateTime(camp.scheduled_for)}` : camp.status === "sending" ? "Sending now" : camp.status === "done" ? `Finished ${fmtDateTime(camp.finished_at)}` : "Cancelled"}
                    </p>
                    <Stats items={[["Audience", camp.audience], ["Device alerts", camp.push_audience], ["In Console", camp.inapp], ["Sent", camp.sent], ["Tapped", camp.clicked], ["Held back (limit)", camp.skipped_cap], ["Failed", camp.failed]]} />
                </>
            )}
            {!locked && (
                <div className="mt-3 grid gap-3">
                    <Field label="Title (max 50)"><input value={f.title} maxLength={50} onChange={set("title")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                    <Field label="Message (max 120)"><input value={f.body} maxLength={120} onChange={set("body")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Cities (comma separated, empty = all)"><input value={f.cities} onChange={set("cities")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                        <Field label="Categories (comma separated, empty = all)"><input value={f.categories} onChange={set("categories")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                    </div>
                    <Field label="Send at (empty = as soon as allowed)" hint="Pushes only go out between 9 am and 9 pm IST. Earlier times move to the next window."><input type="datetime-local" value={f.when} onChange={set("when")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                    <Err>{err}</Err>
                    <div className="flex flex-wrap gap-2">
                        <Btn tone="ghost" busy={busy} disabled={f.title.trim().length < 3 || f.body.trim().length < 5} onClick={() => run(() => api.chPushTest(token, { title: f.title, body: f.body }), "Test sent to your device.")}>Send test to my device</Btn>
                        <Btn busy={busy} disabled={!ready} onClick={() => run(() => api.chPushSchedule(token, o.id, { title: f.title, body: f.body, cities: csv(f.cities), categories: csv(f.categories), when: iso(f.when) }), "Push scheduled. The seller was told.")}>Check passed: schedule</Btn>
                    </div>
                    <Gate o={o} />
                </div>
            )}
        </Card>
    );
}

/* ---------------- email ---------------- */
function MailCard({ o, camp, list, token, flash, reload, onOpen }) {
    const c = o.brief?.channel || {};
    const [f, setF] = useState({ subject: c.subject || "", preheader: c.preheader || "", body: c.body || "", ctaLabel: c.cta_label || "View on BBM", when: "" });
    const { busy, err, run } = useRun(flash, reload);
    const locked = camp && ["queued", "sending", "done"].includes(camp.status);
    const ready = PRE.includes(o.status) && !locked;
    const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
    return (
        <Card>
            <Head o={o} onOpen={onOpen} />
            {list && <Stats items={[["Good contacts", list.valid], ["Duplicates removed", list.dup], ["Invalid removed", list.invalid], ["Opted out removed", list.suppressed]]} />}
            {!list && <p className="mt-2 text-[12.5px]" style={{ color: MUTED }}>The list was deleted (the campaign ended or the order was cancelled).</p>}
            {camp && (
                <>
                    <p className="mt-2 text-[13px] font-semibold" style={{ color: camp.status === "done" ? GOOD : INK }}>
                        {camp.status === "queued" ? `Scheduled for ${fmtDateTime(camp.scheduled_for)}` : camp.status === "sending" ? "Sending now" : camp.status === "done" ? `Finished ${fmtDateTime(camp.finished_at)}` : "Cancelled"}
                    </p>
                    <Stats items={[["Sent", camp.sent], ["Clicked", camp.clicked], ["Skipped (opted out)", camp.suppressed], ["Failed", camp.failed]]} />
                </>
            )}
            {!locked && (
                <div className="mt-3 grid gap-3">
                    <Field label="Subject (max 80)"><input value={f.subject} maxLength={80} onChange={set("subject")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                    <Field label="Preview line (max 100)"><input value={f.preheader} maxLength={100} onChange={set("preheader")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                    <Field label="Message (max 1500)"><textarea rows={7} value={f.body} maxLength={1500} onChange={set("body")} className={`${inputCls} py-2`} style={{ borderColor: HAIR }} /></Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Button text"><input value={f.ctaLabel} maxLength={24} onChange={set("ctaLabel")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                        <Field label="Send at (empty = as soon as allowed)"><input type="datetime-local" value={f.when} onChange={set("when")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                    </div>
                    <Err>{err}</Err>
                    <div className="flex flex-wrap gap-2">
                        <Btn tone="ghost" busy={busy} disabled={f.subject.trim().length < 5 || f.body.trim().length < 20} onClick={() => run(() => api.chMailTest(token, o.id, f), "Test email sent to you.")}>Send test to my email</Btn>
                        <Btn busy={busy} disabled={!ready || !list} onClick={() => run(() => api.chMailSchedule(token, o.id, { ...f, when: iso(f.when) }), "Email scheduled. The seller was told.")}>Check passed: schedule</Btn>
                    </div>
                    <Gate o={o} />
                </div>
            )}
        </Card>
    );
}

/* ---------------- whatsapp ---------------- */
function WaCard({ o, list, token, flash, reload, onOpen }) {
    const c = o.brief?.channel || {};
    const [sent, setSent] = useState("");
    const [failed, setFailed] = useState("0");
    const { busy, err, run } = useRun(flash, reload);
    const [dl, setDl] = useState(false);
    const live = o.status === "live";
    const download = async () => {
        setDl(true);
        const r = await api.chWaCsv(token, o.id);
        setDl(false);
        if (!r.success) return flash(r.message);
        const url = URL.createObjectURL(r.blob);
        const a = document.createElement("a");
        a.href = url; a.download = r.name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
    };
    return (
        <Card>
            <Head o={o} onOpen={onOpen} />
            <p className="mt-2 text-[13px]" style={{ color: INK }}><b>Offer:</b> {c.offer || o.brief?.offer}</p>
            <p className="text-[12.5px]" style={{ color: MUTED }}>Message budget: {money(o.ad_budget)} for {o.qty} messages · unsent messages are refunded when you finish.</p>
            {list ? <Stats items={[["Contacts", list.valid], ["Duplicates removed", list.dup], ["Invalid removed", list.invalid], ["Opted out removed", list.suppressed]]} /> : <p className="mt-2 text-[12.5px]" style={{ color: MUTED }}>The list was deleted.</p>}
            <ol className="mt-3 list-decimal pl-5 text-[12.5px]" style={{ color: MUTED }}>
                <li>Download the list and send the approved WhatsApp template to it (one message per number).</li>
                <li>Press “Mark as started” so the seller sees it is in progress.</li>
                <li>When done, enter how many were sent and failed. The list is deleted and unused budget returned.</li>
            </ol>
            <Err>{err}</Err>
            <div className="mt-3 flex flex-wrap items-end gap-2">
                <Btn tone="ghost" busy={dl} disabled={!list} onClick={download}><Download className="h-4 w-4" aria-hidden="true" />Download contacts (CSV)</Btn>
                {!live && <Btn busy={busy} disabled={!PRE.includes(o.status) || !list} onClick={() => run(() => api.chWaStart(token, o.id), "Marked as started. The seller was told.")}>Check passed: mark as started</Btn>}
                {live && (
                    <>
                        <Field label="Sent"><input type="number" min="0" value={sent} onChange={(e) => setSent(e.target.value)} className={inputCls} style={{ borderColor: HAIR, width: 110 }} /></Field>
                        <Field label="Failed"><input type="number" min="0" value={failed} onChange={(e) => setFailed(e.target.value)} className={inputCls} style={{ borderColor: HAIR, width: 110 }} /></Field>
                        <Btn busy={busy} disabled={sent === ""} onClick={() => run(() => api.chWaFinish(token, o.id, { sent: Number(sent), failed: Number(failed) || 0 }), "Done. Unused budget was returned.")}>Finish and reconcile</Btn>
                    </>
                )}
            </div>
            {!live && <Gate o={o} />}
        </Card>
    );
}

/* ---------------- newsletter ---------------- */
function IssueCard({ i, token, flash, reload, onOpen }) {
    const [f, setF] = useState({ subject: i.subject || "", intro: i.intro || "", when: "" });
    const { busy, err, run } = useRun(flash, reload);
    const open = i.status === "open";
    const slots = [...(i.slots || [])].sort((a, b) => a.slot_no - b.slot_no);
    const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
    return (
        <Card title={`Issue of ${new Date(`${i.issue_date}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}`}
            right={<span className="text-[12.5px] font-bold" style={{ color: open ? PRIMARY : GOOD }}>{open ? `${slots.length} of ${i.slots_total ?? i.slots?.length ?? 0} slots` : i.status === "sending" ? "Sending" : "Sent"}</span>}>
            {!open && <Stats items={[["Sent", i.sent], ["Failed", i.failed], ["Started", i.started_at ? fmtDateTime(i.started_at) : "–"], ["Finished", i.finished_at ? fmtDateTime(i.finished_at) : "–"]]} />}
            <ul className="mt-2 grid gap-2">
                {slots.length === 0 && <li className="text-[13px]" style={{ color: MUTED }}>No slots sold yet.</li>}
                {slots.map((s) => (
                    <li key={s.id} className="rounded-xl border p-2.5 text-[13px]" style={{ borderColor: HAIR }}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <b>#{s.slot_no} · {s.order?.seller?.display_name}</b>
                            <span className="flex items-center gap-2">{s.order && <Pill s={s.order.status} />}<span style={{ color: MUTED }}>{s.clicks} clicks</span>
                                {s.order && <button type="button" onClick={() => onOpen(s.order.id)} className="text-[12.5px] font-bold underline" style={{ color: PRIMARY }}>Open</button>}</span>
                        </div>
                        <p className="font-semibold">{s.headline}</p><p style={{ color: MUTED }}>{s.blurb}</p>
                    </li>
                ))}
            </ul>
            {open && (
                <div className="mt-3 grid gap-3">
                    <Field label="Email subject (min 5)"><input value={f.subject} maxLength={100} onChange={set("subject")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                    <Field label="Short intro (optional)"><textarea rows={3} value={f.intro} maxLength={600} onChange={set("intro")} className={`${inputCls} py-2`} style={{ borderColor: HAIR }} /></Field>
                    <Field label="Send at (empty = as soon as allowed)" hint="The send only starts after the date you choose and between 9 am and 9 pm IST."><input type="datetime-local" value={f.when} onChange={set("when")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                    <Err>{err}</Err>
                    <div className="flex flex-wrap gap-2">
                        <Btn tone="ghost" busy={busy} onClick={() => run(() => api.chPatchIssue(token, i.id, { subject: f.subject, intro: f.intro }), "Issue saved.")}>Save</Btn>
                        <Btn tone="ghost" busy={busy} disabled={f.subject.trim().length < 5} onClick={async () => { if (await run(() => api.chPatchIssue(token, i.id, { subject: f.subject, intro: f.intro }))) await run(() => api.chTestIssue(token, i.id), "Test email sent to you. The ready slots moved to Campaign setup."); }}>Prepare slots and send test to me</Btn>
                        <Btn busy={busy} disabled={f.subject.trim().length < 5 || slots.length === 0} onClick={async () => { if (await run(() => api.chPatchIssue(token, i.id, { subject: f.subject, intro: f.intro }))) await run(() => api.chSendIssue(token, i.id, { when: iso(f.when) }), "Issue is going out to buyers."); }}>Check passed: send to buyers</Btn>
                        {slots.length === 0 && <Btn tone="danger" busy={busy} onClick={() => run(() => api.chDeleteIssue(token, i.id), "Issue deleted.")}>Delete issue</Btn>}
                    </div>
                </div>
            )}
        </Card>
    );
}

function NewsTab({ data, token, flash, reload, onOpen }) {
    const [f, setF] = useState({ issueDate: "", slots: "4" });
    const { busy, err, run } = useRun(flash, reload);
    return (
        <div className="grid gap-3">
            <Card title="New issue">
                <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Issue date (at least 3 days ahead)"><input type="date" value={f.issueDate} onChange={(e) => setF({ ...f, issueDate: e.target.value })} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                    <Field label="Slots for sale"><input type="number" min="1" max="20" value={f.slots} onChange={(e) => setF({ ...f, slots: e.target.value })} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                    <div className="flex items-end"><Btn busy={busy} disabled={!f.issueDate} onClick={() => run(() => api.chCreateIssue(token, { issueDate: f.issueDate, slots: Number(f.slots) }), "Issue created.")}>Create issue</Btn></div>
                </div>
                <Err>{err}</Err>
                <p className="mt-2 text-[12.5px]" style={{ color: MUTED }}>Sellers can book a slot once the issue exists and is more than 3 days away. Buy-in comes from the “Buyer Newsletter” service, which must be switched on in Services and prices.</p>
            </Card>
            {data.issues.map((i) => <IssueCard key={i.id} i={{ ...i, slots_total: i.slots }} token={token} flash={flash} reload={reload} onOpen={onOpen} />)}
            {data.issues.length === 0 && <p className="text-center text-[13px]" style={{ color: MUTED }}>No issues yet.</p>}
        </div>
    );
}

/* ---------------- audience limits ---------------- */
function LimitRow({ o, token, flash, reload }) {
    const [v, setV] = useState(String(o.estimates?.max_audience ?? ""));
    const { busy, err, run } = useRun(flash, reload);
    return (
        <li className="rounded-xl border p-3" style={{ borderColor: HAIR }}>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div><b className="text-[13.5px]">{o.service?.name} · {o.name}</b><p className="text-[12px]" style={{ color: MUTED }}>Fee {money(o.service_fee)} · {o.is_active ? "offered" : "hidden"}</p></div>
                <div className="flex items-end gap-2">
                    <Field label="Most buyers or contacts"><input type="number" min="1" value={v} onChange={(e) => setV(e.target.value)} className={inputCls} style={{ borderColor: HAIR, width: 130 }} /></Field>
                    <Btn busy={busy} disabled={!(Number(v) >= 1) || Number(v) === Number(o.estimates?.max_audience)} onClick={() => run(() => api.chSetAudience(token, o.id, Number(v)), "Limit saved.")}>Save</Btn>
                </div>
            </div>
            <Err>{err}</Err>
        </li>
    );
}

/* ---------------- page ---------------- */
export default function ExtChannelsTab({ token, flash, people }) {
    const [sub, setSub] = useState("push");
    const [d, setD] = useState({ loading: true, data: null, error: null });
    const [openId, setOpenId] = useState(null);
    const [sweeping, setSweeping] = useState(false);

    const load = useCallback(async () => {
        const res = await api.chOverview(token);
        if (res?.aborted) return;
        setD(res?.success ? { loading: false, data: res, error: null } : (s) => ({ ...s, loading: false, error: res?.message || "Couldn't load." }));
    }, [token]);
    useEffect(() => { load(); }, [load]);

    const sweep = async () => {
        setSweeping(true);
        const r = await api.chRunSweep(token);
        setSweeping(false);
        flash(r?.success ? "Sender run finished." : r?.message || "Couldn't run the sender.");
        load();
    };

    if (d.loading) return <p className="py-10 text-center text-[13px]" style={{ color: MUTED }}>Loading…</p>;
    if (!d.data) return <Err>{d.error}</Err>;
    const x = d.data;
    const of = (k) => x.orders.filter((o) => o.service_key === k);
    const cfg = x.config;
    const missing = [!cfg.webpush && "WEBPUSH keys", !cfg.email && "SMTP_FROM", !cfg.apiUrl && "API_PUBLIC_URL", !cfg.siteUrl && "SITE_URL"].filter(Boolean);

    return (
        <div>
            {missing.length > 0 && <p className="mb-3 rounded-xl px-3 py-2 text-[13px] font-semibold" style={{ background: "#FEF6E7", color: WARN }}>Not set on the server yet: {missing.join(", ")}. Some actions will refuse until they are added.</p>}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12.5px]" style={{ color: MUTED }}>{x.stats.profiles} buyer profiles · {x.stats.push} devices subscribed to push. Senders run every 5 minutes.</p>
                <div className="flex gap-2">
                    <Btn tone="ghost" onClick={load}><RefreshCw className="h-4 w-4" aria-hidden="true" />Refresh</Btn>
                    <Btn tone="ghost" busy={sweeping} onClick={sweep}>Run senders now</Btn>
                </div>
            </div>
            <div role="tablist" aria-label="Channels" className="mb-4 flex gap-1 overflow-x-auto rounded-xl p-1" style={{ background: "#F5F8F9" }}>
                {SUBS.map(([k, l]) => (
                    <button key={k} type="button" role="tab" aria-selected={sub === k} onClick={() => setSub(k)} className="min-h-[34px] shrink-0 rounded-lg px-3.5 text-[13px] font-bold"
                        style={{ background: sub === k ? "#fff" : "transparent", color: sub === k ? PRIMARY : MUTED, boxShadow: sub === k ? "0 1px 3px rgba(20,27,34,.12)" : "none" }}>{l}</button>
                ))}
            </div>

            <div className="grid gap-3">
                {sub === "push" && (of("web_push").length ? of("web_push").map((o) => <PushCard key={o.id} o={o} camp={x.push[o.id]} token={token} flash={flash} reload={load} onOpen={setOpenId} />) : <p className="text-center text-[13px]" style={{ color: MUTED }}>No push orders to work on.</p>)}
                {sub === "email" && (of("email_campaign").length ? of("email_campaign").map((o) => <MailCard key={o.id} o={o} camp={x.mail[o.id]} list={x.lists[o.id] && !x.lists[o.id].deleted_at ? x.lists[o.id] : null} token={token} flash={flash} reload={load} onOpen={setOpenId} />) : <p className="text-center text-[13px]" style={{ color: MUTED }}>No email orders to work on.</p>)}
                {sub === "whatsapp" && (of("whatsapp_broadcast").length ? of("whatsapp_broadcast").map((o) => <WaCard key={o.id} o={o} list={x.lists[o.id] && !x.lists[o.id].deleted_at ? x.lists[o.id] : null} token={token} flash={flash} reload={load} onOpen={setOpenId} />) : <p className="text-center text-[13px]" style={{ color: MUTED }}>No WhatsApp orders to work on.</p>)}
                {sub === "news" && <NewsTab data={x} token={token} flash={flash} reload={load} onOpen={setOpenId} />}
                {sub === "limits" && (
                    <Card title="Audience limits per package">
                        <p className="mb-2 text-[12.5px]" style={{ color: MUTED }}>The most buyers (push) or contacts (email) a package may reach. Change the price in Services and prices.</p>
                        <ul className="grid gap-2">
                            {x.options.filter((o) => ["web_push", "email_campaign"].includes(o.service?.key)).map((o) => <LimitRow key={o.id} o={o} token={token} flash={flash} reload={load} />)}
                        </ul>
                    </Card>
                )}
            </div>

            {openId && <ExtOrderDrawer id={openId} token={token} people={people} flash={flash} onClose={() => setOpenId(null)} onChanged={load} />}
        </div>
    );
}