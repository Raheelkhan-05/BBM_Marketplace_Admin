// AdminExtPage.jsx — "External services" inside /ads: order queue, owned channels, catalog and prices, settings.
import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { money, fmtDateTime } from "../../growSeller/ads/adsHelpers.js";
import { extGetSummary, extGetOrders, extGetCatalog, extGetStaff } from "../../../utils/adminExtApi.js";
import { INK, MUTED, HAIR, PRIMARY, BAD, WARN, inputCls, ADMIN_STATUS, statusLabel, slaInfo, Pill, Err } from "./adminUi.jsx";
import ExtOrderDrawer from "./ExtOrderDrawer.jsx";
import ExtCatalogTab from "./ExtCatalogTab.jsx";
import ExtSettingsTab from "./ExtSettingsTab.jsx";
import ExtChannelsTab from "./ExtChannelsTab.jsx";

const SUBS = [["orders", "Orders"], ["channels", "Channels"], ["catalog", "Services and prices"], ["settings", "Settings"]];
const PAGE = 50;

export default function AdminExtPage({ token, flash, initialOrder, initialOverdue }) {
    const [sub, setSub] = useState("orders");
    const [sum, setSum] = useState({ summary: null, settings: null, error: null });
    const [catalog, setCatalog] = useState({ loading: true, services: [], error: null });
    const [people, setPeople] = useState([]);

    const refreshSummary = useCallback(async () => {
        const res = await extGetSummary(token);
        if (res?.aborted) return;
        setSum(res?.success ? { summary: res.summary, settings: res.settings, error: null } : (s) => ({ ...s, error: res?.message || "Couldn't load the summary." }));
    }, [token]);
    const loadCatalog = useCallback(async () => {
        const res = await extGetCatalog(token);
        if (res?.aborted) return;
        setCatalog(res?.success ? { loading: false, services: res.services || [], error: null } : { loading: false, services: [], error: res?.message || "Couldn't load the catalog." });
    }, [token]);
    const loadPeople = useCallback(async () => {
        const res = await extGetStaff(token);
        if (res?.success) setPeople(res.people || []);
    }, [token]);

    useEffect(() => { refreshSummary(); loadCatalog(); loadPeople(); }, [refreshSummary, loadCatalog, loadPeople]);

    return (
        <div>
            <div role="tablist" aria-label="External services sections" className="mb-4 flex gap-1 overflow-x-auto rounded-xl p-1" style={{ background: "#F5F8F9" }}>
                {SUBS.map(([k, l]) => (
                    <button key={k} type="button" role="tab" aria-selected={sub === k} onClick={() => setSub(k)}
                        className="min-h-[36px] shrink-0 rounded-lg px-3.5 text-[13px] font-bold"
                        style={{ background: sub === k ? "#fff" : "transparent", color: sub === k ? PRIMARY : MUTED, boxShadow: sub === k ? "0 1px 3px rgba(20,27,34,.12)" : "none" }}>{l}</button>
                ))}
            </div>
            <Err>{sum.error}</Err>

            {sub === "orders" && (
                <OrdersTab token={token} sum={sum.summary} catalog={catalog.services} people={people} flash={flash}
                    refreshSummary={refreshSummary} initialOrder={initialOrder} initialOverdue={initialOverdue} />
            )}
            {sub === "channels" && <ExtChannelsTab token={token} flash={flash} people={people} />}
            {sub === "catalog" && (
                catalog.loading ? <p className="py-10 text-center text-[13px]" style={{ color: MUTED }}>Loading…</p>
                    : catalog.error ? <Err>{catalog.error}</Err>
                        : <ExtCatalogTab token={token} services={catalog.services} flash={flash}
                            onServices={(fn) => setCatalog((c) => ({ ...c, services: fn(c.services) }))} />
            )}
            {sub === "settings" && (
                sum.settings
                    ? <ExtSettingsTab token={token} settings={sum.settings} people={people} flash={flash}
                        onSettings={(s) => setSum((x) => ({ ...x, settings: s }))} reloadPeople={loadPeople} refreshSummary={refreshSummary} />
                    : <p className="py-10 text-center text-[13px]" style={{ color: MUTED }}>Loading…</p>
            )}
        </div>
    );
}

/* =============================== orders =============================== */

function Tile({ label, value, tone, onClick }) {
    const Tag = onClick ? "button" : "div";
    return (
        <Tag type={onClick ? "button" : undefined} onClick={onClick} className="rounded-2xl border bg-white p-3 text-left" style={{ borderColor: HAIR }}>
            <p className="text-[11.5px] font-bold uppercase tracking-wide" style={{ color: MUTED }}>{label}</p>
            <p className="mt-0.5 text-[20px] font-extrabold leading-tight" style={{ color: tone || INK }}>{value}</p>
        </Tag>
    );
}

function OrdersTab({ token, sum, catalog, people, flash, refreshSummary, initialOrder, initialOverdue }) {
    const [f, setF] = useState({ status: "open", service: "", assignedTo: "", q: "", overdue: !!initialOverdue });
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [more, setMore] = useState(false);
    const [err, setErr] = useState(null);
    const [openId, setOpenId] = useState(initialOrder || null);
    const [qText, setQText] = useState("");

    useEffect(() => { const t = setTimeout(() => setF((x) => (x.q === qText.trim() ? x : { ...x, q: qText.trim() })), 350); return () => clearTimeout(t); }, [qText]);

    const load = useCallback(async (offset = 0) => {
        offset ? setMore(true) : setLoading(true);
        setErr(null);
        const res = await extGetOrders(token, { status: f.status, service: f.service, assignedTo: f.assignedTo, q: f.q, overdue: f.overdue ? "1" : "", limit: PAGE, offset });
        if (res?.aborted) return;
        if (res?.success) { setRows((r) => (offset ? [...r, ...res.orders] : res.orders)); setTotal(res.total); }
        else setErr(res?.message || "Couldn't load orders.");
        setLoading(false); setMore(false);
    }, [token, f]);
    useEffect(() => { load(0); }, [load]);

    const by = sum?.by_status || {};
    const openCount = Object.entries(by).filter(([k]) => !["closed", "cancelled"].includes(k)).reduce((a, [, n]) => a + Number(n), 0);
    const pick = (p) => setF((x) => ({ ...x, status: "open", service: "", assignedTo: "", overdue: false, ...p }));
    const changed = () => { load(0); refreshSummary(); };

    return (
        <section>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                <Tile label="Open orders" value={openCount} onClick={() => pick({})} />
                <Tile label="Waiting for seller" value={by.awaiting_approval || 0} onClick={() => pick({ status: "awaiting_approval" })} />
                <Tile label="Overdue" value={sum?.overdue ?? 0} tone={Number(sum?.overdue) > 0 ? BAD : undefined} onClick={() => pick({ overdue: true })} />
                <Tile label="Unassigned" value={sum?.unassigned ?? 0} tone={Number(sum?.unassigned) > 0 ? WARN : undefined} onClick={() => pick({ assignedTo: "none" })} />
                <Tile label="Service in progress" value={money(sum?.in_progress_amount)} />
                <Tile label="Counted as revenue" value={money(sum?.recognized_amount)} />
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <select aria-label="Status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className={inputCls} style={{ borderColor: HAIR }}>
                    <option value="open">Open orders</option><option value="">All statuses</option>
                    {Object.keys(ADMIN_STATUS).map((k) => <option key={k} value={k}>{statusLabel(k)}{by[k] ? ` (${by[k]})` : ""}</option>)}
                </select>
                <select aria-label="Service" value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })} className={inputCls} style={{ borderColor: HAIR }}>
                    <option value="">All services</option>{catalog.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
                </select>
                <select aria-label="Assigned to" value={f.assignedTo} onChange={(e) => setF({ ...f, assignedTo: e.target.value })} className={inputCls} style={{ borderColor: HAIR }}>
                    <option value="">Anyone</option><option value="none">Unassigned</option>
                    {people.map((p) => <option key={p.id} value={p.id}>{p.name || p.email}</option>)}
                </select>
                <input aria-label="Search by order number" value={qText} onChange={(e) => setQText(e.target.value)} placeholder="Order number, e.g. 1042" className={inputCls} style={{ borderColor: HAIR }} />
                <div className="flex gap-2">
                    <label className="flex min-h-[40px] flex-1 items-center gap-2 rounded-xl border px-3 text-[13.5px] font-semibold" style={{ borderColor: HAIR }}>
                        <input type="checkbox" checked={f.overdue} onChange={(e) => setF({ ...f, overdue: e.target.checked })} className="accent-[#0B5563]" /> Overdue
                    </label>
                    <button type="button" onClick={changed} aria-label="Refresh" className="flex min-h-[40px] w-11 items-center justify-center rounded-xl border" style={{ borderColor: HAIR }}><RefreshCw className="h-4 w-4" /></button>
                </div>
            </div>

            <Err>{err}</Err>
            {loading ? <p className="mt-6 text-center text-[13px]" style={{ color: MUTED }}>Loading…</p>
                : !rows.length ? <p className="mt-6 text-center text-[13px]" style={{ color: MUTED }}>No orders match.</p> : (
                    <ul className="mt-3 grid gap-2.5">
                        {rows.map((o) => {
                            const sla = slaInfo(o);
                            return (
                                <li key={o.id}>
                                    <button type="button" onClick={() => setOpenId(o.id)} className="w-full rounded-2xl border bg-white p-3.5 text-left hover:shadow-sm" style={{ borderColor: sla?.late ? "#E8B4AF" : HAIR }}>
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="text-[14.5px] font-extrabold" style={{ color: INK }}>
                                                    {o.order_no} <span className="font-semibold" style={{ color: MUTED }}>· {o.service_name} · {o.option_name}{o.qty_label === "day" ? ` · ${o.qty} days` : ""}</span>
                                                </p>
                                                <p className="mt-0.5 text-[13px]" style={{ color: INK }}>{o.seller?.display_name || "Seller"}</p>
                                                <p className="text-[12.5px]" style={{ color: MUTED }}>
                                                    Ordered {fmtDateTime(o.created_at)} · {o.assignee?.name ? `Assigned to ${o.assignee.name}` : "Unassigned"}
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    {o.needs_review && <span className="rounded-full px-2 py-[2px] text-[10.5px] font-extrabold" style={{ background: "#FEF6E7", color: WARN }}>Check words</span>}
                                                    <Pill s={o.status} />
                                                </div>
                                                <p className="mt-1 text-[15px] font-extrabold" style={{ color: INK }}>{money(o.amount)}</p>
                                            </div>
                                        </div>
                                        {sla && <p className="mt-1.5 text-[12px] font-bold" style={{ color: sla.late ? BAD : sla.seller ? WARN : MUTED }}>{sla.text}</p>}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
            {rows.length < total && (
                <button type="button" disabled={more} onClick={() => load(rows.length)} className="mx-auto mt-4 flex items-center gap-2 rounded-xl border px-4 py-2 text-[13.5px] font-bold" style={{ borderColor: HAIR }}>
                    {more && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} Load more ({total - rows.length} left)
                </button>
            )}

            {openId && <ExtOrderDrawer id={openId} token={token} people={people} flash={flash} onClose={() => setOpenId(null)} onChanged={changed} />}
        </section>
    );
}