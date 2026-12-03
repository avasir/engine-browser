// 桌面版以 file:// 加载，/api 相对路径无效，直连本地后端；
// 开发/网页版走 /api 由 Vite proxy 转发到后端。
const BASE = window.location.protocol === 'file:'
  ? 'http://127.0.0.1:8000/api'
  : (import.meta.env.VITE_API_BASE || '/api');

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const json = await res.json();
  if (json.code !== 0) throw new Error(json.message || '请求失败');
  return json.data;
}

export const getEngines = () => request('/engines');
export const search = (query, engineKey) =>
  request('/search', { method: 'POST', body: JSON.stringify({ query, engineKey }) });
export const getHistory = (limit = 20) => request(`/history?limit=${limit}`);
export const clearHistory = () => request('/history', { method: 'DELETE' });
