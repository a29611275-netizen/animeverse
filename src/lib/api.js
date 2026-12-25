const TOKEN_KEY = 'animeverse_token';
const VISITOR_KEY = 'animeverse_visitor_id';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getVisitorId() {
  let vid = localStorage.getItem(VISITOR_KEY);
  if (!vid) {
    vid = `v_${Math.random().toString(36).slice(2, 12)}_${Date.now().toString(36)}`;
    localStorage.setItem(VISITOR_KEY, vid);
  }
  return vid;
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    'x-visitor-id': getVisitorId(),
    ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(path, {
    ...options,
    headers,
    body:
      options.body && typeof options.body !== 'string' && !(options.body instanceof FormData)
        ? JSON.stringify(options.body)
        : options.body,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || 'Unexpected response from server' };
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadImageFile(file) {
  if (!file) throw new Error('No file selected.');
  if (file.size > 4 * 1024 * 1024) {
    throw new Error('Image must be smaller than 4 MB.');
  }
  const dataUrl = await fileToDataUrl(file);
  const res = await apiFetch('/api/uploads', {
    method: 'POST',
    body: { dataUrl },
  });
  return res.url;
}
