// ExtCatalogTab.jsx — switch services on or off and edit package prices. Existing orders keep the price they paid.
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { money } from "../../growSeller/ads/adsHelpers.js";
import { extPatchService, extPatchOption } from "../../../utils/adminExtApi.js";
import { INK, MUTED, HAIR, PRIMARY, WARN, inputCls, Err, Switch, Field } from "./adminUi.jsx";

const GROUP = { paid: "Paid ads", owned: "Owned channels", discover: "Discoverability", creative: "Creative services" };

export default function ExtCatalogTab({ token, services, flash, onServices }) {
    const merge = (id, patch) => onServices((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    const mergeOption = (o) => onServices((list) => list.map((s) => (s.id === o.service_id ? { ...s, options: s.options.map((x) => (x.id === o.id ? o : x)) } : s)));

    return (
        <section className="grid gap-3">
            <p className="text-[12.5px]" style={{ color: MUTED }}>
                A service is sold only when “Open for sale” is on. Check the prices of every package first: prices for services that are not in the planning document were filled with placeholder numbers.
                Changing a price affects new orders only.
            </p>
            {services.map((s) => <ServiceCard key={s.id} s={s} token={token} flash={flash} onService={merge} onOption={mergeOption} />)}
        </section>
    );
}

function ServiceCard({ s, token, flash, onService, onOption }) {
    const [v, setV] = useState({ name: s.name, tagline: s.tagline || "" });
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState(null);
    useEffect(() => { setV({ name: s.name, tagline: s.tagline || "" }); }, [s.name, s.tagline]);
    const dirty = v.name !== s.name || v.tagline !== (s.tagline || "");

    const save = async (body, okMsg) => {
        setBusy(true); setErr(null);
        const res = await extPatchService(token, s.id, body);
        setBusy(false);
        if (res?.success) { onService(s.id, res.service); flash(okMsg); } else setErr(res?.message || "Couldn't save.");
    };

    return (
        <article className="rounded-2xl border bg-white p-4" style={{ borderColor: HAIR }}>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[11px] font-extrabold uppercase tracking-wide" style={{ color: "#0B7285" }}>{GROUP[s.grp]} · {s.key}</p>
                    <p className="text-[12.5px]" style={{ color: MUTED }}>{s.is_active ? "Sellers can buy this now." : s.coming_soon ? "Shown to sellers as “Coming soon”." : "Hidden from sellers."}</p>
                </div>
                <div className="flex items-center gap-4 text-[12.5px] font-bold">
                    <span className="flex items-center gap-2">Open for sale <Switch on={s.is_active} disabled={busy} label={`Open ${s.name} for sale`} onChange={(on) => save({ isActive: on }, on ? "Service is open for sale." : "Service closed.")} /></span>
                    <span className="flex items-center gap-2">Coming soon <Switch on={s.coming_soon} disabled={busy || s.is_active} label={`Show ${s.name} as coming soon`} onChange={(on) => save({ comingSoon: on }, "Saved.")} /></span>
                </div>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Name"><input value={v.name} maxLength={80} onChange={(e) => setV({ ...v, name: e.target.value })} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                <Field label="One line sellers see"><input value={v.tagline} maxLength={200} onChange={(e) => setV({ ...v, tagline: e.target.value })} className={inputCls} style={{ borderColor: HAIR }} /></Field>
            </div>
            <Err>{err}</Err>
            {dirty && (
                <div className="mt-2 flex justify-end">
                    <button type="button" disabled={busy} onClick={() => save({ name: v.name, tagline: v.tagline }, "Saved.")} className="min-h-[36px] rounded-xl px-4 text-[13px] font-bold text-white" style={{ background: PRIMARY }}>Save details</button>
                </div>
            )}
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
                {s.options.map((o) => <OptionEditor key={o.id} o={o} token={token} flash={flash} onSaved={onOption} />)}
            </div>
        </article>
    );
}

function OptionEditor({ o, token, flash, onSaved }) {
    const init = () => ({
        name: o.name, badge: o.badge || "", description: o.description || "", serviceFee: String(o.service_fee), unitBudget: String(o.unit_budget),
        minUnitBudget: String(o.min_unit_budget), qtyChoices: (o.qty_choices || []).join(", "), defaultQty: String(o.default_qty),
        deliverables: (o.deliverables || []).join("\n"),
    });
    const [v, setV] = useState(init);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState(null);
    useEffect(() => { setV(init()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [o]);
    const dirty = JSON.stringify(v) !== JSON.stringify(init());
    const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
    const price = Number(v.serviceFee) + Number(v.unitBudget) * Number(v.defaultQty);

    const body = () => ({
        name: v.name, badge: v.badge, description: v.description, serviceFee: Number(v.serviceFee), unitBudget: Number(v.unitBudget),
        minUnitBudget: Number(v.minUnitBudget), qtyChoices: v.qtyChoices.split(",").map((x) => Number(x.trim())).filter(Boolean),
        defaultQty: Number(v.defaultQty), deliverables: v.deliverables.split("\n").map((x) => x.trim()).filter(Boolean),
    });
    const save = async (patch, okMsg) => {
        setBusy(true); setErr(null);
        const res = await extPatchOption(token, o.id, patch);
        setBusy(false);
        if (res?.success) { onSaved(res.option); flash(okMsg); } else setErr(res?.message || "Couldn't save.");
    };

    return (
        <div className="rounded-xl border p-3" style={{ borderColor: HAIR, opacity: o.is_active ? 1 : 0.6 }}>
            <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[14px] font-extrabold" style={{ color: INK }}>{o.name} <span className="text-[12px] font-semibold" style={{ color: MUTED }}>· {o.key}</span></p>
                <span className="flex items-center gap-2 text-[12px] font-bold">Offered <Switch on={o.is_active} disabled={busy} label={`Offer ${o.name}`} onChange={(on) => save({ isActive: on }, on ? "Package offered." : "Package hidden.")} /></span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
                <Field label="Name"><input value={v.name} onChange={set("name")} maxLength={80} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                <Field label="Badge (e.g. Popular)"><input value={v.badge} onChange={set("badge")} maxLength={30} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                <Field label="Service fee ₹ (before GST)"><input type="number" min="0" value={v.serviceFee} onChange={set("serviceFee")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                <Field label={`Ad budget ₹ per ${o.qty_label}`}><input type="number" min="0" value={v.unitBudget} onChange={set("unitBudget")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                <Field label="Minimum budget ₹ per unit" hint="Ads: about ₹150 per day."><input type="number" min="0" value={v.minUnitBudget} onChange={set("minUnitBudget")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                <Field label="Default quantity"><input type="number" min="1" value={v.defaultQty} onChange={set("defaultQty")} className={inputCls} style={{ borderColor: HAIR }} /></Field>
                <div className="col-span-2"><Field label={`Allowed quantities (${o.qty_label}s), comma separated`}><input value={v.qtyChoices} onChange={set("qtyChoices")} className={inputCls} style={{ borderColor: HAIR }} /></Field></div>
                <div className="col-span-2"><Field label="What sellers get (one per line)"><textarea value={v.deliverables} onChange={set("deliverables")} rows={3} className={`${inputCls} py-2`} style={{ borderColor: HAIR }} /></Field></div>
                <div className="col-span-2"><Field label="Short description"><input value={v.description} onChange={set("description")} maxLength={400} className={inputCls} style={{ borderColor: HAIR }} /></Field></div>
            </div>
            <p className="mt-2 text-[12.5px] font-semibold" style={{ color: Number(v.unitBudget) > 0 && Number(v.unitBudget) < Number(v.minUnitBudget) ? WARN : MUTED }}>
                Seller pays {money(price)} + GST for the default quantity{price > 0 && Number(v.unitBudget) > 0 ? ` (service fee is ${Math.round((Number(v.serviceFee) / price) * 100)}%)` : ""}.
            </p>
            <Err>{err}</Err>
            {dirty && (
                <div className="mt-2 flex justify-end">
                    <button type="button" disabled={busy} onClick={() => save(body(), "Package saved.")} className="flex min-h-[36px] items-center gap-2 rounded-xl px-4 text-[13px] font-bold text-white" style={{ background: PRIMARY }}>
                        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}Save package
                    </button>
                </div>
            )}
        </div>
    );
}