import { auth } from '../lib/firebase';

const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxpsEcpoymYe4N8QTO6ASXIHWEs7Eu-40vi4es2OfNEjzbac9aQtoQEEDEZ7OQwYxsr/exec';
type AppsScriptResponse<T> = { ok: true; data?: T; [key: string]: unknown };
function encodeValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
/** JSONP client. Objects are JSON-encoded instead of becoming '[object Object]'. */
export async function callGajiBackend<T = unknown>(action: string, extra: Record<string, unknown> = {}, options: { authenticated?: boolean; timeoutMs?: number } = {}): Promise<AppsScriptResponse<T>> {
  const user = auth.currentUser;
  const authenticated = options.authenticated !== false;
  if (authenticated && !user) throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');
  const token = authenticated ? await user!.getIdToken() : '';
  const callbackName = 'gajiQudwahCallback_' + Date.now() + '_' + Math.random().toString(36).slice(2);
  const params = new URLSearchParams({ action, ...Object.fromEntries(Object.entries(extra).map(([key, value]) => [key, encodeValue(value)])), callback: callbackName });
  if (token) params.set('token', token);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    let settled = false;
    const cleanup = () => { window.clearTimeout(timeout); delete (window as unknown as Record<string, unknown>)[callbackName]; script.remove(); };
    const finish = (fn: () => void) => { if (settled) return; settled = true; cleanup(); fn(); };
    const timeout = window.setTimeout(() => finish(() => reject(new Error('Waktu koneksi ke Google Apps Script habis. Periksa deployment Web App.'))), options.timeoutMs ?? 20000);
    (window as unknown as Record<string, unknown>)[callbackName] = (result: unknown) => {
      const response = result as AppsScriptResponse<T> | undefined;
      finish(() => { if (!response || response.ok !== true) reject(new Error(String((response as { message?: unknown } | undefined)?.message || 'Respons server tidak valid.'))); else resolve(response); });
    };
    script.onerror = () => finish(() => reject(new Error('Tidak dapat memuat respons Google Apps Script.')));
    script.src = APPS_SCRIPT_URL + '?' + params.toString();
    document.head.appendChild(script);
  });
}
