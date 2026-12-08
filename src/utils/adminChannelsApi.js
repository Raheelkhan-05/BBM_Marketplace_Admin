// utils/adminChannelsApi.js — admin client for the owned channels (/api/admin/ext/channels). Never throws.
import { API_BASE } from "./api.js";

async function call(token, method, path, { body, signal } = {}) {
    try {
        const headers = { Authorization: `Bearer ${token}` };
        if (body !== undefined) headers["Content-Type"] = "application/json";
        const res = await fetch(`${API_BASE}/admin/ext/channels${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal });
        try { return { status: res.status, ...(await res.json()) }; }
        catch { return { success: false, status: res.status, message: "Unexpected server response." }; }
    } catch (e) {
        if (e?.name === "AbortError") return { aborted: true, success: false };
        return { success: false, message: "Network error. Please check your connection." };
    }
}
const id = encodeURIComponent;

export const chOverview = (token, signal) => call(token, "GET", "/overview", { signal });
export const chPushSchedule = (token, oid, body) => call(token, "POST", `/orders/${id(oid)}/push/schedule`, { body });
export const chPushTest = (token, body) => call(token, "POST", "/push/test", { body });
export const chMailSchedule = (token, oid, body) => call(token, "POST", `/orders/${id(oid)}/mail/schedule`, { body });
export const chMailTest = (token, oid, body) => call(token, "POST", `/orders/${id(oid)}/mail/test`, { body });
export const chWaStart = (token, oid) => call(token, "POST", `/orders/${id(oid)}/whatsapp/start`, { body: {} });
export const chWaFinish = (token, oid, body) => call(token, "POST", `/orders/${id(oid)}/whatsapp/finish`, { body });
export const chCreateIssue = (token, body) => call(token, "POST", "/issues", { body });
export const chPatchIssue = (token, iid, body) => call(token, "PATCH", `/issues/${id(iid)}`, { body });
export const chDeleteIssue = (token, iid) => call(token, "DELETE", `/issues/${id(iid)}`);
export const chTestIssue = (token, iid) => call(token, "POST", `/issues/${id(iid)}/test`, { body: {} });
export const chSendIssue = (token, iid, body) => call(token, "POST", `/issues/${id(iid)}/send`, { body });
export const chSetAudience = (token, optionId, maxAudience) => call(token, "PATCH", `/options/${id(optionId)}/audience`, { body: { maxAudience } });
export const chRunSweep = (token) => call(token, "POST", "/sweep", { body: {} });

// The list is a file, so it is fetched as a blob (the request needs the login header).
export async function chWaCsv(token, oid) {
    try {
        const res = await fetch(`${API_BASE}/admin/ext/channels/orders/${id(oid)}/whatsapp/contacts.csv`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) { let m = "Couldn't download the list."; try { m = (await res.json()).message || m; } catch { /* not JSON */ } return { success: false, message: m }; }
        const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "")?.[1] || "contacts.csv";
        return { success: true, blob: await res.blob(), name };
    } catch { return { success: false, message: "Network error. Please check your connection." }; }
}