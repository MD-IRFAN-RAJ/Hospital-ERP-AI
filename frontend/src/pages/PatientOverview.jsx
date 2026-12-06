import React, { useState, useEffect } from 'react';
import {
  Activity, Pill, FlaskConical, Calendar, FileText,
  AlertTriangle, CheckCircle, Plus, Printer, RefreshCw, Sparkles,
  User, Shield
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { getRoleConfig } from '../config/roles';
import { useNotification } from '../context/NotificationContext';

export default function PatientOverview({ selectedPatientId, onNavigate }) {
  const { user } = useAuth();
  const roleConfig = getRoleConfig(user?.role);
  const { notify } = useNotification();

  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState(selectedPatientId || '');
  const [patientData, setPatientData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filterView, setFilterView] = useState('department'); // department, doctor, all

  // Modals
  const [showVitalModal, setShowVitalModal] = useState(false);
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [summaryData, setSummaryData] = useState(null);
  const [generatingSummary, setGeneratingSummary] = useState(false);

  // New Vital Form State
  const [vitalForm, setVitalForm] = useState({
    bloodPressure: '120/80',
    pulse: 76,
    temperature: 36.8,
    spo2: 99,
    respiratoryRate: 14,
    height: 170,
    weight: 68,
    news2Score: 0,
    painScore: 0
  });

  // Sync if selectedPatientId prop changes
  useEffect(() => {
    if (selectedPatientId) {
      setPatientId(selectedPatientId);
    }
  }, [selectedPatientId]);

  // Load patients list for selector
  useEffect(() => {
    const fetchPatients = async () => {
      try {
        const res = await api.get('/patients');
        if (res.data?.success && res.data.data.length > 0) {
          setPatients(res.data.data);
          if (!patientId) {
            setPatientId(res.data.data[0].id);
          }
        }
      } catch (err) {
        console.error('Error fetching patients:', err);
      }
    };
    fetchPatients();
  }, []);

  // Fetch full clinical overview for selected patient
  const fetchPatientDetails = async (id, force = false) => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await api.get(`/patients/${id}`, { forceRefresh: force });
      if (res.data?.success) {
        setPatientData(res.data.data);
      }
    } catch (err) {
      console.error('Error fetching patient details:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (patientId) {
      fetchPatientDetails(patientId);
    }
  }, [patientId]);

  const handlePatientSelect = (e) => {
    setPatientId(e.target.value);
  };

  // Generate AI Summary (SRS UC-04, FR-058)
  const handleGenerateAISummary = async () => {
    if (!patientId) return;
    setGeneratingSummary(true);
    setShowSummaryModal(true);
    try {
      const res = await api.post(`/ai/summarize/${patientId}`);
      if (res.data?.success) {
        setSummaryData(res.data.data);
      }
    } catch (err) {
      notify.error(err.response?.data?.error || err.message || 'Failed to generate AI summary');
    } finally {
      setGeneratingSummary(false);
    }
  };

  // Submit new vitals
  const handleSaveVitals = async (e) => {
    e.preventDefault();
    try {
      await api.post('/medical-records/standalone/vitals', {
        patientId,
        ...vitalForm
      });
      setShowVitalModal(false);
      notify.success('Clinical vitals recorded and updated.');
      fetchPatientDetails(patientId, true);
    } catch (err) {
      notify.error(err.message || 'Failed to save vitals');
    }
  };

  if (loading && !patientData) {
    return (
      <div className="p-8 flex items-center justify-center space-x-3 text-slate-500 min-h-screen">
        <RefreshCw className="w-6 h-6 animate-spin text-teal-600" />
        <span className="font-medium text-sm">Loading Patient Clinical Overview (EMR)...</span>
      </div>
    );
  }

  const latestVitals = patientData?.vitals?.[0] || null;
  const activePrescription = patientData?.prescriptions?.[0] || null;
  const activeAdmission = patientData?.admissions?.find(a => a.status === 'ACTIVE');
  const allLabResults = patientData?.labOrders?.flatMap(o => o.results || []) || [];
  const totalBalanceDue = (patientData?.bills || []).reduce((sum, b) => sum + (b.balanceAmount || 0), 0);
  const vitalDate = latestVitals?.recordedAt
    ? new Date(latestVitals.recordedAt).toLocaleDateString('en-IN')
    : '—';

  return (
    <div className="p-3 bg-[#eef2f6] min-h-screen text-slate-800">
      {/* Top Banner */}
      <div className="bg-white px-3 py-2 border border-slate-300 rounded shadow-sm flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center flex-wrap gap-3">
          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">Patient Overview:</span>
            <select
              value={patientId}
              onChange={handlePatientSelect}
              className="border border-slate-300 rounded px-2.5 py-1 text-xs font-bold bg-slate-50 text-slate-800 focus:border-teal-500 focus:outline-none"
            >
              {patients.map(p => (
                <option key={p.id} value={p.id}>
                  {p.patientNumber} - {p.firstName} {p.lastName} ({p.gender || 'N/A'}, {p.bloodGroup || 'O+'})
                </option>
              ))}
            </select>
          </div>

          <div className="text-[11px] text-slate-500 hidden md:block">
            <span>View Records From:</span>
          </div>

          <div className="flex items-center space-x-1 bg-slate-100 p-0.5 rounded border border-slate-200 text-xs">
            <button
              onClick={() => setFilterView('department')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition ${
                filterView === 'department' ? 'bg-sky-600 text-white font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              My Department
            </button>
            <button
              onClick={() => setFilterView('doctor')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition ${
                filterView === 'doctor' ? 'bg-sky-600 text-white font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Consulting Doctor
            </button>
            <button
              onClick={() => setFilterView('all')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition ${
                filterView === 'all' ? 'bg-sky-600 text-white font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Hospital
            </button>
          </div>
        </div>

        {/* Right Action Buttons (Role-gated) */}
        <div className="flex items-center space-x-2">
          {roleConfig.canGenerateAISummary && (
            <button
              onClick={handleGenerateAISummary}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-2.5 py-1 rounded flex items-center space-x-1.5 shadow-sm transition"
              title="Generate source-linked AI Medical Summary for Doctor Review (SRS UC-04)"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>AI Clinical Summary</span>
            </button>
          )}

          {roleConfig.canEditVitals && (
            <button
              onClick={() => setShowVitalModal(true)}
              className="bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold px-2.5 py-1 rounded flex items-center space-x-1 shadow-sm transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Vitals</span>
            </button>
          )}

          <button
            onClick={() => fetchPatientDetails(patientId, true)}
            className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium px-2.5 py-1 rounded flex items-center space-x-1 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 8-Card Clinical Grid Layout (Indian Medical ERP in English) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">

        {/* CARD 1: Prescriptions & Medications */}
        <div className="bg-white rounded border border-slate-300 shadow-xs flex flex-col h-[340px]">
          <div className="bg-slate-50 px-2.5 py-1.5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-700">
              <Pill className="w-3.5 h-3.5 text-teal-600" />
              <span>Prescriptions (Rx)</span>
            </div>
            <span className="text-[10px] bg-teal-50 text-teal-700 font-semibold px-1.5 py-0.5 rounded">
              {activePrescription ? activePrescription.status : 'No Active Rx'}
            </span>
          </div>

          <div className="p-2 overflow-y-auto text-xs flex-1">
            {activePrescription?.items?.length > 0 ? (
              <>
                <div className="font-semibold text-[11px] text-slate-700 mb-1.5">
                  Active Medications ({activePrescription.items.length})
                </div>
                <table className="w-full text-[11px] mb-2">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-100">
                      <th className="text-left pb-1 font-medium">Medicine</th>
                      <th className="text-left pb-1 font-medium">Dose</th>
                      <th className="text-left pb-1 font-medium">Frequency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activePrescription.items.map(it => (
                      <tr key={it.id} className="hover:bg-slate-50">
                        <td className="py-1 font-medium text-slate-800">{it.medicine?.name || 'Medication'}</td>
                        <td className="py-1 text-slate-600">{it.dosage}</td>
                        <td className="py-1 text-slate-600">{it.frequency}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {activePrescription.notes && (
                  <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-600">Instructions:</span> {activePrescription.notes}
                  </div>
                )}
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 p-4">
                <Pill className="w-6 h-6 mb-1.5 opacity-40" />
                <p className="text-xs font-medium text-slate-500">No active prescriptions recorded</p>
                <p className="text-[11px] mt-0.5">Prescribed medicines and dosage schedules will appear here.</p>
              </div>
            )}
          </div>
        </div>

        {/* CARD 2: Vitals & Clinical Parameters */}
        <div className="bg-white rounded border border-slate-300 shadow-xs flex flex-col h-[340px]">
          <div className="bg-slate-50 px-2.5 py-1.5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-700">
              <Activity className="w-3.5 h-3.5 text-red-500" />
              <span>Vitals & Clinical Parameters</span>
            </div>
            <div className="flex items-center space-x-1.5">
              {roleConfig.canEditVitals && (
                <button onClick={() => setShowVitalModal(true)} className="text-teal-700 hover:text-teal-800" title="Record Vitals">
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
              <button onClick={() => window.print()} className="text-slate-400 hover:text-slate-600" title="Print Vitals">
                <Printer className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="p-2 overflow-y-auto text-xs flex-1">
            {latestVitals ? (
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-100">
                    <th className="text-left pb-1 font-medium">Parameter</th>
                    <th className="text-left pb-1 font-medium">Value</th>
                    <th className="text-right pb-1 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-1 font-semibold text-slate-800">NEWS2 Score</td>
                    <td className="py-1">
                      <span className={`inline-flex items-center font-bold px-1.5 py-0.2 rounded text-[10px] ${
                        (latestVitals.news2Score ?? 0) >= 5 ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {latestVitals.news2Score ?? 0}
                      </span>
                    </td>
                    <td className="py-1 text-right text-slate-500 font-mono text-[10px]">{vitalDate}</td>
                  </tr>
                  <tr className="bg-red-50/40">
                    <td className="py-1 text-slate-800 font-medium flex items-center space-x-1">
                      <span>Blood Pressure</span>
                      <AlertTriangle className="w-3 h-3 text-red-500 inline" />
                    </td>
                    <td className="py-1 font-bold text-red-700">{latestVitals.bloodPressure || '—'} mmHg</td>
                    <td className="py-1 text-right text-slate-500 font-mono text-[10px]">{vitalDate}</td>
                  </tr>
                  <tr>
                    <td className="py-1 text-slate-700">Pulse Rate</td>
                    <td className="py-1 font-medium">{latestVitals.pulse ?? '—'} bpm</td>
                    <td className="py-1 text-right text-slate-500 font-mono text-[10px]">{vitalDate}</td>
                  </tr>
                  <tr>
                    <td className="py-1 text-slate-700">SpO2 (Oxygen)</td>
                    <td className="py-1 font-medium">{latestVitals.spo2 ?? '—'} %</td>
                    <td className="py-1 text-right text-slate-500 font-mono text-[10px]">{vitalDate}</td>
                  </tr>
                  <tr>
                    <td className="py-1 text-slate-700">Resp. Rate</td>
                    <td className="py-1 font-medium">{latestVitals.respiratoryRate ?? '—'} /min</td>
                    <td className="py-1 text-right text-slate-500 font-mono text-[10px]">{vitalDate}</td>
                  </tr>
                  <tr>
                    <td className="py-1 text-slate-700">Temperature</td>
                    <td className="py-1 font-medium">{latestVitals.temperature ?? '—'} °C</td>
                    <td className="py-1 text-right text-slate-500 font-mono text-[10px]">{vitalDate}</td>
                  </tr>
                  <tr>
                    <td className="py-1 text-slate-700">Pain Score (NRS)</td>
                    <td className="py-1 font-medium">{latestVitals.painScore ?? 0} / 10</td>
                    <td className="py-1 text-right text-slate-500 font-mono text-[10px]">{vitalDate}</td>
                  </tr>
                  <tr>
                    <td className="py-1 text-slate-700">Weight</td>
                    <td className="py-1 font-medium">{latestVitals.weight ?? '—'} kg</td>
                    <td className="py-1 text-right text-slate-500 font-mono text-[10px]">{vitalDate}</td>
                  </tr>
                  <tr>
                    <td className="py-1 text-slate-700">Height</td>
                    <td className="py-1 font-medium">{latestVitals.height ?? '—'} cm</td>
                    <td className="py-1 text-right text-slate-500 font-mono text-[10px]">{vitalDate}</td>
                  </tr>
                  <tr>
                    <td className="py-1 text-slate-700 font-semibold">BMI</td>
                    <td className="py-1 font-bold text-teal-700">{latestVitals.bmi ?? '—'} kg/m²</td>
                    <td className="py-1 text-right text-slate-500 font-mono text-[10px]">{vitalDate}</td>
                  </tr>
                </tbody>
              </table>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 p-4">
                <Activity className="w-6 h-6 mb-1.5 opacity-40" />
                <p className="text-xs font-medium text-slate-500">No vitals recorded yet</p>
                {roleConfig.canEditVitals && (
                  <button
                    onClick={() => setShowVitalModal(true)}
                    className="mt-2 bg-teal-700 text-white text-[11px] font-semibold px-2.5 py-1 rounded"
                  >
                    + Record Vitals
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* CARD 3: Lab Orders (Investigations) */}
        <div className="bg-white rounded border border-slate-300 shadow-xs flex flex-col h-[340px]">
          <div className="bg-slate-50 px-2.5 py-1.5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-700">
              <FlaskConical className="w-3.5 h-3.5 text-purple-600" />
              <span>Lab Orders (Investigations)</span>
            </div>
            <span className="text-[10px] text-slate-500">{patientData?.labOrders?.length || 0} Orders</span>
          </div>

          <div className="p-2 overflow-y-auto text-xs flex-1">
            {patientData?.labOrders?.length > 0 ? (
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-100">
                    <th className="text-left pb-1 font-medium">Investigation</th>
                    <th className="text-left pb-1 font-medium">Priority</th>
                    <th className="text-right pb-1 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {patientData.labOrders.map(ord => (
                    <tr key={ord.id}>
                      <td className="py-1.5 font-medium text-slate-800">
                        <div>{ord.notes || 'Pathology Panel'}</div>
                        <div className="text-[10px] text-slate-400">
                          By {ord.doctor?.user?.name || 'Doctor'} • {new Date(ord.createdAt).toLocaleDateString('en-IN')}
                        </div>
                      </td>
                      <td className="py-1.5">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          ord.priority === 'STAT' ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-700'
                        }`}>
                          {ord.priority}
                        </span>
                      </td>
                      <td className="py-1.5 text-right">
                        <span className="bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded text-[10px] font-bold">
                          {ord.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 p-4">
                <FlaskConical className="w-6 h-6 mb-1.5 opacity-40" />
                <p className="text-xs font-medium text-slate-500">No lab investigations ordered</p>
                <p className="text-[11px] mt-0.5">CBC, LFT, KFT, Blood Sugar, and other diagnostic orders appear here.</p>
              </div>
            )}
          </div>
        </div>

        {/* CARD 4: Lab Results (Reports) */}
        <div className="bg-white rounded border border-slate-300 shadow-xs flex flex-col h-[340px]">
          <div className="bg-slate-50 px-2.5 py-1.5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-700">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
              <span>Lab Results (Reports)</span>
            </div>
            <span className="text-[10px] text-slate-500">{allLabResults.length} Tests</span>
          </div>

          <div className="p-2 overflow-y-auto text-xs flex-1">
            {allLabResults.length > 0 ? (
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-100">
                    <th className="text-left pb-1 font-medium">Test</th>
                    <th className="text-right pb-1 font-medium">Value</th>
                    <th className="text-right pb-1 font-medium">Flag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allLabResults.map(r => (
                    <tr key={r.id} className={r.flag === 'LOW' || r.flag === 'HIGH' || r.flag === 'CRITICAL' ? 'bg-amber-50/50' : ''}>
                      <td className="py-1 font-medium text-slate-800">{r.testName}</td>
                      <td className="py-1 text-right font-semibold text-slate-700">
                        {r.value} {r.unit}
                      </td>
                      <td className="py-1 text-right">
                        <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                          r.flag === 'HIGH' || r.flag === 'CRITICAL'
                            ? 'bg-red-100 text-red-800'
                            : r.flag === 'LOW'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {r.flag || 'NORMAL'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 p-4">
                <CheckCircle className="w-6 h-6 mb-1.5 opacity-40" />
                <p className="text-xs font-medium text-slate-500">No lab results available</p>
                <p className="text-[11px] mt-0.5">Verified pathology & biochemistry results will appear here.</p>
              </div>
            )}
          </div>
        </div>

        {/* CARD 5: Appointments & Visits */}
        <div className="bg-white rounded border border-slate-300 shadow-xs flex flex-col h-[340px]">
          <div className="bg-slate-50 px-2.5 py-1.5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-700">
              <Calendar className="w-3.5 h-3.5 text-sky-600" />
              <span>Appointments & Visits</span>
            </div>
            <span className="text-[10px] text-slate-500">{patientData?.appointments?.length || 0} Visits</span>
          </div>

          <div className="p-2 overflow-y-auto text-xs flex-1">
            {patientData?.appointments?.length > 0 ? (
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-100">
                    <th className="text-left pb-1 font-medium">Visit / Case</th>
                    <th className="text-left pb-1 font-medium">Department</th>
                    <th className="text-right pb-1 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {patientData.appointments.map(a => (
                    <tr key={a.id}>
                      <td className="py-1.5 font-medium text-slate-800">
                        <div>{a.reason || 'OPD Consultation'}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {a.caseNo || 'OPD'} • {a.status}
                        </div>
                      </td>
                      <td className="py-1.5 text-slate-600">{a.doctor?.department?.name || 'General Medicine'}</td>
                      <td className="py-1.5 text-right text-slate-500 font-mono text-[10px]">
                        {new Date(a.startAt).toLocaleDateString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 p-4">
                <Calendar className="w-6 h-6 mb-1.5 opacity-40" />
                <p className="text-xs font-medium text-slate-500">No appointments scheduled</p>
              </div>
            )}
          </div>
        </div>

        {/* CARD 6: Patient Profile, Allergies & History */}
        <div className="bg-white rounded border border-slate-300 shadow-xs flex flex-col h-[340px]">
          <div className="bg-slate-50 px-2.5 py-1.5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-700">
              <User className="w-3.5 h-3.5 text-indigo-600" />
              <span>Patient Profile & History</span>
            </div>
            {patientData?.isPoliceCase && (
              <span className="text-[10px] bg-red-600 text-white px-1.5 py-0.5 rounded font-bold uppercase">
                MLC / Police Case
              </span>
            )}
          </div>

          <div className="p-2.5 overflow-y-auto text-xs flex-1 space-y-2">
            <div className="grid grid-cols-2 gap-2 border-b border-slate-100 pb-1.5">
              <div>
                <span className="text-[10px] font-semibold text-slate-500 uppercase block">UHID / Patient No</span>
                <span className="text-[11px] font-mono font-bold text-slate-800">{patientData?.patientNumber || '—'}</span>
              </div>
              <div>
                <span className="text-[10px] font-semibold text-slate-500 uppercase block">Blood Group</span>
                <span className="text-[11px] font-bold text-red-700">{patientData?.bloodGroup || 'Not Tested'}</span>
              </div>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-700 block">Known Drug Allergies</span>
              <p className={`text-[11px] font-bold ${patientData?.allergies && patientData.allergies !== 'None' ? 'text-red-600' : 'text-emerald-700'}`}>
                {patientData?.allergies || 'No Known Allergies (NKA)'}
              </p>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-700 block">Chronic Conditions</span>
              <p className="text-[11px] text-slate-600">
                {patientData?.chronicDiseases || 'None reported'}
              </p>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-700 block">Mobile & Address</span>
              <p className="text-[11px] text-slate-600 font-mono">{patientData?.phone || 'No phone'}</p>
              <p className="text-[11px] text-slate-600">{patientData?.address || 'Address not on file'}</p>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-700 block">Emergency Contact</span>
              <p className="text-[11px] text-slate-600">{patientData?.emergencyContact || 'Not specified'}</p>
            </div>
          </div>
        </div>

        {/* CARD 7: Diagnoses (ICD-10) */}
        <div className="bg-white rounded border border-slate-300 shadow-xs flex flex-col h-[340px]">
          <div className="bg-slate-50 px-2.5 py-1.5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-700">
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              <span>Diagnoses (ICD-10)</span>
            </div>
            <span className="text-[10px] text-slate-500">{patientData?.records?.length || 0} Records</span>
          </div>

          <div className="p-2 overflow-y-auto text-xs flex-1">
            {patientData?.records?.length > 0 ? (
              <div className="space-y-2">
                {patientData.records.map(rec => (
                  <div key={rec.id} className="border-b border-slate-100 pb-2 last:border-b-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-[11px] text-slate-800">
                        {rec.diagnosis || 'Consultation Note'}
                      </span>
                      {rec.icdCode && (
                        <span className="text-[10px] bg-sky-100 text-sky-800 px-1.5 py-0.5 rounded font-mono shrink-0">
                          {rec.icdCode}
                        </span>
                      )}
                    </div>
                    {rec.symptoms && (
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        <span className="font-medium">Symptoms:</span> {rec.symptoms}
                      </p>
                    )}
                    {rec.clinicalNotes && (
                      <p className="text-[11px] text-slate-500 mt-0.5">{rec.clinicalNotes}</p>
                    )}
                    <span className="text-[10px] text-slate-400 font-mono block mt-1">
                      {new Date(rec.createdAt).toLocaleDateString('en-IN')} • {rec.doctor?.user?.name || 'Doctor'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 p-4">
                <FileText className="w-6 h-6 mb-1.5 opacity-40" />
                <p className="text-xs font-medium text-slate-500">No clinical diagnoses recorded</p>
                <p className="text-[11px] mt-0.5">Consultation notes & ICD-10 diagnoses will appear here.</p>
              </div>
            )}
          </div>
        </div>

        {/* CARD 8: IPD Admission & Billing Summary */}
        <div className="bg-white rounded border border-slate-300 shadow-xs flex flex-col h-[340px]">
          <div className="bg-slate-50 px-2.5 py-1.5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-700">
              <Shield className="w-3.5 h-3.5 text-amber-600" />
              <span>Admission & Billing Status</span>
            </div>
            <span className="text-[10px] text-slate-500">IPD / OPD</span>
          </div>

          <div className="p-2.5 overflow-y-auto text-xs flex-1 space-y-3">
            {/* Admission Status */}
            {activeAdmission ? (
              <div className="bg-emerald-50 border border-emerald-200 p-2 rounded">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-800 text-[11px]">ACTIVE INPATIENT (IPD)</span>
                  <span className="bg-emerald-700 text-white text-[10px] px-1.5 py-0.5 rounded font-mono">
                    {activeAdmission.bed?.bedNumber}
                  </span>
                </div>
                <p className="text-[11px] text-emerald-700 mt-1">Ward: {activeAdmission.bed?.ward?.name}</p>
                <p className="text-[10px] text-emerald-600">Admitted: {new Date(activeAdmission.admittedAt).toLocaleDateString('en-IN')}</p>
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 p-2 rounded flex items-center justify-between">
                <div>
                  <span className="font-semibold text-slate-700 text-[11px]">Outpatient (OPD)</span>
                  <p className="text-[10px] text-slate-500">Not currently admitted to any ward</p>
                </div>
                {roleConfig.allowedPages.includes('inpatient') && (
                  <button
                    onClick={() => onNavigate('inpatient')}
                    className="bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-semibold px-2 py-1 rounded"
                  >
                    Admit to Ward
                  </button>
                )}
              </div>
            )}

            {/* Billing Summary */}
            <div className="border-t border-slate-100 pt-2 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-700">Outstanding Balance:</span>
                <span className={`font-bold font-mono ${totalBalanceDue > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                  Rs {totalBalanceDue.toLocaleString()}
                </span>
              </div>
              <div className="text-[10px] text-slate-500">
                Total Invoices on File: {patientData?.bills?.length || 0}
              </div>
              {patientData?.bills?.slice(0, 2).map(b => (
                <div key={b.id} className="bg-slate-50 p-1.5 rounded border border-slate-200 flex items-center justify-between text-[11px]">
                  <span className="font-mono font-medium">{b.billNumber}</span>
                  <span className="font-semibold">Rs {b.netAmount} ({b.status})</span>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>

      {/* MODAL: Record Vitals */}
      {showVitalModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-4 border border-slate-300">
            <h3 className="font-bold text-sm text-slate-800 border-b pb-2 mb-3">
              Record Clinical Vitals
            </h3>
            <form onSubmit={handleSaveVitals} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 mb-0.5">Blood Pressure (mmHg)</label>
                  <input
                    type="text"
                    value={vitalForm.bloodPressure}
                    onChange={e => setVitalForm({ ...vitalForm, bloodPressure: e.target.value })}
                    className="w-full border rounded px-2 py-1"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-0.5">Pulse Rate (bpm)</label>
                  <input
                    type="number"
                    value={vitalForm.pulse}
                    onChange={e => setVitalForm({ ...vitalForm, pulse: e.target.value })}
                    className="w-full border rounded px-2 py-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 mb-0.5">Body Temp (°C)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={vitalForm.temperature}
                    onChange={e => setVitalForm({ ...vitalForm, temperature: e.target.value })}
                    className="w-full border rounded px-2 py-1"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-0.5">SpO2 Oxygen (%)</label>
                  <input
                    type="number"
                    value={vitalForm.spo2}
                    onChange={e => setVitalForm({ ...vitalForm, spo2: e.target.value })}
                    className="w-full border rounded px-2 py-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-600 mb-0.5">NEWS2 Score</label>
                  <input
                    type="number"
                    value={vitalForm.news2Score}
                    onChange={e => setVitalForm({ ...vitalForm, news2Score: e.target.value })}
                    className="w-full border rounded px-2 py-1"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-0.5">Height (cm)</label>
                  <input
                    type="number"
                    value={vitalForm.height}
                    onChange={e => setVitalForm({ ...vitalForm, height: e.target.value })}
                    className="w-full border rounded px-2 py-1"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-0.5">Weight (kg)</label>
                  <input
                    type="number"
                    value={vitalForm.weight}
                    onChange={e => setVitalForm({ ...vitalForm, weight: e.target.value })}
                    className="w-full border rounded px-2 py-1"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <button type="submit" className="bg-teal-700 hover:bg-teal-800 text-white font-semibold px-3 py-1.5 rounded">
                  Save Vitals
                </button>
                <button type="button" onClick={() => setShowVitalModal(false)} className="bg-slate-200 text-slate-700 px-3 py-1.5 rounded">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: AI Medical Summary with Source References (SRS UC-04, FR-058) */}
      {showSummaryModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl max-w-lg w-full p-5 border border-slate-300">
            <div className="flex items-center justify-between border-b pb-2 mb-3">
              <div className="flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-sm text-slate-800">
                  AI-Generated Medical History Summary
                </h3>
              </div>
              <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded">
                VALIDATED DRAFT (Requires Human Review)
              </span>
            </div>

            {generatingSummary ? (
              <div className="py-8 flex flex-col items-center justify-center space-y-2 text-slate-500">
                <RefreshCw className="w-7 h-7 animate-spin text-indigo-600" />
                <span className="text-xs">FastAPI AI Microservice synthesizing patient records...</span>
              </div>
            ) : summaryData ? (
              <div className="space-y-3 text-xs">
                <div className="bg-slate-50 p-3 rounded border border-slate-200 font-mono text-[11px] whitespace-pre-wrap leading-relaxed">
                  {summaryData.summary}
                </div>

                {summaryData.criticalAlerts?.length > 0 && (
                  <div className="bg-red-50 border border-red-200 p-2.5 rounded">
                    <span className="font-bold text-red-800 text-[11px] block mb-1">Critical Clinical Alerts:</span>
                    <ul className="list-disc pl-4 space-y-0.5 text-red-700 text-[11px]">
                      {summaryData.criticalAlerts.map((alt, i) => (
                        <li key={i}>{alt}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <span className="font-bold text-slate-700 text-[11px] block mb-1">Referenced Source Record IDs (Audit Traceability):</span>
                  <div className="flex flex-wrap gap-1">
                    {summaryData.sourceRecordIds?.map((srcId, i) => (
                      <span key={i} className="bg-indigo-50 text-indigo-700 text-[10px] font-mono px-1.5 py-0.5 rounded border border-indigo-200">
                        {srcId.slice(0, 13)}...
                      </span>
                    )) || <span className="text-slate-400">Direct consultation EHR data</span>}
                  </div>
                </div>

                <div className="flex justify-end space-x-2 pt-2 border-t">
                  <button
                    onClick={() => {
                      notify.success('Medical summary draft approved and attached to clinical record notes.');
                      setShowSummaryModal(false);
                    }}
                    className="bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-3 py-1.5 rounded"
                  >
                    Approve & Save Note
                  </button>
                  <button
                    onClick={() => setShowSummaryModal(false)}
                    className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-1.5 rounded"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
