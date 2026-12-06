import axios from 'axios';

const api = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json'
  }
});

// Client-side in-memory cache + inflight request deduplication
const clientCache = new Map();
const inflightGets = new Map();
const CACHE_TTL_MS = 120 * 1000; // 2 minutes

export function populateClientCache(url, data) {
  clientCache.set(url, {
    data,
    expiresAt: Date.now() + CACHE_TTL_MS
  });
}

export function clearClientCache() {
  clientCache.clear();
}

// Build a role-scoped snapshot directly from already-fetched/preloaded dashboard data
export function getCachedDashboardSnapshot(role) {
  const r = (role || 'DOCTOR').toUpperCase();
  const getSlice = (url) => clientCache.get(url)?.data?.data || null;
  const snapshot = {};

  if (['PHARMACIST', 'HOSPITAL_ADMIN', 'SUPER_ADMIN'].includes(r)) {
    const meds = getSlice('/medicines');
    if (meds) {
      snapshot.medicines = meds.map((m) => ({
        name: m.name,
        category: m.category,
        unitPrice: m.unitPrice,
        reorderLevel: m.reorderLevel,
        totalStock: m.totalStock,
        isLowStock: m.isLowStock,
        hasNearExpiry: m.hasNearExpiry,
      }));
    }
  }

  if (['ACCOUNTANT', 'HOSPITAL_ADMIN', 'SUPER_ADMIN'].includes(r)) {
    const bills = getSlice('/bills');
    if (bills) {
      snapshot.bills = bills.map((b) => ({
        billNumber: b.billNumber,
        patientName: `${b.patient?.firstName || ''} ${b.patient?.lastName || ''}`.trim(),
        patientNumber: b.patient?.patientNumber,
        netAmount: b.netAmount,
        paidAmount: b.paidAmount,
        balanceAmount: b.balanceAmount,
        status: b.status,
      }));
    }
  }

  if (['LAB_TECHNICIAN', 'DOCTOR', 'HOSPITAL_ADMIN', 'SUPER_ADMIN'].includes(r)) {
    const orders = getSlice('/lab/orders');
    if (orders) {
      snapshot.labOrders = orders.map((o) => ({
        id: o.id,
        patientName: `${o.patient?.firstName || ''} ${o.patient?.lastName || ''}`.trim(),
        patientNumber: o.patient?.patientNumber,
        priority: o.priority,
        status: o.status,
        results: (o.results || []).map((res) => ({
          testName: res.testName,
          value: res.value,
          unit: res.unit,
          flag: res.flag,
        })),
      }));
    }
  }

  if (['DOCTOR', 'NURSE', 'RECEPTIONIST', 'HOSPITAL_ADMIN', 'SUPER_ADMIN'].includes(r)) {
    const patients = getSlice('/patients');
    if (patients) {
      snapshot.patients = patients.map((p) => ({
        patientNumber: p.patientNumber,
        name: `${p.firstName} ${p.lastName}`.trim(),
        gender: p.gender,
        bloodGroup: p.bloodGroup,
        phone: p.phone,
        allergies: p.allergies,
        chronicDiseases: p.chronicDiseases,
      }));
    }
    const appts = getSlice('/appointments');
    if (appts) {
      snapshot.appointments = appts.map((a) => ({
        caseNo: a.caseNo,
        patientName: `${a.patient?.firstName || ''} ${a.patient?.lastName || ''}`.trim(),
        doctorName: a.doctor?.user?.name || 'Doctor',
        department: a.doctor?.department?.name || 'General',
        status: a.status,
        startAt: a.startAt,
      }));
    }
    const wards = getSlice('/admissions/wards');
    if (wards) {
      snapshot.wards = wards.map((w) => ({
        name: w.name,
        wardType: w.wardType,
        beds: (w.beds || []).map((b) => ({
          bedNumber: b.bedNumber,
          status: b.status,
          dailyRate: b.dailyRate,
        })),
      }));
    }
  }

  return Object.keys(snapshot).length > 0 ? snapshot : null;
}

// Attach JWT token automatically
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('medicore_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => Promise.reject(error));

// Handle 401 gracefully
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      console.warn('Unauthorized request. Token may be expired.');
    }
    return Promise.reject(error);
  }
);

// Wrap api.get to use clientCache + inflight deduplication
const rawGet = api.get.bind(api);
api.get = (url, config = {}) => {
  const { forceRefresh, ...axiosConfig } = config;
  const skipCache =
    forceRefresh ||
    url.startsWith('/auth') ||
    url.startsWith('/audit');

  if (!skipCache) {
    const cached = clientCache.get(url);
    if (cached && Date.now() < cached.expiresAt) {
      return Promise.resolve({ data: cached.data, status: 200, fromCache: true });
    }
    if (inflightGets.has(url)) {
      return inflightGets.get(url);
    }
  } else if (forceRefresh) {
    axiosConfig.headers = {
      ...(axiosConfig.headers || {}),
      'x-bypass-cache': 'true'
    };
  }

  const reqPromise = rawGet(url, axiosConfig)
    .then((response) => {
      if (!url.startsWith('/auth') && !url.startsWith('/audit') && response?.data?.success !== false) {
        populateClientCache(url, response.data);
      }
      return response;
    })
    .finally(() => {
      inflightGets.delete(url);
    });

  if (!skipCache) {
    inflightGets.set(url, reqPromise);
  }

  return reqPromise;
};

// Automatically invalidate client cache on mutations
const wrapMutation = (method) => {
  const rawFn = api[method].bind(api);
  api[method] = async (url, ...args) => {
    const res = await rawFn(url, ...args);
    const isReadOnlyPost =
      url.startsWith('/auth') ||
      url.startsWith('/ai/chat') ||
      url.startsWith('/ai/analytics');
    if (!isReadOnlyPost) {
      clearClientCache();
    }
    return res;
  };
};

wrapMutation('post');
wrapMutation('patch');
wrapMutation('put');
wrapMutation('delete');

export default api;
