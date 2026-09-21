const API_BASE_URL = '/api/v1';

export const api = {
  async request(endpoint, options = {}) {
    const token = localStorage.getItem('access_token');
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      localStorage.removeItem('access_token');
      localStorage.removeItem('user');
      window.dispatchEvent(new Event('auth-expired'));
      throw new Error('Authentication required');
    }

    const data = await response.json();

    if (!response.ok) {
      const message = data?.error?.message || data?.message || 'API request failed';
      const details = data?.error?.details;
      const detailText = Array.isArray(details) && details.length
        ? `: ${details.map((d) => d.field ? `${d.field} ${d.issue}` : JSON.stringify(d)).join(', ')}`
        : '';
      throw new Error(`${message}${detailText}`);
    }

    return data.data;
  },

  async requestRaw(endpoint, options = {}) {
    const token = localStorage.getItem('access_token');
    const headers = {
      ...options.headers,
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      localStorage.removeItem('access_token');
      localStorage.removeItem('user');
      window.dispatchEvent(new Event('auth-expired'));
      throw new Error('Authentication required');
    }

    if (!response.ok) {
      let message = 'API request failed';
      try {
        const data = await response.json();
        message = data?.error?.message || data?.message || message;
      } catch {
        // non-JSON error body
      }
      throw new Error(message);
    }

    return response;
  },

  async download(endpoint, filename) {
    const response = await this.requestRaw(endpoint, { method: 'GET' });
    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const name = filename || match?.[1] || 'download';
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },

  get(endpoint, options) {
    return this.request(endpoint, { ...options, method: 'GET' });
  },

  post(endpoint, body, options) {
    return this.request(endpoint, {
      ...options,
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  put(endpoint, body, options) {
    return this.request(endpoint, {
      ...options,
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },

  patch(endpoint, body, options) {
    return this.request(endpoint, {
      ...options,
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  delete(endpoint, options) {
    return this.request(endpoint, { ...options, method: 'DELETE' });
  }
};
