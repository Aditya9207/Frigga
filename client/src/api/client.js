const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api';

export class ApiError extends Error {
  constructor(status, code, message, details = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    throw new ApiError(res.status, 'INVALID_RESPONSE', 'Server returned non-JSON response.');
  }

  if (!res.ok) {
    const err = payload?.error || {};
    throw new ApiError(
      res.status,
      err.code || 'REQUEST_FAILED',
      err.message || `Request failed with status ${res.status}`,
      Array.isArray(err.details) ? err.details : []
    );
  }

  return payload.data;
}

export const api = {
  health: () => request('/health'),
  listProjects: (page = 1, limit = 20) => request(`/projects?page=${page}&limit=${limit}`),
  getProject: (id) => request(`/projects/${id}`),
  createProject: (body) =>
    request('/projects', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateProject: (id, body) =>
    request(`/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  generatePlan: (projectId, expectedRevision) =>
    request(`/projects/${projectId}/plans`, {
      method: 'POST',
      body: JSON.stringify({ expectedRevision }),
    }),
  listProjectPlans: (projectId, mode = '', page = 1, limit = 10) => {
    const params = new URLSearchParams();
    if (mode) params.set('mode', mode);
    params.set('page', String(page));
    params.set('limit', String(limit));
    return request(`/projects/${projectId}/plans?${params.toString()}`);
  },
  getPlan: (planId) => request(`/plans/${planId}`),
  generateRollback: (planId, stepIndex) =>
    request(`/plans/${planId}/rollback`, {
      method: 'POST',
      body: JSON.stringify({ stepIndex }),
    }),
};
