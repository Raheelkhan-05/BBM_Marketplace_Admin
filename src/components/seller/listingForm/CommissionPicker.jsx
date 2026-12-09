import { useId, useState } from "react";
import {
    COMMISSION_MIN as MIN, COMMISSION_MAX as MAX, COMMISSION_TIERS as TIERS, MARKETING_FEE_GST_PERCENT,
    clampCommission, commissionTier, feeExample, parseCommission, round2,
} from "../../../shared/marketingServices.js";
import "./commission-picker.css";

const QUICK = [0.25, 2, 5, 10, 20, 30];
const COLORS = ["#B12704", "#C45500", "#067D62", "#007600"];
const fmt = (n) => String(round2(n));
const inr = (n) => (Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

/**
 * One control for the whole "marketing & promotion" decision: a commission from 0.25% to 99%.
 * Fully controlled: value is a number, onChange(number) always receives a valid value.
 *   pitch    - show the blue "higher commission = higher rank" card
 *   error    - outline the control (parent validation failed)
 *   disabled - read only
 */
export default function CommissionPicker({ value, onChange, pitch = true, error = false, disabled = false }) {
    const uid = useId();
    const v = clampCommission(value);
    const [draft, setDraft] = useState(null);           // text while the seller is typing

    const commit = (n) => { setDraft(null); onChange(clampCommission(n)); };
    const dec = () => commit(Number.isInteger(v) ? v - 1 : Math.floor(v));
    const inc = () => commit(Math.floor(v) + 1);

    const onType = (e) => {
        let raw = e.target.value.replace(/[^\d.]/g, "");
        const dot = raw.indexOf(".");
        if (dot !== -1) raw = raw.slice(0, dot + 1) + raw.slice(dot + 1).replace(/\./g, "").slice(0, 2);
        raw = raw.slice(0, 5);
        const n = parseFloat(raw);
        if (Number.isFinite(n) && n > MAX) { commit(MAX); return; }
        setDraft(raw);
        const ok = parseCommission(n);
        if (ok !== null) onChange(ok);
    };
    const onBlur = () => {
        if (draft === null) return;
        const n = parseFloat(draft);
        setDraft(null);
        if (Number.isFinite(n)) onChange(clampCommission(n));
    };

    const shown = draft ?? fmt(v);
    const draftBad = draft !== null && parseCommission(parseFloat(draft)) === null;
    const tier = commissionTier(v);
    const next = TIERS[tier + 1];
    const hint = next
        ? `Set ${next.from}% or more to reach ${next.label} priority.`
        : "You are in the top priority band. Higher still ranks you above other top sellers.";
    const ex = feeExample(1000, v);
    const pctOfRange = ((v - MIN) / (MAX - MIN)) * 100;

    return (
        <div className={`cm${pitch ? "" : " cm-nopitch"}${error ? " cm-err" : ""}`}>
            <div className="cm-grid">
                {pitch && (
                    <div className="cm-pitch">
                        <div className="cm-pitch-h">
                            <span className="cm-pitch-ic" aria-hidden="true">
                                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1565C0" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 17l6-6 4 4 8-8" /><path d="M14 7h7v7" /></svg>
                            </span>
                            <b>Higher commission = higher rank</b>
                        </div>
                        <p>Your product is shown <em>before products with lower commission</em> in search, recommendations and the home feed.</p>
                    </div>
                )}

                <div className="cm-card cm-ctl">
                    <label className="cm-lbl" htmlFor={`${uid}-n`}>Set your commission</label>

                    <div className="cm-row">
                        <button type="button" className="cm-step" onClick={dec} disabled={disabled || v <= MIN} aria-label="Decrease commission">
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M5 12h14" /></svg>
                        </button>
                        <div className="cm-numwrap">
                            <input id={`${uid}-n`} className="cm-num" type="text" inputMode="decimal" autoComplete="off" disabled={disabled}
                                value={shown} onChange={onType} onBlur={onBlur} onFocus={(e) => e.target.select()}
                                style={{ width: `${Math.max(shown.length, 1) + 0.4}ch` }} aria-describedby={`${uid}-h`} />
                            <span className="cm-pct">%</span>
                        </div>
                        <button type="button" className="cm-step cm-plus" onClick={inc} disabled={disabled || v >= MAX} aria-label="Increase commission">
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M5 12h14M12 5v14" /></svg>
                        </button>
                    </div>
                    <p id={`${uid}-h`} className={`cm-help${draftBad || error ? " bad" : ""}`}>
                        {draftBad || error ? `Choose a commission from ${MIN}% to ${MAX}%.` : `Anything from ${MIN}% to ${MAX}%.`}
                    </p>

                    <div className="cm-rangewrap">
                        <input className="cm-range" type="range" min={MIN} max={MAX} step="0.25" value={v} disabled={disabled}
                            onChange={(e) => commit(e.target.value)} aria-label="Commission percent" style={{ "--p": `${pctOfRange}%` }} />
                        <div className="cm-rangelbl"><span>{MIN}%</span><span>{MAX}%</span></div>
                    </div>

                    <div className="cm-quick">
                        <span className="cm-sub">Quick set</span>
                        <div className="cm-chips">
                            {QUICK.map((q) => (
                                <button key={q} type="button" className="cm-chip" aria-pressed={q === v} disabled={disabled} onClick={() => commit(q)}>{q}%</button>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="cm-card cm-res" aria-live="polite">
                    <div className="cm-prio">
                        <span>Your priority</span>
                        <b style={{ color: COLORS[tier] }}>{TIERS[tier].label}</b>
                    </div>
                    <div className="cm-meter">{TIERS.map((_, i) => <i key={i} style={{ background: i <= tier ? COLORS[tier] : "#E1E8F2" }} />)}</div>
                    <div className="cm-bands">{TIERS.map((t) => <span key={t.label}>{t.label}<br />{t.range}</span>)}</div>
                    <p className="cm-hint">{hint}</p>

                    <div className="cm-fee">
                        <div><small>Commission per order</small><strong>{fmt(v)}%</strong></div>
                        <div className="cm-fee-r">On a ₹1,000 order<br /><b>you pay ₹{inr(ex.fee)}</b><small>+ ₹{inr(ex.gst)} GST ({MARKETING_FEE_GST_PERCENT}%)</small></div>
                    </div>
                    <p className="cm-note">Charged only when you get an order. No order, no charge.</p>
                </div>
            </div>
        </div>
    );
}