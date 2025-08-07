import axios from 'axios';

// Create axios instance
export const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:5000/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle auth errors
api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// API endpoints
export const authAPI = {
  login: (credentials: { username: string; password: string }) =>
    api.post('/auth/login', credentials),
  logout: () => api.post('/auth/logout'),
  profile: () => api.get('/auth/profile'),
  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    api.put('/auth/change-password', data),
};

export const devicesAPI = {
  getAll: (params?: any) => api.get('/devices', { params }),
  getById: (id: string) => api.get(`/devices/${id}`),
  create: (data: any) => api.post('/devices', data),
  update: (id: string, data: any) => api.put(`/devices/${id}`, data),
  delete: (id: string) => api.delete(`/devices/${id}`),
  getTypes: () => api.get('/devices/types/list'),
  getLocations: () => api.get('/devices/locations/list'),
};

export const activitiesAPI = {
  getAll: (params?: any) => api.get('/activities', { params }),
  getByDevice: (deviceId: string, params?: any) =>
    api.get(`/activities/device/${deviceId}`, { params }),
  getTypes: () => api.get('/activities/types'),
};

export const qrAPI = {
  generate: (deviceId: string) => api.post(`/qr/generate/${deviceId}`),
  getByDevice: (deviceId: string) => api.get(`/qr/device/${deviceId}`),
  scan: (qrData: string) => api.post('/qr/scan', { qrData }),
  bulkGenerate: (deviceIds: string[]) => api.post('/qr/bulk-generate', { deviceIds }),
};

export const usersAPI = {
  getAll: (params?: any) => api.get('/users', { params }),
  getById: (id: string) => api.get(`/users/${id}`),
  update: (id: string, data: any) => api.put(`/users/${id}`, data),
  delete: (id: string) => api.delete(`/users/${id}`),
  getRoles: () => api.get('/users/roles/list'),
  getStats: () => api.get('/users/stats/overview'),
};

export const reportsAPI = {
  dashboard: () => api.get('/reports/dashboard'),
  inventory: (params?: any) => api.get('/reports/inventory', { params }),
  activities: (params?: any) => api.get('/reports/activities', { params }),
  deviceTypes: () => api.get('/reports/device-types'),
  locations: () => api.get('/reports/locations'),
  warranty: (params?: any) => api.get('/reports/warranty', { params }),
  userActivity: (params?: any) => api.get('/reports/user-activity', { params }),
};

// Utility function to handle API errors
export const handleApiError = (error: any): string => {
  if (error.response?.data?.message) {
    return error.response.data.message;
  }
  if (error.response?.data?.error) {
    return error.response.data.error;
  }
  if (error.message) {
    return error.message;
  }
  return 'An unexpected error occurred';
};

// Utility function to format API response data
export const formatApiResponse = (response: any) => {
  return {
    data: response.data,
    status: response.status,
    headers: response.headers,
  };
};

// Export default api instance
export default api; 