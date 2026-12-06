import React, { useState, useEffect, useRef } from 'react';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import OPDManagement from './pages/OPDManagement';
import PatientRegistration from './pages/PatientRegistration';
import PatientOverview from './pages/PatientOverview';
import Pharmacy from './pages/Pharmacy';
import Laboratory from './pages/Laboratory';
import Billing from './pages/Billing';
import InpatientAdmissions from './pages/InpatientAdmissions';
import AIAssistant from './pages/AIAssistant';
import AuditLogs from './pages/AuditLogs';
import { useAuth } from './context/AuthContext';
import { getRoleConfig } from './config/roles';

export default function App() {
  const { user } = useAuth();
  const roleConfig = getRoleConfig(user?.role);

  const [currentPage, setCurrentPage] = useState(roleConfig.defaultPage);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [opdSearch, setOpdSearch] = useState({ query: '', filterType: 'all', nonce: 0 });
  const prevRoleRef = useRef(user?.role);

  // When the active user role changes, switch to that role's default workspace
  useEffect(() => {
    if (user?.role && user.role !== prevRoleRef.current) {
      prevRoleRef.current = user.role;
      const cfg = getRoleConfig(user.role);
      setCurrentPage(cfg.defaultPage);
    } else if (user?.role && !roleConfig.allowedPages.includes(currentPage)) {
      setCurrentPage(roleConfig.defaultPage);
    }
  }, [user?.role]);

  const handleNavigate = (page, params = {}) => {
    if (!roleConfig.allowedPages.includes(page)) {
      setCurrentPage(roleConfig.defaultPage);
      return;
    }
    if (params.patientId) {
      setSelectedPatientId(params.patientId);
    }
    if (params.search !== undefined) {
      setOpdSearch({
        query: params.search,
        filterType: params.filterType || 'all',
        nonce: Date.now()
      });
    }
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderPage = () => {
    if (!roleConfig.allowedPages.includes(currentPage)) {
      return (
        <div className="p-8 text-center text-slate-600">
          <h2 className="text-lg font-bold text-slate-800">Access Restricted</h2>
          <p className="text-xs mt-1">
            Your current role ({roleConfig.label}) does not have permission to view this module.
          </p>
        </div>
      );
    }

    switch (currentPage) {
      case 'dashboard':
        return <Dashboard onNavigate={handleNavigate} />;
      case 'opd':
      case 'appointments':
        return <OPDManagement onNavigate={handleNavigate} externalSearch={opdSearch} />;
      case 'registration':
        return <PatientRegistration onNavigate={handleNavigate} />;
      case 'patient-overview':
        return <PatientOverview selectedPatientId={selectedPatientId} onNavigate={handleNavigate} />;
      case 'pharmacy':
        return <Pharmacy onNavigate={handleNavigate} />;
      case 'laboratory':
        return <Laboratory onNavigate={handleNavigate} />;
      case 'billing':
        return <Billing onNavigate={handleNavigate} />;
      case 'inpatient':
        return <InpatientAdmissions onNavigate={handleNavigate} />;
      case 'ai-assistant':
        return <AIAssistant onNavigate={handleNavigate} />;
      case 'audit':
        return <AuditLogs onNavigate={handleNavigate} />;
      default:
        return <OPDManagement onNavigate={handleNavigate} externalSearch={opdSearch} />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-100">
      <Navbar onNavigate={handleNavigate} currentPage={currentPage} />
      <div className="flex flex-1">
        <Sidebar currentPage={currentPage} onNavigate={handleNavigate} />
        <main className="flex-1 overflow-x-hidden">
          {renderPage()}
        </main>
      </div>
    </div>
  );
}
