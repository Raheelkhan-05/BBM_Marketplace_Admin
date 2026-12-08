// utils/adminExtApi.js — admin client for /api/admin/ext (mounted behind requireAuth + requireAdmin).
// Resolves to the server JSON; never throws.
import { API_BASE } from "./api.js";

async function call(token, method, path, { body, form, signal } = {}) {
    try {
        const headers = { Authorization: `Bearer ${token}` };
        let payload;
        if (form) payload = form;
        else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
        const res = await fetch(`${API_BASE}/admin/ext${path}`, { method, headers, body: payload, signal });
        try { return { status: res.status, ...(await res.json()) }; }
        catch { return { success: false, status: res.status, message: "Unexpected server response." }; }
    } catch (e) {
        if (e?.name === "AbortError") return { aborted: true, success: false };
        return { success: false, message: "Network error. Please check your connection." };
    }
}
const qs = (o) => {
    const p = new URLSearchParams();
    Object.entries(o || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "" && v !== false) p.set(k, String(v)); });
    const s = p.toString();
    return s ? `?${s}` : "";
};
const id = encodeURIComponent;

export const extGetSummary = (token, signal) => call(token, "GET", "/summary", { signal });
export const extGetOrders = (token, params, signal) => call(token, "GET", `/orders${qs(params)}`, { signal });
export const extGetOrder = (token, oid, signal) => call(token, "GET", `/orders/${id(oid)}`, { signal });
export const extTransition = (token, oid, body) => call(token, "POST", `/orders/${id(oid)}/transition`, { body });
export const extAssign = (token, oid, to) => call(token, "POST", `/orders/${id(oid)}/assign`, { body: { to } });
export const extAdminMessage = (token, oid, text, internal) => call(token, "POST", `/orders/${id(oid)}/message`, { body: { text, internal } });
export const extAddCreative = (token, oid, form) => call(token, "POST", `/orders/${id(oid)}/creative`, { form });
export const extAdminCancel = (token, oid, body) => call(token, "POST", `/orders/${id(oid)}/cancel`, { body });
export const extComplete = (token, oid, spend) => call(token, "POST", `/orders/${id(oid)}/complete`, { body: { spend } });
export const extGoodwill = (token, oid, body) => call(token, "POST", `/orders/${id(oid)}/goodwill`, { body });
export const extAddReport = (token, oid, body) => call(token, "POST", `/orders/${id(oid)}/report`, { body });
export const extRunSweep = (token) => call(token, "POST", "/sweep", { body: {} });

export const extGetCatalog = (token, signal) => call(token, "GET", "/catalog", { signal });
export const extPatchService = (token, sid, body) => call(token, "PATCH", `/services/${id(sid)}`, { body });
export const extPatchOption = (token, oid, body) => call(token, "PATCH", `/options/${id(oid)}`, { body });
export const extPatchSettings = (token, body) => call(token, "PATCH", "/settings", { body });
export const extGetRestricted = (token, signal) => call(token, "GET", "/restricted-terms", { signal });
export const extAddRestricted = (token, body) => call(token, "POST", "/restricted-terms", { body });
export const extDeleteRestricted = (token, rid) => call(token, "DELETE", `/restricted-terms/${id(rid)}`);
export const extGetStaff = (token, signal) => call(token, "GET", "/staff", { signal });
export const extPutStaff = (token, body) => call(token, "PUT", "/staff", { body });
export const extDeleteStaff = (token, uid) => call(token, "DELETE", `/staff/${id(uid)}`);