// adminUi.jsx — small shared pieces for the external-services admin screens (same look as AdminAdsPage).
import { AlertTriangle, X } from "lucide-react";

export const INK = "#141B22", MUTED = "#5B6672", HAIR = "rgba(20,27,34,0.10)", PRIMARY = "#0B5563", GOOD = "#12794A", BAD = "#B3261E", WARN = "#92600A";
export const inputCls = "min-h-[40px] w-full rounded-xl border bg-white px-3 text-[14px] outline-none focus:ring-2 focus:ring-[#0B7285]/40";

export const ADMIN_STATUS = {
    paid: { label: "New", bg: "#E6F3F5", fg: "#0B7285" },
    contacted: { label: "Contacted", bg: "#E6F3F5", fg: "#0B7285" },
    brief_confirmed: { label: "Brief confirmed", bg: "#E6F3F5", fg: "#0B7285" },
    creative_in_progress: { label: "Creative in progress", bg: "#E6F3F5", fg: "#0B7285" },
    awaiting_approval: { label: "Awaiting seller approval", bg: "#FEF6E7", fg: WARN },
    compliance_check: { label: "Compliance check", bg: "#E6F3F5", fg: "#0B7285" },
    campaign_setup: { label: "Campaign setup", bg: "#E6F3F5", fg: "#0B7285" },
    live: { label: "Live", bg: "#E7F6EE", fg: GOOD },
    completed: { label: "Completed", bg: "#F1F4F6", fg: MUTED },
    report_sent: { label: "Report sent", bg: "#E7F6EE", fg: GOOD },
    closed: { label: "Closed", bg: "#F1F4F6", fg: MUTED },
    on_hold: { label: "On hold", bg: "#FEF6E7", fg: WARN },
    cancelled: { label: "Cancelled", bg: "#FDECEA", fg: BAD },
};
export const statusLabel = (s) => ADMIN_STATUS[s]?.label || s;

export const T_LABELS = {
    location: { city: "Seller's city", state: "Seller's state", selected_states: "Selected states", all_india: "All India" },
    buyer: {
        retailers: "Retailers", wholesalers: "Wholesalers", distributors: "Distributors", manufacturers: "Manufacturers",
        institutions: "Hotels / Restaurants / Institutions", contractors: "Contractors", resellers: "Resellers",
    },
    size: { small: "Small shop", medium: "Medium business", large: "Large business" },
    lang: { hindi: "Hindi", english: "English", gujarati: "Gujarati", hinglish: "Hinglish" },
    gender: { all: "All genders", male: "Men", female: "Women" },
};

export function waLink(num) {
    let d = String(num || "").replace(/\D/g, "");
    if (d.length === 10) d = `91${d}`;
    return d ? `https://wa.me/${d}` : null;
}

// Deadline text for the order's current stage.
export function slaInfo(o) {
    if (!o.sla_due_at || ["closed", "cancelled", "on_hold"].includes(o.status)) return null;
    const ms = new Date(o.sla_due_at).getTime() - Date.now();
    const h = Math.round(Math.abs(ms) / 3600000);
    const dur = h < 1 ? "under 1 h" : h < 48 ? `${h} h` : `${Math.round(h / 24)} d`;
    const seller = o.status === "awaiting_approval";
    return {
        late: ms < 0 && !seller, seller,
        text: seller ? (ms < 0 ? `Seller is ${dur} past the 48 h window` : `Seller has ${dur} left`) : ms < 0 ? `Overdue by ${dur}` : `Due in ${dur}`,
    };
}

export function Pill({ s }) {
    const v = typeof s === "string" ? ADMIN_STATUS[s] || { label: s, bg: "#F1F4F6", fg: MUTED } : s;
    return <span className="shrink-0 rounded-full px-2.5 py-[3px] text-[11px] font-extrabold" style={{ background: v.bg, color: v.fg }}>{v.label}</span>;
}
export function Err({ children }) {
    return children ? (
        <p role="alert" className="mt-2 flex items-start gap-1.5 rounded-xl px-3 py-2 text-[13px] font-semibold" style={{ background: "#FDECEA", color: BAD }}>
            <AlertTriangle className="mt-[2px] h-4 w-4 shrink-0" aria-hidden="true" />{children}
        </p>
    ) : null;
}
export function Switch({ on, onChange, disabled, label }) {
    return (
        <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
            className="relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-50" style={{ background: on ? "#22A06B" : "#D9DEE2" }}>
            <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform" style={{ transform: on ? "translateX(16px)" : "none" }} />
        </button>
    );
}
export function Field({ label, hint, children }) {
    return (
        <label className="block">
            <span className="mb-1 block text-[12px] font-bold" style={{ color: MUTED }}>{label}</span>
            {children}
            {hint && <span className="mt-1 block text-[11.5px]" style={{ color: MUTED }}>{hint}</span>}
        </label>
    );
}
export function Card({ title, right, children, tone }) {
    return (
        <section className="rounded-2xl border bg-white p-4" style={{ borderColor: tone || HAIR }}>
            {(title || right) && (
                <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="text-[14.5px] font-extrabold" style={{ color: INK }}>{title}</h3>{right}
                </div>
            )}
            {children}
        </section>
    );
}
export function Modal({ title, onClose, children }) {
    return (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
            <div className="max-h-[92dvh] w-full max-w-lg overflow-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl" data-lenis-prevent>
                <div className="flex items-start justify-between gap-3">
                    <h2 className="text-[18px] font-extrabold" style={{ color: INK }}>{title}</h2>
                    <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 hover:bg-slate-100"><X className="h-5 w-5" /></button>
                </div>
                {children}
            </div>
        </div>
    );
}