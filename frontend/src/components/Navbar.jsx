import React, { useState } from 'react';
import {
  Building2, ChevronDown, Shield, X, Search
} from 'lucide-react';
import { useAuth, DEMO_ROLES } from '../context/AuthContext';
import { getRoleConfig } from '../config/roles';
import api from '../services/api';

export default function Navbar({ onNavigate }) {
  const { user, switchRole } = useAuth();
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const [searchFilter, setSearchFilter] = useState('pat_name');
  const [searchQuery, setSearchQuery] = useState('');
  const [quickResults, setQuickResults] = useState(null);
  const [searching, setSearching] = useState(false);

  const roleConfig = getRoleConfig(user?.role);

  const handleRoleSelect = async (roleKey) => {
    setRoleDropdownOpen(false);
    setQuickResults(null);
    await switchRole(roleKey);
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setQuickResults(null);
      if (roleConfig.allowedPages.includes('opd')) {
        onNavigate('opd', { search: '', filterType: 'all' });
      }
      return;
    }

    if (roleConfig.allowedPages.includes('opd')) {
      setQuickResults(null);
      onNavigate('opd', { search: q, filterType: searchFilter });
      return;
    }

    // For roles without OPD queue (e.g. Pharmacist, Lab Tech), show quick patient lookup popover
    setSearching(true);
    try {
      const res = await api.get(`/patients?search=${encodeURIComponent(q)}&filterType=${searchFilter}`);
      setQuickResults(res.data?.data || []);
    } catch (err) {
      setQuickResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setQuickResults(null);
    if (roleConfig.allowedPages.includes('opd')) {
      onNavigate('opd', { search: '', filterType: 'all' });
    }
  };

  return (
    <header className="bg-slate-800 text-white border-b border-slate-700 select-none sticky top-0 z-40">
      <div className="flex items-center justify-between px-4 py-2 text-sm gap-4">
        {/* Left: Brand Logo only (top menu removed to avoid duplicating sidebar) */}
        <div
          onClick={() => onNavigate(roleConfig.defaultPage)}
          className="flex items-center space-x-2 cursor-pointer font-bold tracking-wide text-lg text-teal-400 hover:text-teal-300 transition-colors shrink-0"
        >
          <Building2 className="w-6 h-6 text-teal-400" />
          <span>
            MEDICORE
            <span className="text-white text-xs font-normal ml-1 px-1.5 py-0.5 rounded bg-teal-800/80">
              ERP
            </span>
          </span>
        </div>

        {/* Center: Search Bar with Pat No / Pat Name / Mobile */}
        <div className="relative flex-1 max-w-xl hidden sm:block">
          <form
            onSubmit={handleSearchSubmit}
            className="flex items-center justify-between space-x-2 bg-slate-900/70 px-2.5 py-1 rounded border border-slate-700"
          >
            <div className="flex items-center space-x-2.5 text-[11px] text-slate-300 shrink-0">
              <label className="flex items-center cursor-pointer hover:text-white">
                <input
                  type="radio"
                  name="searchFilter"
                  checked={searchFilter === 'pat_no'}
                  onChange={() => setSearchFilter('pat_no')}
                  className="mr-1 accent-teal-500"
                />
                Pat No
              </label>
              <label className="flex items-center cursor-pointer hover:text-white">
                <input
                  type="radio"
                  name="searchFilter"
                  checked={searchFilter === 'pat_name'}
                  onChange={() => setSearchFilter('pat_name')}
                  className="mr-1 accent-teal-500"
                />
                Pat Name
              </label>
              <label className="flex items-center cursor-pointer hover:text-white">
                <input
                  type="radio"
                  name="searchFilter"
                  checked={searchFilter === 'mobile'}
                  onChange={() => setSearchFilter('mobile')}
                  className="mr-1 accent-teal-500"
                />
                Mobile
              </label>
            </div>

            <div className="flex items-center flex-1">
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder={
                    searchFilter === 'pat_no'
                      ? 'Search by Patient No (e.g. MC-2026-0001)...'
                      : searchFilter === 'mobile'
                      ? 'Search by Mobile No (e.g. 9841234567)...'
                      : 'Search by Patient Name (e.g. Atul)...'
                  }
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-800 text-white text-xs pl-2.5 pr-6 py-1 rounded-l border border-slate-600 focus:outline-none focus:border-teal-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    title="Clear search"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={searching}
                className="bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold px-3 py-1 rounded-r border border-teal-600 flex items-center space-x-1"
              >
                <Search className="w-3 h-3" />
                <span>Go!</span>
              </button>
            </div>
          </form>

          {/* Quick results popover for roles without OPD Queue access */}
          {quickResults !== null && (
            <div className="absolute left-0 right-0 mt-1 bg-slate-900 border border-slate-700 rounded shadow-xl z-50 max-h-64 overflow-y-auto">
              <div className="px-3 py-1.5 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                <span>Matching Patients ({quickResults.length})</span>
                <button
                  onClick={() => setQuickResults(null)}
                  className="text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>
              {quickResults.length === 0 ? (
                <div className="p-3 text-xs text-slate-400">No patients found matching "{searchQuery}".</div>
              ) : (
                quickResults.map((p) => (
                  <div
                    key={p.id}
                    className="px-3 py-2 border-b border-slate-800/60 text-xs flex items-center justify-between hover:bg-slate-800"
                  >
                    <div>
                      <div className="font-semibold text-white">
                        {p.firstName} {p.lastName}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {p.patientNumber} • {p.phone || 'No phone'}
                      </div>
                    </div>
                    {roleConfig.allowedPages.includes('patient-overview') && (
                      <button
                        onClick={() => {
                          setQuickResults(null);
                          onNavigate('patient-overview', { patientId: p.id });
                        }}
                        className="bg-teal-600 hover:bg-teal-500 text-white px-2 py-1 rounded text-[11px]"
                      >
                        Open EMR
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Right: Role Switcher & User Profile */}
        <div className="flex items-center space-x-3 shrink-0">
          <div className="relative">
            <button
              onClick={() => setRoleDropdownOpen(!roleDropdownOpen)}
              className="flex items-center space-x-2 bg-slate-700/80 hover:bg-slate-700 px-2.5 py-1.5 rounded border border-slate-600 transition"
              title="Switch active user role"
            >
              <Shield className="w-3.5 h-3.5 text-teal-400" />
              <div className="text-left text-xs">
                <span className="text-[10px] text-teal-300 block leading-tight uppercase font-mono">Active Role</span>
                <span className="font-semibold text-white">{user?.role?.replace('_', ' ') || 'DOCTOR'}</span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-1" />
            </button>

            {roleDropdownOpen && (
              <div className="absolute right-0 mt-1 w-64 bg-slate-900 border border-slate-700 rounded shadow-xl py-1 z-50">
                <div className="px-3 py-1.5 border-b border-slate-800 text-[11px] text-slate-400 uppercase font-semibold">
                  Switch Active Role
                </div>
                {DEMO_ROLES.map((r) => (
                  <button
                    key={r.role}
                    onClick={() => handleRoleSelect(r.role)}
                    className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between hover:bg-slate-800 transition ${
                      user?.role === r.role ? 'text-teal-400 font-bold bg-slate-800/60' : 'text-slate-300'
                    }`}
                  >
                    <span>{r.label}</span>
                    <span className="text-[10px] text-slate-500">{r.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center space-x-2 pl-2 border-l border-slate-700">
            <div className="w-7 h-7 rounded-full bg-teal-600 flex items-center justify-center text-white font-bold text-xs">
              {user?.name ? user.name[0] : 'U'}
            </div>
            <div className="hidden md:block text-left text-xs leading-tight">
              <span className="font-medium text-slate-200 block truncate max-w-[130px]">
                {user?.name || 'Dr. Sagun Adhikari'}
              </span>
              <span className="text-[10px] text-slate-400">{user?.role || 'Staff'}</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
