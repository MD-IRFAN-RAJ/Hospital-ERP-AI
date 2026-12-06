# MediCore - AI-Powered Hospital ERP System
**Software Requirements Specification & Technical Implementation**
*College Minor Project - Version 1.1*

MediCore is a web-based Hospital ERP system designed to centralize hospital operations connecting patient care, appointments, electronic medical records (EMR), pharmacy, laboratory, billing, and inpatient ward administration—augmented with **Gemini-powered Assistive AI** for role-specific operational/clinical reports, direct natural-language data Q&A, OCR-to-Clinical Inference, RAG over hospital SOPs, and analytics.

---

## Architecture Overview
Per SRS Section 4, MediCore utilizes a **Modular Monolith + Python AI Microservice** architecture connected to **Supabase PostgreSQL**:

```
Hospital Users (Web Browser)
        │
        ▼
React Frontend (Vite + Tailwind CSS) [Port 5173]
  ├── Role-Based Sidebar & Action Controls (7 Hospital Roles)
  ├── Global Search (Patient No, Patient Name, Mobile No)
  ├── Two-Layer Client Cache & Background Preloader (/bootstrap)
  ├── In-App Toast Notifications & Confirmation Modals
  ├── OPD Registration, OPD Queue Table & Indian Medical ERP EMR
  └── AI Intelligence Suite (Role Reports, Data Q&A, OCR-to-Inference, RAG)
        │
        ▼ REST API (JWT + RBAC + In-Memory Response Cache)
Node.js Express ERP Backend [Port 5000]
  ├── Modules: Auth, Patients, Doctors, Appointments, Medical Records,
  │            Pharmacy, Lab, Billing, Wards/Beds, AI Proxy, Audit, Bootstrap
  └── Prisma ORM + Supabase PostgreSQL (Transaction + Session Pooler)
        │
        ▼ Protected Service-to-Service Call (+ Direct Gemini Fail-Safe)
Python FastAPI AI Service [Port 8000]
  ├── Gemini (gemini-3.5-flash-lite / gemini-3-flash-preview) & OpenAI Integration
  ├── Role-Scoped AI Analysis Reports & Live Data Q&A
  ├── OCR-to-Clinical Inference (PDF, Image Vision, & Text + Human Review Gate)
  ├── Clinical History Summarizer (Source-linked record IDs)
  ├── RAG Assistant (Vector retrieval over Hospital SOPs with Citations)
  └── Natural-Language Analytics (Approved read-only metrics)
```

---

## Key Implemented Features

### 1. Role-Based Access & Dynamic UI (`frontend/src/config/roles.js`)
Switching the **Active Role** in the top-right header dynamically adapts permitted sidebar modules, default landing workspace, and page-level action buttons:
- **Hospital Admin**: Full access to Dashboard, all clinical & operational modules, NL Analytics, AI Reports, and System Audit Logs.
- **Doctor (OPD)**: OPD Queue (`View` EMR, consultation status), Patient Overview (`AI Clinical Summary`, `Record Vitals`), Lab & Diagnostics, IPD & Bed Allocation, and AI Intelligence Suite.
- **Receptionist**: OPD Registration (default), OPD Queue (`New Registration`, `Edit`, `Payment`, check-in status), Billing & Cashier, IPD & Bed Allocation, and AI Assistant.
- **Nurse**: Patient Overview (`Record Vitals`, NEWS2), OPD Queue, IPD & Bed Allocation, and AI Assistant.
- **Pharmacist**: Pharmacy & Stock (FEFO batches, low-stock alerts, atomic dispensing) and AI Assistant.
- **Lab Technician**: Lab & Diagnostics (sample tracking, result entry, OCR extraction & review) and AI Assistant.
- **Accountant**: Billing & Cashier (invoices, partial/full payments, receipts), OPD Payment settlement, and AI Financial Analytics/Reports.

### 2. AI Intelligence Suite (`AIAssistant.jsx` + `ai-service/`)
- **Role-Specific AI Analysis Reports (`/api/v1/ai/role-report`)**:
  - Generates tailored executive summaries, KPI cards, risk alerts, and actionable recommendations using **Gemini (`gemini-3.5-flash-lite`)** over live role-scoped dashboard data (with zero redundant DB round-trips).
- **Direct Platform Data Q&A (`/api/v1/ai/ask-data`)**:
  - Interactive prompt box where any role can ask natural-language questions directly against their authorized live hospital data (e.g., unpaid invoices for Accountant, low-stock/near-expiry medicines for Pharmacist, NEWS2/lab alerts for Doctor/Nurse, OPD waiting counts for Receptionist).
- **OCR to Clinical Inference (`/api/v1/ai/ocr/upload` & `/api/v1/ai/ocr/extract`)**:
  - Upload **PDF** (`pypdf`), **Images (`.png`, `.jpg`, `.jpeg`)** (Multimodal Vision), or **TXT** reports, or paste raw report text.
  - Extracts structured test parameters, validates reference ranges (`NORMAL` / `HIGH` / `LOW` / `CRITICAL`), and generates an **AI Clinical Inference** (`Risk Level`, summary, abnormal findings, recommended actions) behind a **Human Clinical Review Gate** (`Approve` / `Reject`).
- **Clinical History Summarizer (`/api/v1/ai/summarize/:patientId`)**:
  - Generates source-linked patient medical history drafts citing exact record IDs.
- **Hospital SOP RAG Chatbot (`/api/v1/ai/chat`)**:
  - Answers policy, admission, triage, discharge, and pharmacy SOP questions with verified document and page citations.
- **Natural-Language Analytics (`/api/v1/ai/analytics/query`)**:
  - Parameterized read-only reporting for revenue, department consultations, low stock, visits, and bed occupancy.

### 3. Core Hospital ERP & Indian Medical EMR Modules
- **OPD Patient Registration (`PatientRegistration.jsx`)**: Demographics, duplicate phone detection, doctor & department assignment, consultation fee calculation, printable **OPD Sticker** and **Invoice/Money Receipt**.
- **OPD Queue Management (`OPDManagement.jsx`)**: Live queue table with `WAITING` / `IN ROOM` / `COMPLETED` status updates, department & date filters, and global search by **Pat No**, **Pat Name**, or **Mobile**.
- **Patient Overview EMR (`PatientOverview.jsx`)**: 8-card English Indian Medical ERP clinical dashboard (*Prescriptions (Rx)*, *Vitals & Clinical Parameters (NEWS2, BP, SpO2, BMI)*, *Lab Orders*, *Lab Results*, *Appointments & Visits*, *Patient Profile, Allergies & MLC Status*, *Diagnoses (ICD-10)*, and *Admission & Billing Summary*).
- **Pharmacy & Stock (`Pharmacy.jsx`)**: FEFO batch tracking, low-stock & near-expiry alerts, and atomic transactional dispensing.
- **Laboratory & Diagnostics (`Laboratory.jsx`)**: Test order lifecycle and AI OCR report extraction review.
- **Billing & Cashier (`Billing.jsx`)**: Server-side invoice calculation, partial/full payment ledger, and printable receipts.
- **IPD & Bed Allocation (`InpatientAdmissions.jsx`)**: Visual ward/bed occupancy map (`AVAILABLE`, `OCCUPIED`, `MAINTENANCE`) with transactional admit and discharge.
- **System Audit Logs (`AuditLogs.jsx`)**: Immutable traceability log for logins, registrations, dispensing, payments, admissions, and AI queries.

### 4. Performance, Caching & UX
- **Two-Layer Caching & Preloading**:
  - Backend in-memory TTL cache (`backend/src/middleware/cache.js`) with automatic invalidation on write mutations, plus `GET /api/v1/bootstrap`.
  - Frontend `clientCache`, request deduplication, and background preloading (`DataCacheContext.jsx`) for instant tab switching.
- **In-App Notifications**: Custom toast stack and confirmation modals (`NotificationContext.jsx`) with zero native browser `alert()`/`confirm()` popups.

---

## Tech Stack
- **Frontend**: React 18, Vite, Tailwind CSS, Lucide React, Axios
- **Core ERP API**: Node.js, Express.js, Prisma ORM, JWT, Bcrypt, Multer
- **Database**: Supabase PostgreSQL (`DATABASE_URL` transaction pooler + `DIRECT_URL` session pooler)
- **AI Microservice**: Python 3, FastAPI, Pydantic, `google-genai` (Gemini), `openai`, `pypdf`, `scikit-learn`

---

## Quick Setup & Run Instructions

### 1. Requirements
- Node.js >= 18
- Python >= 3.10
- Configured `.env` files in `backend/.env` (Supabase `DATABASE_URL` & `DIRECT_URL`) and `ai-service/.env` (`GEMINI_API_KEY`).

### 2. Start Python AI Service (Port 8000)
```powershell
cd ai-service
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 3. Start Backend ERP (Port 5000)
```powershell
cd backend
npm run dev
```

### 4. Start Frontend (Port 5173)
```powershell
cd frontend
npm run dev
```
Open your browser at `http://localhost:5173` (or launch all three together with `start_medicore.bat`).

---

## Test Accounts & Roles
| Role | Email | Password | Name |
|---|---|---|---|
| Hospital Admin | admin@medicore.com | password123 | System Administrator |
| Doctor | doctor@medicore.com | password123 | Dr. Sagun Adhikari |
| Receptionist | receptionist@medicore.com | password123 | Suman Sunuwar |
| Nurse | nurse@medicore.com | password123 | Sarah Jenkins |
| Pharmacist | pharmacist@medicore.com | password123 | David Vance |
| Lab Tech | labtech@medicore.com | password123 | Maya Sharma |
| Accountant | accountant@medicore.com | password123 | James Wilson |

*Use the 1-click **Active Role** dropdown on the top-right navigation bar to switch roles and test permissions instantly.*
