import React, { useState, useEffect } from 'react';
import {
  Send, Sparkles, BookOpen, BarChart3, FileSearch,
  ExternalLink, CheckCircle, RefreshCw, Upload, AlertTriangle,
  Database, ClipboardList, ShieldCheck
} from 'lucide-react';
import api, { getCachedDashboardSnapshot } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useDataCache } from '../context/DataCacheContext';
import { getRoleConfig } from '../config/roles';
import { useNotification } from '../context/NotificationContext';

const ROLE_PROMPTS = {
  DOCTOR: [
    'Which patients have elevated NEWS2 or abnormal vitals?',
    'List patients with known drug allergies and chronic conditions',
    'What are the latest abnormal lab results?',
    'How many beds are currently available for admission?'
  ],
  NURSE: [
    'Which patients have elevated NEWS2 or high pulse?',
    'Which beds are currently available across wards?',
    'Who is currently waiting or in-room in the OPD queue?'
  ],
  PHARMACIST: [
    'Which medicines are low in stock or expiring soon?',
    'List all medicines and their current stock quantities and prices'
  ],
  ACCOUNTANT: [
    'Which invoices have unpaid or partial balances?',
    'What is the total billed amount, collected revenue, and outstanding due?'
  ],
  LAB_TECHNICIAN: [
    'Which lab test results are flagged HIGH, LOW, or CRITICAL?',
    'Show all lab orders and their current status'
  ],
  RECEPTIONIST: [
    'How many patients are waiting in the OPD queue right now?',
    'Which inpatient beds are currently available?'
  ],
  HOSPITAL_ADMIN: [
    'Give me an overview of revenue, OPD queue, bed occupancy, and low-stock alerts',
    'Which invoices are pending payment?',
    'Which patients have abnormal vitals or lab flags?'
  ]
};

export default function AIAssistant() {
  const { user } = useAuth();
  const { preloadAll } = useDataCache();
  const roleConfig = getRoleConfig(user?.role);
  const { notify } = useNotification();
  const activeRole = user?.role || 'DOCTOR';

  const [activeTab, setActiveTab] = useState('data-qa'); // data-qa, ocr, rag, analytics

  // 1. Role AI Report & Live Data Q&A State
  const [roleReport, setRoleReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [dataQuestion, setDataQuestion] = useState('');
  const [dataMessages, setDataMessages] = useState([]);
  const [dataQaLoading, setDataQaLoading] = useState(false);

  // Reset role-scoped state whenever the active role changes
  useEffect(() => {
    setRoleReport(null);
    setDataMessages([
      {
        role: 'assistant',
        content: `Hello ${user?.name || 'Staff'}! Ask any question about the live ${roleConfig.label} data on your platform, or click "Generate AI Report" above to analyze your current records.`,
        engineUsed: 'Ready'
      }
    ]);
    if (activeTab === 'analytics' && !roleConfig.canUseAnalytics) {
      setActiveTab('data-qa');
    }
  }, [activeRole]);

  const getLiveSnapshot = async () => {
    let snap = getCachedDashboardSnapshot(activeRole);
    if (!snap) {
      await preloadAll(false);
      snap = getCachedDashboardSnapshot(activeRole);
    }
    return snap;
  };

  const handleGenerateRoleReport = async () => {
    setReportLoading(true);
    try {
      const dataSnapshot = await getLiveSnapshot();
      const res = await api.post('/ai/role-report', { dataSnapshot });
      if (res.data?.success) {
        setRoleReport(res.data.data);
        notify.success(`AI Report generated for ${roleConfig.label}.`);
      }
    } catch (err) {
      notify.error(err.response?.data?.error || err.message || 'Failed to generate AI report');
    } finally {
      setReportLoading(false);
    }
  };

  const handleAskData = async (e, presetQuestion = null) => {
    if (e) e.preventDefault();
    const q = (presetQuestion ?? dataQuestion).trim();
    if (!q) return;

    setDataMessages(prev => [...prev, { role: 'user', content: q }]);
    if (!presetQuestion) setDataQuestion('');
    setDataQaLoading(true);

    try {
      const dataSnapshot = await getLiveSnapshot();
      const res = await api.post('/ai/ask-data', { question: q, dataSnapshot });
      if (res.data?.success) {
        setDataMessages(prev => [
          ...prev,
          {
            role: 'assistant',
            content: res.data.data.answer,
            highlights: res.data.data.highlights || [],
            engineUsed: res.data.data.engineUsed
          }
        ]);
      }
    } catch (err) {
      notify.error(err.response?.data?.error || err.message || 'Failed to query platform data');
    } finally {
      setDataQaLoading(false);
    }
  };

  // 2. OCR to Clinical Inference State
  const [ocrFile, setOcrFile] = useState(null);
  const [ocrText, setOcrText] = useState(
    `CLINICAL PATHOLOGY REPORT\nHemoglobin: 11.4 g/dL\nWBC / Leukocytes: 12.8 10^3/uL\nPlatelet Count: 215 10^3/uL\nFasting Blood Glucose: 148 mg/dL\nSerum Creatinine: 1.1 mg/dL\nSerum CRP: 9.2 mg/L`
  );
  const [ocrResult, setOcrResult] = useState(null);
  const [ocrLoading, setOcrLoading] = useState(false);

  const handleRunOcrUpload = async () => {
    if (!ocrFile) {
      notify.warning('Please select a PDF, Image, or TXT report file first.');
      return;
    }
    setOcrLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', ocrFile);
      const res = await api.post('/ai/ocr/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res.data?.success) {
        setOcrResult(res.data.data);
        notify.success(`Extracted ${res.data.data.testsExtracted?.length || 0} fields with AI Clinical Inference.`);
      }
    } catch (err) {
      notify.error(err.response?.data?.error || err.message || 'OCR file upload failed');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleRunOcrText = async () => {
    if (!ocrText.trim()) {
      notify.warning('Please enter or paste report text to analyze.');
      return;
    }
    setOcrLoading(true);
    try {
      const res = await api.post('/ai/ocr/extract', {
        rawText: ocrText,
        fileName: 'Pasted_Clinical_Report.txt'
      });
      if (res.data?.success) {
        setOcrResult(res.data.data);
        notify.success('Report text parsed and clinical inference generated.');
      }
    } catch (err) {
      notify.error(err.response?.data?.error || err.message || 'OCR text extraction failed');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleOcrReview = async (action) => {
    if (!ocrResult?.extractionId) return;
    try {
      const res = await api.post(`/ai/extractions/${ocrResult.extractionId}/review`, {
        action,
        editedTests: ocrResult.testsExtracted
      });
      if (res.data?.success) {
        if (action === 'APPROVE') {
          notify.success('OCR extraction & inference draft approved by clinician.');
        } else {
          notify.warning('OCR extraction draft rejected.');
        }
        setOcrResult(prev => ({ ...prev, status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED' }));
      }
    } catch (err) {
      notify.error(err.response?.data?.error || err.message || 'Review submission failed');
    }
  };

  // 3. RAG Policy Chatbot State
  const [chatMessages, setChatMessages] = useState([
    {
      role: 'assistant',
      content: 'Welcome to MediCore Hospital SOP Assistant. Ask about patient admission policies, emergency triage, discharge checklists, or pharmacy dispensing standards.',
      sources: [
        { documentId: 'hospital_admission_policy', documentName: 'Hospital Admission Policy', page: 1 }
      ]
    }
  ]);
  const [chatInput, setChatInput] = useState('What is the patient admission procedure?');
  const [chatLoading, setChatLoading] = useState(false);

  const handleChatSubmit = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const query = chatInput;
    setChatMessages(prev => [...prev, { role: 'user', content: query }]);
    setChatInput('');
    setChatLoading(true);
    try {
      const res = await api.post('/ai/chat', {
        message: query,
        contextScope: 'HOSPITAL_POLICIES'
      });
      if (res.data?.success) {
        setChatMessages(prev => [
          ...prev,
          { role: 'assistant', content: res.data.data.answer, sources: res.data.data.sources }
        ]);
      }
    } catch (err) {
      notify.error(err.message || 'RAG chat failed');
    } finally {
      setChatLoading(false);
    }
  };

  // 4. NL Analytics State
  const [analyticsQuery, setAnalyticsQuery] = useState('Show monthly revenue for the last six months');
  const [analyticsResult, setAnalyticsResult] = useState({
    summary: 'Revenue increased in the selected period by 28.5%.',
    chartType: 'line',
    labels: ['June', 'July', 'August', 'September', 'October', 'November'],
    values: [120000, 145000, 132000, 178000, 195000, 224000],
    seriesName: 'Revenue (INR)'
  });
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  const handleAnalyticsSubmit = async (e) => {
    e.preventDefault();
    if (!analyticsQuery.trim()) return;
    setAnalyticsLoading(true);
    try {
      const res = await api.post('/ai/analytics/query', { question: analyticsQuery });
      if (res.data?.success) {
        setAnalyticsResult(res.data.data);
      }
    } catch (err) {
      notify.error(err.message || 'Analytics query failed');
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const quickPrompts = ROLE_PROMPTS[activeRole] || ROLE_PROMPTS.DOCTOR;

  return (
    <div className="p-4 bg-slate-100 min-h-screen text-slate-800 space-y-4">
      {/* Top Banner */}
      <div className="bg-white p-3.5 rounded border border-slate-300 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-800">
              MediCore AI Intelligence Suite — {roleConfig.label}
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Role-scoped AI Reports, Live Data Q&A, OCR-to-Inference, and Hospital SOP RAG
          </p>
        </div>

        {/* Suite Tabs */}
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded border border-slate-300 text-xs">
          <button
            onClick={() => setActiveTab('data-qa')}
            className={`px-3 py-1.5 rounded font-semibold flex items-center space-x-1.5 transition ${
              activeTab === 'data-qa' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Role Report & Data Q&A</span>
          </button>

          <button
            onClick={() => setActiveTab('ocr')}
            className={`px-3 py-1.5 rounded font-semibold flex items-center space-x-1.5 transition ${
              activeTab === 'ocr' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSearch className="w-3.5 h-3.5" />
            <span>OCR to Inference</span>
          </button>

          <button
            onClick={() => setActiveTab('rag')}
            className={`px-3 py-1.5 rounded font-semibold flex items-center space-x-1.5 transition ${
              activeTab === 'rag' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>SOP Policy Chat (RAG)</span>
          </button>

          {roleConfig.canUseAnalytics && (
            <button
              onClick={() => setActiveTab('analytics')}
              className={`px-3 py-1.5 rounded font-semibold flex items-center space-x-1.5 transition ${
                activeTab === 'analytics' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>NL Analytics</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: ROLE AI REPORT & LIVE DATA Q&A */}
      {activeTab === 'data-qa' && (
        <div className="space-y-4">
          {/* Role AI Analysis Report Card */}
          <div className="bg-white rounded border border-slate-300 shadow-xs p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 mb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-800 flex items-center space-x-1.5">
                  <ClipboardList className="w-4 h-4 text-indigo-600" />
                  <span>AI Role Analysis Report ({roleConfig.label})</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{roleConfig.description}</p>
              </div>
              <button
                onClick={handleGenerateRoleReport}
                disabled={reportLoading}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3.5 py-2 rounded flex items-center space-x-1.5 shadow-xs transition"
              >
                {reportLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-amber-300" />}
                <span>{roleReport ? 'Regenerate AI Report' : 'Generate AI Report'}</span>
              </button>
            </div>

            {roleReport ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-900 text-sm">{roleReport.title}</h4>
                  <span className="text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded font-mono">
                    Engine: {roleReport.engineUsed}
                  </span>
                </div>

                {/* Key Metrics Grid */}
                {roleReport.keyMetrics?.length > 0 && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                    {roleReport.keyMetrics.map((m, idx) => (
                      <div key={idx} className="p-2.5 rounded border border-slate-200 bg-slate-50">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">{m.label}</span>
                        <span className={`text-base font-extrabold ${
                          m.status === 'warning' ? 'text-amber-700' : m.status === 'critical' ? 'text-red-700' : m.status === 'good' ? 'text-emerald-700' : 'text-slate-800'
                        }`}>
                          {m.value}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Executive Summary */}
                <div className="bg-indigo-50/50 border border-indigo-200 rounded p-3 text-slate-800 leading-relaxed">
                  <span className="font-bold text-indigo-900 block mb-1 text-[11px] uppercase">AI Executive Summary</span>
                  {roleReport.executiveSummary}
                </div>

                {/* Alerts & Recommendations */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="border border-amber-200 bg-amber-50/50 rounded p-3">
                    <span className="font-bold text-amber-900 text-[11px] uppercase flex items-center space-x-1 mb-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                      <span>Key Alerts & Findings</span>
                    </span>
                    <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-700">
                      {roleReport.alerts?.map((a, i) => <li key={i}>{a}</li>)}
                    </ul>
                  </div>

                  <div className="border border-emerald-200 bg-emerald-50/50 rounded p-3">
                    <span className="font-bold text-emerald-900 text-[11px] uppercase flex items-center space-x-1 mb-1.5">
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Recommended Actions</span>
                    </span>
                    <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-700">
                      {roleReport.recommendations?.map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-4 text-center text-xs text-slate-500">
                Click <strong>Generate AI Report</strong> to analyze live Supabase records scoped to your <strong>{roleConfig.label}</strong> permissions.
              </div>
            )}
          </div>

          {/* Direct Platform Data Q&A Text Box */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 bg-white rounded border border-slate-300 shadow-xs flex flex-col h-[400px]">
              <div className="px-3.5 py-2 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <span className="font-bold text-xs text-slate-700 flex items-center space-x-1.5">
                  <Database className="w-3.5 h-3.5 text-teal-600" />
                  <span>Ask Questions Directly About Your Platform Data</span>
                </span>
                <span className="text-[10px] text-slate-500">Scoped to {roleConfig.label}</span>
              </div>

              <div className="flex-1 p-3.5 overflow-y-auto space-y-3 text-xs">
                {dataMessages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] rounded-lg p-3 ${
                      msg.role === 'user'
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-800'
                    }`}>
                      <div className="font-semibold text-[10px] uppercase mb-1 opacity-75 flex items-center justify-between gap-3">
                        <span>{msg.role === 'user' ? 'You' : 'MediCore Data AI'}</span>
                        {msg.engineUsed && <span className="font-mono">{msg.engineUsed}</span>}
                      </div>
                      <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                    </div>
                  </div>
                ))}
                {dataQaLoading && (
                  <div className="flex justify-start">
                    <div className="bg-slate-50 border border-slate-200 rounded p-2.5 text-xs text-slate-500 flex items-center space-x-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                      <span>Querying authorized live database records...</span>
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={(e) => handleAskData(e)} className="p-3 border-t border-slate-200 bg-slate-50 flex space-x-2">
                <input
                  type="text"
                  placeholder={`Ask a question about your ${roleConfig.label} data...`}
                  value={dataQuestion}
                  onChange={e => setDataQuestion(e.target.value)}
                  className="flex-1 border border-slate-300 rounded px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={dataQaLoading}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-4 py-2 rounded text-xs flex items-center space-x-1 shadow transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Ask</span>
                </button>
              </form>
            </div>

            {/* Suggested Role Questions */}
            <div className="lg:col-span-4 bg-white p-4 rounded border border-slate-300 shadow-xs space-y-2.5 text-xs">
              <h3 className="font-bold text-sm text-slate-800 border-b pb-2">
                Suggested Questions ({roleConfig.label})
              </h3>
              <p className="text-[11px] text-slate-500">
                Click any question below to query live data in your role scope:
              </p>
              <div className="space-y-2">
                {quickPrompts.map((pq, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleAskData(null, pq)}
                    className="w-full text-left p-2.5 rounded border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/50 transition text-[11px] font-medium text-slate-700"
                  >
                    {pq}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: OCR TO CLINICAL INFERENCE */}
      {activeTab === 'ocr' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-white p-4 rounded border border-slate-300 shadow-xs space-y-3 text-xs">
            <h3 className="font-bold text-sm text-slate-800 border-b pb-2 flex items-center space-x-1.5">
              <Upload className="w-4 h-4 text-indigo-600" />
              <span>Upload Report or Paste Text (OCR → Inference)</span>
            </h3>

            {/* File Upload Box */}
            <div className="border-2 border-dashed border-slate-300 rounded-lg p-3 bg-slate-50 space-y-2">
              <label className="block font-semibold text-slate-700">
                1. Upload Lab / Diagnostic Report (PDF, PNG, JPG, TXT)
              </label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.txt"
                onChange={(e) => setOcrFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600"
              />
              <button
                type="button"
                onClick={handleRunOcrUpload}
                disabled={ocrLoading}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 rounded flex items-center justify-center space-x-1.5 transition"
              >
                {ocrLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-amber-300" />}
                <span>Upload & Run OCR to Inference</span>
              </button>
            </div>

            <div className="text-center text-[11px] text-slate-400 font-semibold">— OR PASTE REPORT TEXT —</div>

            <div>
              <textarea
                rows={6}
                value={ocrText}
                onChange={e => setOcrText(e.target.value)}
                className="w-full border border-slate-300 rounded p-2 font-mono text-[11px] bg-slate-50 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleRunOcrText}
                disabled={ocrLoading}
                className="mt-2 w-full bg-teal-700 hover:bg-teal-800 text-white font-semibold py-2 rounded flex items-center justify-center space-x-1.5 transition"
              >
                <FileSearch className="w-3.5 h-3.5" />
                <span>Analyze Pasted Text</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white p-4 rounded border border-slate-300 shadow-xs space-y-3 text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-bold text-sm text-slate-800">
                Extracted Fields & AI Clinical Inference
              </h3>
              {ocrResult && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                  ocrResult.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800'
                    : ocrResult.status === 'REJECTED' ? 'bg-red-100 text-red-800'
                    : 'bg-amber-100 text-amber-800'
                }`}>
                  STATUS: {ocrResult.status}
                </span>
              )}
            </div>

            {ocrResult ? (
              <div className="space-y-3">
                {/* Clinical Inference Card */}
                {ocrResult.clinicalInference && (
                  <div className="p-3 rounded border border-indigo-200 bg-indigo-50/50 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-indigo-900 flex items-center space-x-1.5">
                        <ShieldCheck className="w-4 h-4 text-indigo-600" />
                        <span>AI Clinical Inference</span>
                      </span>
                      <div className="flex items-center space-x-2">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          ocrResult.clinicalInference.riskLevel === 'HIGH' ? 'bg-red-100 text-red-800'
                            : ocrResult.clinicalInference.riskLevel === 'MODERATE' ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          RISK: {ocrResult.clinicalInference.riskLevel}
                        </span>
                        <span className="text-[10px] font-mono text-indigo-700">
                          {ocrResult.clinicalInference.engineUsed}
                        </span>
                      </div>
                    </div>
                    <p className="text-slate-800 leading-relaxed">{ocrResult.clinicalInference.summary}</p>
                    {ocrResult.clinicalInference.recommendedActions?.length > 0 && (
                      <ul className="list-disc pl-4 text-[11px] text-slate-700 space-y-0.5">
                        {ocrResult.clinicalInference.recommendedActions.map((act, i) => <li key={i}>{act}</li>)}
                      </ul>
                    )}
                    <div className="text-[10px] text-amber-800 font-medium pt-1 border-t border-indigo-200/70">
                      {ocrResult.clinicalInference.disclaimer}
                    </div>
                  </div>
                )}

                {/* Extracted Fields Table */}
                <div className="border border-slate-200 rounded overflow-hidden">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-100 text-slate-700 font-semibold">
                      <tr>
                        <th className="p-2">Test Parameter</th>
                        <th className="p-2">Value</th>
                        <th className="p-2">Unit</th>
                        <th className="p-2">Ref. Range</th>
                        <th className="p-2 text-center">Flag</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {ocrResult.testsExtracted?.map((t, idx) => (
                        <tr key={idx} className={t.flag !== 'NORMAL' ? 'bg-amber-50/50' : ''}>
                          <td className="p-2 font-medium">{t.testName}</td>
                          <td className="p-2 font-bold text-slate-900">{t.value}</td>
                          <td className="p-2 text-slate-600">{t.unit}</td>
                          <td className="p-2 text-slate-600 font-mono text-[10px]">{t.referenceRange}</td>
                          <td className="p-2 text-center">
                            <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                              t.flag === 'HIGH' ? 'bg-red-100 text-red-800'
                                : t.flag === 'LOW' ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}>
                              {t.flag}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Human Review Gate */}
                {ocrResult.status === 'DRAFT' && (roleConfig.canReviewOCR || roleConfig.canGenerateAISummary) && (
                  <div className="flex justify-end space-x-2 pt-2 border-t">
                    <button
                      onClick={() => handleOcrReview('APPROVE')}
                      className="bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-3 py-1.5 rounded flex items-center space-x-1"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Approve Extraction & Inference</span>
                    </button>
                    <button
                      onClick={() => handleOcrReview('REJECT')}
                      className="bg-red-600 hover:bg-red-700 text-white font-semibold px-3 py-1.5 rounded"
                    >
                      Reject Draft
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-16 text-center text-slate-400">
                Upload a PDF/Image report or analyze pasted text to view structured extraction and AI clinical inference.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: RAG POLICY CHATBOT */}
      {activeTab === 'rag' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 bg-white rounded border border-slate-300 shadow-xs flex flex-col h-[520px]">
            <div className="flex-1 p-4 overflow-y-auto space-y-3.5 text-xs">
              {chatMessages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] rounded-lg p-3 ${
                    msg.role === 'user'
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-50 border border-slate-200 text-slate-800 shadow-2xs'
                  }`}>
                    <div className="font-semibold text-[10px] uppercase mb-1 opacity-80">
                      {msg.role === 'user' ? 'You' : 'MediCore Knowledge AI (RAG)'}
                    </div>
                    <div className="whitespace-pre-wrap leading-relaxed text-xs">{msg.content}</div>
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200/70">
                        <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                          Verified Policy Citations:
                        </span>
                        <div className="space-y-1">
                          {msg.sources.map((s, idx) => (
                            <div key={idx} className="flex items-center space-x-1.5 text-[11px] text-indigo-700 font-medium">
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span>{s.documentName} (Page {s.page})</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {chatLoading && (
                <div className="flex justify-start">
                  <div className="bg-slate-50 border border-slate-200 rounded p-2.5 text-xs text-slate-500 flex items-center space-x-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                    <span>Retrieving policy chunks & synthesizing grounded response...</span>
                  </div>
                </div>
              )}
            </div>

            <form onSubmit={handleChatSubmit} className="p-3 border-t border-slate-200 bg-slate-50 flex space-x-2">
              <input
                type="text"
                placeholder="Ask about hospital policies, SOPs, triage scale, or discharge rules..."
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                className="flex-1 border border-slate-300 rounded px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={chatLoading}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-4 py-2 rounded text-xs flex items-center space-x-1 shadow transition"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Ask AI</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-4 bg-white p-4 rounded border border-slate-300 shadow-xs space-y-3 text-xs">
            <h3 className="font-bold text-sm text-slate-800 border-b pb-2 flex items-center space-x-1.5">
              <BookOpen className="w-4 h-4 text-indigo-600" />
              <span>Approved Indexed SOPs (RAG)</span>
            </h3>
            <div className="space-y-2">
              {[
                { title: 'Hospital Admission SOP', q: 'What is the patient admission procedure?', desc: 'Emergency vs Elective criteria, bed allocation and deposit.' },
                { title: 'Emergency Triage Guidelines', q: 'What are the Emergency Triage levels?', desc: 'Level 1 (Red), Level 2 (Yellow), Level 3 (Green) & NEWS2.' },
                { title: 'Discharge & Transfer SOP', q: 'What are the discharge summary requirements?', desc: 'Clinical sign-off, medicine reconciliation, and clearance.' },
                { title: 'Pharmacy Dispensing Standard', q: 'What are the pharmacy dispensing verification rules?', desc: 'FEFO batch policy and atomic inventory decrement.' }
              ].map((doc, idx) => (
                <div
                  key={idx}
                  onClick={() => setChatInput(doc.q)}
                  className="p-2.5 rounded border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/50 cursor-pointer transition"
                >
                  <span className="font-bold text-slate-800 block text-xs">{doc.title}</span>
                  <p className="text-[11px] text-slate-500 mt-0.5">{doc.desc}</p>
                  <span className="text-[10px] text-indigo-600 font-semibold mt-1 inline-block">Ask this →</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: NATURAL LANGUAGE ANALYTICS */}
      {activeTab === 'analytics' && roleConfig.canUseAnalytics && (
        <div className="bg-white p-5 rounded border border-slate-300 shadow-xs space-y-4">
          <div>
            <h3 className="font-bold text-sm text-slate-800">
              Approved Natural-Language Analytics (SRS Section 6.4 & 8.3)
            </h3>
            <p className="text-xs text-slate-500">
              Parameterized read-only reporting queries without arbitrary SQL execution.
            </p>
          </div>

          <form onSubmit={handleAnalyticsSubmit} className="flex space-x-2">
            <input
              type="text"
              value={analyticsQuery}
              onChange={e => setAnalyticsQuery(e.target.value)}
              placeholder="e.g. Show monthly revenue, Department appointments, Low stock medicines..."
              className="flex-1 border border-slate-300 rounded px-3 py-2 text-xs focus:outline-none focus:border-indigo-500 font-medium"
            />
            <button
              type="submit"
              disabled={analyticsLoading}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-4 py-2 rounded text-xs flex items-center space-x-1.5 shadow"
            >
              {analyticsLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>Run Analytics</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="text-slate-500 py-0.5">Sample Queries:</span>
            {[
              'Show monthly revenue for the last six months',
              'Show consultations by department',
              'Show low stock medicines',
              'Show weekly patient visit count',
              'Show bed occupancy distribution'
            ].map(q => (
              <button
                key={q}
                type="button"
                onClick={() => setAnalyticsQuery(q)}
                className="bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 px-2.5 py-1 rounded border border-slate-300 transition"
              >
                {q}
              </button>
            ))}
          </div>

          {analyticsResult && (
            <div className="mt-4 pt-4 border-t border-slate-200">
              <div className="bg-slate-50 p-4 rounded border border-slate-200">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-bold text-xs text-slate-800">{analyticsResult.summary}</h4>
                  <span className="text-[10px] bg-indigo-100 text-indigo-800 font-bold px-2 py-0.5 rounded font-mono uppercase">
                    Chart Type: {analyticsResult.chartType}
                  </span>
                </div>
                <div className="space-y-2 mt-4">
                  {analyticsResult.labels.map((lbl, idx) => {
                    const val = analyticsResult.values[idx];
                    const maxVal = Math.max(...analyticsResult.values) || 1;
                    const pct = Math.round((val / maxVal) * 100);
                    return (
                      <div key={lbl} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-slate-700">{lbl}</span>
                          <span className="font-bold text-slate-900 font-mono">
                            {typeof val === 'number' ? val.toLocaleString() : val}
                          </span>
                        </div>
                        <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
                          <div className="bg-indigo-600 h-3 rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
