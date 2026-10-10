const host = globalThis.location?.hostname || 'localhost';
const API_BASE_URL =
  (import.meta as any).env?.VITE_API_URL || `http://${host}:3001/api`;

export interface ContactPayload {
  name: string;
  company: string;
  email: string;
  segment?: string;
  message?: string;
}

export const artisansApi = {
  async contact(payload: ContactPayload): Promise<{ ok: true }> {
    const res = await fetch(`${API_BASE_URL}/buyer/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const msg = (await res.json().catch(() => ({}))).message || res.statusText;
      throw new Error(Array.isArray(msg) ? msg.join(', ') : msg);
    }
    return res.json();
  },
};
