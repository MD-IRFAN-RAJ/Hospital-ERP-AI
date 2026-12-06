import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api, { populateClientCache, clearClientCache } from '../services/api';
import { useAuth } from './AuthContext';

const DataCacheContext = createContext();

export const DataCacheProvider = ({ children }) => {
  const { user, token } = useAuth();
  const [preloaded, setPreloaded] = useState(false);
  const [preloading, setPreloading] = useState(false);

  const preloadAll = useCallback(async (force = false) => {
    if (!localStorage.getItem('medicore_token')) return;
    setPreloading(true);
    try {
      const res = await api.get('/bootstrap', { forceRefresh: force });
      if (res.data?.success && res.data.data) {
        const d = res.data.data;
        populateClientCache('/patients', { success: true, count: d.patients.length, data: d.patients });
        populateClientCache('/doctors', { success: true, count: d.doctors.length, data: d.doctors });
        populateClientCache('/doctors/departments', { success: true, data: d.departments });
        populateClientCache('/appointments', { success: true, count: d.appointments.length, data: d.appointments });
        populateClientCache('/medicines', { success: true, count: d.medicines.length, data: d.medicines });
        populateClientCache('/lab/orders', { success: true, count: d.labOrders.length, data: d.labOrders });
        populateClientCache('/bills', { success: true, count: d.bills.length, data: d.bills });
        populateClientCache('/admissions/wards', { success: true, data: d.wards });

        // Warm up the first patient's full EMR overview in background
        if (d.patients.length > 0) {
          api.get(`/patients/${d.patients[0].id}`).catch(() => {});
        }
        setPreloaded(true);
      }
    } catch (err) {
      console.warn('Background preload skipped:', err.message);
    } finally {
      setPreloading(false);
    }
  }, []);

  useEffect(() => {
    if (user && token) {
      preloadAll(false);
    }
  }, [user?.id, token, preloadAll]);

  const refreshAll = async () => {
    clearClientCache();
    await preloadAll(true);
  };

  return (
    <DataCacheContext.Provider value={{ preloaded, preloading, preloadAll, refreshAll }}>
      {children}
    </DataCacheContext.Provider>
  );
};

export const useDataCache = () => useContext(DataCacheContext);
