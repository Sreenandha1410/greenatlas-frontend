import axios from 'axios';

// Base API URL
const BASE =
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: BASE,
});

// Attach token if logged in
api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem('token');

  if (token) {
    cfg.headers.Authorization = `Bearer ${token}`;
  }

  return cfg;
});

// Automatically handle expired tokens
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      // Clear invalid/expired credentials
      localStorage.removeItem('token');
      localStorage.removeItem('role');
      // If currently on an admin page, redirect to login
      if (window.location.pathname.startsWith('/admin')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

const enc = encodeURIComponent;

// Safe interceptor with try/catch
api.interceptors.request.use((cfg) => {
  try {
    const token = localStorage.getItem('token');
    if (token) cfg.headers.Authorization = `Bearer ${token}`;
  } catch {
    // Ignore storage access errors
  }
  return cfg;
});

// ==================== TREES ====================

export const getTrees = (params) =>
  api.get('/trees', { params });

export const getTree = (id) => api.get(`/trees/${enc(id)}`);

export const addTree = (data) =>
  api.post('/trees', data);

export const updateTree = (id, data) => api.put(`/trees/${enc(id)}`, data);

export const deleteTree = (id) => api.delete(`/trees/${enc(id)}`);

export const getStats = () =>
  api.get('/trees/stats');

export const getDetailedStats = () =>
  api.get('/trees/stats/detailed');

export const getTreeQR = (id) => api.get(`/trees/${enc(id)}/qr`);

export const getNearbyTrees = (id, radius) =>
  api.get(`/trees/${enc(id)}/nearby`, { params: { radius } });

// ==================== SPECIES ====================

export const getSpecies = () =>
  api.get('/species');

export const getSpeciesOne = (name) => api.get(`/species/${enc(name)}`);

export const addSpecies = (data) =>
  api.post('/species', data);

export const updateSpecies = (id, data) => api.put(`/species/${enc(id)}`, data);

export const deleteSpecies = (id) => api.delete(`/species/${enc(id)}`);

// ==================== AREAS ====================

export const getAreas = () =>
  api.get('/areas');

export const addArea = (data) =>
  api.post('/areas', data);

export const deleteArea = (area) =>
  api.delete(`/areas/${encodeURIComponent(area)}`);

export const getAreaInfo = (area) =>
  api.get(`/areas/${encodeURIComponent(area)}/info`);

export const updateAreaInfo = (area, data) =>
  api.put(`/areas/${encodeURIComponent(area)}/info`, data);

// ==================== AUTHENTICATION ====================

export const login = (creds) =>
  api.post('/auth/login', creds);

export const changePassword = (data) =>
  api.put('/auth/change-password', data);

// ==================== IMAGES ====================

export const getTreeImages = (id) => api.get(`/trees/${enc(id)}/images`);

export const addTreeImage = (id, data) => api.post(`/trees/${enc(id)}/images`, data);

export const deleteTreeImage = (id, imgId) =>
  api.delete(`/trees/${enc(id)}/images/${enc(imgId)}`);

export const uploadImage = (formData) =>
  api.post('/trees/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });

// ==================== COMPLAINTS ====================

export const uploadComplaintImage = (formData) =>
  api.post('/complaints/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });

export const submitComplaint = (data) =>
  api.post('/complaints', data);

export const getComplaints = () =>
  api.get('/complaints');

export const updateComplaintStatus = (id, data) =>
  api.put(`/complaints/${enc(id)}/status`, data);

// ==================== EXPORT ====================

export const exportCSV = async (params = {}) => {
  const response = await api.get('/trees/export/csv', {
    params,
    responseType: 'blob',
  });
  const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'campus_trees.csv');
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

export const exportPDF = async (params = {}) => {
  const response = await api.get('/trees/export/pdf', {
    params,
    responseType: 'blob',
  });
  const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'campus_trees.pdf');
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

export const exportTable = async (tableName, format = 'csv') => {
  try {
    const token = localStorage.getItem('token');
    const response = await api.get(`/trees/export/table/${encodeURIComponent(tableName)}`, {
      params: { format },
      responseType: 'blob'
    });

    const mimeType = format === 'json' ? 'application/json' : 'text/csv';
    const blob = new Blob([response.data], { type: mimeType });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `green_atlas_${tableName}.${format}`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    // If the error response is a Blob, convert to text to read the real backend error message
    if (err.response && err.response.data instanceof Blob) {
      const errorText = await err.response.data.text();
      try {
        const errorJson = JSON.parse(errorText);
        throw new Error(errorJson.error || 'Export failed');
      } catch {
        throw new Error(errorText || 'Export failed');
      }
    }
    throw err;
  }
};


// ==================== VIEWS ====================

export const recordView = (payload) =>
  api.post('/trees/views', typeof payload === 'string' ? { path: payload } : payload);

export const getViewCount = () =>
  api.get('/trees/views');

// ==================== MAP EDITOR ====================


// Add to frontend/src/api/index.js. Reuse your existing Axios instance `api`.
export const updateTreeLocation = (id, coordinates) =>
  api.patch(`/trees/${encodeURIComponent(id)}/location`, coordinates);
export const getTreeLocationHistory = (id, params = {}) =>
  api.get(`/trees/${encodeURIComponent(id)}/location-history`, { params });
export const getRecentLocationUpdates = (limit = 20) =>
  api.get('/trees/location-history/recent', { params: { limit } });
export const undoTreeLocation = id =>
  api.post(`/trees/${encodeURIComponent(id)}/location/undo`);
export const exportLocationHistory = () =>
  api.get('/trees/location-history/export/csv', { responseType: 'blob' });


// ==================== BOARDS ====================
export const getBoards = (params) => api.get('/boards', { params });
export const getBoardStats = () => api.get('/boards/stats');
export const getMissingBoards = () => api.get('/boards/missing');
export const bulkAddBoards = (treeIds) => api.post('/boards/bulk', { treeIds });
export const addBoard = (data) => api.post('/boards', data);
export const updateBoard = (id, data) => api.put(`/boards/${enc(id)}`, data);
export const updateBoardStatus = (id, status) =>
  api.patch(`/boards/${enc(id)}/status`, { status });
export const updateBoardDates = (id, dates) =>
  api.patch(`/boards/${enc(id)}/dates`, dates);
export const deleteBoard = (id) => api.delete(`/boards/${enc(id)}`);
export const exportBoards = async () => {
  const response = await api.get('/boards/export/csv', { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.setAttribute('download', 'green_atlas_boards.csv');
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};


export default api;
