import json
from typing import Dict, Any, List
from app.schemas.role_analysis import (
    RoleReportRequest,
    RoleReportData,
    RoleMetric,
    AskDataRequest,
    AskDataResponseData,
)
from app.services.llm_client import generate_text


class RoleAnalysisService:
    def generate_role_report(self, req: RoleReportRequest) -> RoleReportData:
        role = (req.role or "DOCTOR").upper()
        snap = req.dataSnapshot or {}

        metrics, alerts, recs, fallback_summary, title = self._build_deterministic_report(role, snap)

        # Try enriching executive summary & recommendations with Gemini / OpenAI
        prompt = (
            f"You are generating an official AI Operational & Clinical Report for a {role} ({req.userName}) in MediCore Hospital ERP (India).\n"
            f"LIVE DATABASE SNAPSHOT (JSON):\n{json.dumps(snap, default=str)[:4500]}\n\n"
            "Write a concise, factual 3-4 sentence Executive Summary based ONLY on the numbers and records in the JSON above. "
            "Do not invent any patient names, amounts, or numbers not present in the snapshot."
        )
        llm_text, engine = generate_text(
            prompt,
            system_prompt="You are MediCore AI Hospital Analyst. Be concise, accurate, and strictly grounded in the provided JSON data.",
            max_tokens=300,
        )

        return RoleReportData(
            title=title,
            role=role,
            executiveSummary=llm_text if llm_text else fallback_summary,
            keyMetrics=metrics,
            alerts=alerts,
            recommendations=recs,
            engineUsed=engine,
        )

    def answer_data_question(self, req: AskDataRequest) -> AskDataResponseData:
        role = (req.role or "DOCTOR").upper()
        question = req.question.strip()
        snap = req.dataSnapshot or {}

        prompt = (
            f"User Role: {role}\n"
            f"User Question: {question}\n\n"
            f"AUTHORIZED LIVE HOSPITAL DATA (JSON):\n{json.dumps(snap, default=str)[:5500]}\n\n"
            "Answer the user's question directly and accurately using ONLY the authorized live hospital data above. "
            "Include exact names, counts, patient numbers, medicine names, or amounts in Rs where applicable. "
            "If the requested data is not in the snapshot, clearly state that."
        )

        llm_text, engine = generate_text(
            prompt,
            system_prompt="You are MediCore AI Data Assistant. Answer strictly from the provided JSON data without fabricating facts.",
            max_tokens=450,
        )

        if llm_text:
            return AskDataResponseData(answer=llm_text, highlights=[], engineUsed=engine)

        # Deterministic grounded Q&A fallback over live snapshot
        answer, highlights = self._deterministic_qa(role, question, snap)
        return AskDataResponseData(
            answer=answer,
            highlights=highlights,
            engineUsed="MediCore Structured Engine (Local Grounded Fallback)",
        )

    def _build_deterministic_report(self, role: str, snap: Dict[str, Any]):
        metrics: List[RoleMetric] = []
        alerts: List[str] = []
        recs: List[str] = []

        if role == "PHARMACIST":
            title = "Pharmacy Inventory, Stock & Expiry AI Report"
            meds = snap.get("medicines", [])
            low_stock = [m for m in meds if m.get("isLowStock")]
            near_exp = [m for m in meds if m.get("hasNearExpiry")]
            total_units = sum(m.get("totalStock", 0) for m in meds)

            metrics = [
                RoleMetric(label="Active Medicines", value=str(len(meds)), status="normal"),
                RoleMetric(label="Total Units in Stock", value=str(total_units), status="good"),
                RoleMetric(label="Low Stock Alerts", value=str(len(low_stock)), status="warning" if low_stock else "good"),
                RoleMetric(label="Near Expiry (<90d)", value=str(len(near_exp)), status="warning" if near_exp else "good"),
            ]
            for m in low_stock:
                alerts.append(f"Low stock: {m.get('name')} ({m.get('totalStock')} units left; reorder level {m.get('reorderLevel')}).")
            for m in near_exp:
                alerts.append(f"Near expiry batch detected for {m.get('name')}. Follow FEFO dispensing.")
            if not alerts:
                alerts.append("All medicine stock levels and batch expiries are currently within safe thresholds.")
            recs = [
                "Prioritize First-Expiry-First-Out (FEFO) batch selection during dispensing.",
                "Raise purchase requisitions for any items at or below reorder threshold.",
            ]
            summary = f"Pharmacy currently tracks {len(meds)} medicines with {total_units} total units across active batches. {len(low_stock)} item(s) are at or below reorder threshold and {len(near_exp)} item(s) have batches expiring within 90 days."

        elif role == "ACCOUNTANT":
            title = "Hospital Billing, Collections & Revenue AI Report"
            bills = snap.get("bills", [])
            total_billed = sum(b.get("netAmount", 0) for b in bills)
            total_paid = sum(b.get("paidAmount", 0) for b in bills)
            total_due = sum(b.get("balanceAmount", 0) for b in bills)
            unpaid = [b for b in bills if b.get("status") in ("UNPAID", "PARTIAL")]

            metrics = [
                RoleMetric(label="Total Invoices", value=str(len(bills)), status="normal"),
                RoleMetric(label="Total Billed", value=f"Rs {total_billed:,.0f}", status="normal"),
                RoleMetric(label="Collected Amount", value=f"Rs {total_paid:,.0f}", status="good"),
                RoleMetric(label="Outstanding Due", value=f"Rs {total_due:,.0f}", status="warning" if total_due > 0 else "good"),
            ]
            for b in unpaid[:5]:
                alerts.append(f"Pending settlement: {b.get('billNumber')} ({b.get('patientName')}) - Balance Rs {b.get('balanceAmount', 0):,.0f} [{b.get('status')}].")
            if not alerts:
                alerts.append("All recorded invoices are 100% settled.")
            recs = [
                "Follow up on PARTIAL and UNPAID invoices prior to inpatient discharge.",
                "Reconcile daily cash, card, and UPI receipts at shift close.",
            ]
            summary = f"Across {len(bills)} invoices, total billed revenue is Rs {total_billed:,.0f}, with Rs {total_paid:,.0f} collected and Rs {total_due:,.0f} outstanding across {len(unpaid)} pending invoice(s)."

        elif role == "LAB_TECHNICIAN":
            title = "Laboratory Diagnostics & Quality Control AI Report"
            orders = snap.get("labOrders", [])
            pending = [o for o in orders if o.get("status") != "COMPLETED"]
            abnormal = []
            for o in orders:
                for r in o.get("results", []):
                    if r.get("flag") in ("HIGH", "LOW", "CRITICAL"):
                        abnormal.append(f"{o.get('patientName')}: {r.get('testName')} = {r.get('value')} {r.get('unit')} [{r.get('flag')}]")

            metrics = [
                RoleMetric(label="Total Lab Orders", value=str(len(orders)), status="normal"),
                RoleMetric(label="Pending / Processing", value=str(len(pending)), status="warning" if pending else "good"),
                RoleMetric(label="Completed Orders", value=str(len(orders) - len(pending)), status="good"),
                RoleMetric(label="Abnormal Findings", value=str(len(abnormal)), status="warning" if abnormal else "good"),
            ]
            alerts = abnormal[:6] or ["No critical or out-of-range lab values flagged."]
            recs = [
                "Use OCR to Inference on uploaded pathology PDFs/images and verify reference ranges before clinician release.",
                "Prioritize STAT and URGENT sample orders.",
            ]
            summary = f"Laboratory currently has {len(orders)} order(s), with {len(pending)} pending processing and {len(abnormal)} abnormal test parameter(s) flagged for clinician review."

        elif role in ("DOCTOR", "NURSE"):
            title = "Clinical Care, Vitals & Patient Risk AI Report" if role == "DOCTOR" else "Nursing Triage, Vitals & Ward AI Report"
            patients = snap.get("patients", [])
            appts = snap.get("appointments", [])
            wards = snap.get("wards", [])
            high_risk = []
            for p in patients:
                for v in p.get("vitals", [])[:1]:
                    if (v.get("news2Score") or 0) >= 2 or (v.get("pulse") or 0) > 100 or (v.get("spo2") or 100) < 94:
                        high_risk.append(f"{p.get('name')} ({p.get('patientNumber')}): NEWS2={v.get('news2Score')}, BP={v.get('bloodPressure')}, Pulse={v.get('pulse')} bpm")
            total_beds = sum(len(w.get("beds", [])) for w in wards)
            avail_beds = sum(len([b for b in w.get("beds", []) if b.get("status") == "AVAILABLE"]) for w in wards)

            metrics = [
                RoleMetric(label="Patients on Record", value=str(len(patients)), status="normal"),
                RoleMetric(label="OPD Queue", value=str(len(appts)), status="normal"),
                RoleMetric(label="Vitals Alerts", value=str(len(high_risk)), status="warning" if high_risk else "good"),
                RoleMetric(label="Available Beds", value=f"{avail_beds} / {total_beds}", status="good" if avail_beds > 0 else "critical"),
            ]
            alerts = high_risk[:6] or ["No acute NEWS2 or vital-sign alerts detected."]
            recs = [
                "Review patients with elevated NEWS2 scores or abnormal lab flags prior to consultation.",
                "All AI-generated clinical inferences require attending physician verification.",
            ]
            summary = f"Monitoring {len(patients)} patient(s) and {len(appts)} OPD consultation(s). {len(high_risk)} patient(s) show elevated vital/NEWS2 parameters requiring attention, with {avail_beds} of {total_beds} inpatient beds currently available."

        elif role == "RECEPTIONIST":
            title = "OPD Queue, Registration & Bed Availability AI Report"
            appts = snap.get("appointments", [])
            waiting = [a for a in appts if a.get("status") == "WAITING"]
            in_room = [a for a in appts if a.get("status") == "IN_ROOM"]
            wards = snap.get("wards", [])
            avail_beds = sum(len([b for b in w.get("beds", []) if b.get("status") == "AVAILABLE"]) for w in wards)

            metrics = [
                RoleMetric(label="Total OPD Queue", value=str(len(appts)), status="normal"),
                RoleMetric(label="Waiting Patients", value=str(len(waiting)), status="warning" if len(waiting) > 3 else "normal"),
                RoleMetric(label="In Consultation Room", value=str(len(in_room)), status="good"),
                RoleMetric(label="Available IPD Beds", value=str(avail_beds), status="good"),
            ]
            if waiting:
                alerts.append(f"{len(waiting)} patient(s) currently waiting in OPD queue: {', '.join(w.get('patientName', '') for w in waiting[:4])}.")
            recs = [
                "Verify mobile numbers during registration to avoid duplicate UHID records.",
                "Coordinate with Nursing Station for patients requiring IPD bed allocation.",
            ]
            summary = f"OPD desk has {len(appts)} scheduled/active visit(s): {len(waiting)} waiting, {len(in_room)} currently in consultation rooms, and {avail_beds} inpatient bed(s) available."

        else:
            # HOSPITAL_ADMIN / SUPER_ADMIN
            title = "Executive Hospital Operations & Performance AI Report"
            patients = snap.get("patients", [])
            appts = snap.get("appointments", [])
            bills = snap.get("bills", [])
            meds = snap.get("medicines", [])
            wards = snap.get("wards", [])
            revenue = sum(b.get("paidAmount", 0) for b in bills)
            low_stock = [m for m in meds if m.get("isLowStock")]
            total_beds = sum(len(w.get("beds", [])) for w in wards)
            occ_beds = sum(len([b for b in w.get("beds", []) if b.get("status") == "OCCUPIED"]) for w in wards)

            metrics = [
                RoleMetric(label="Registered Patients", value=str(len(patients)), status="normal"),
                RoleMetric(label="OPD Visits", value=str(len(appts)), status="normal"),
                RoleMetric(label="Collected Revenue", value=f"Rs {revenue:,.0f}", status="good"),
                RoleMetric(label="Bed Occupancy", value=f"{occ_beds} / {total_beds}", status="normal"),
            ]
            if low_stock:
                alerts.append(f"{len(low_stock)} pharmacy item(s) below reorder threshold.")
            if not alerts:
                alerts.append("All hospital departments operating within normal parameters.")
            recs = [
                "Monitor OPD peak hours across Cardiology and General Medicine.",
                "Review pharmacy reorder queue and outstanding billing balances weekly.",
            ]
            summary = f"Hospital operations snapshot: {len(patients)} registered patients, {len(appts)} OPD appointments, {occ_beds}/{total_beds} beds occupied, and Rs {revenue:,.0f} collected revenue."

        return metrics, alerts, recs, summary, title

    def _deterministic_qa(self, role: str, question: str, snap: Dict[str, Any]):
        q = question.lower()
        highlights: List[str] = []

        if any(k in q for k in ("stock", "medicine", "pharmacy", "expiry", "batch", "drug")):
            meds = snap.get("medicines", [])
            if not meds:
                return "No medicine inventory data is accessible for your current role.", []
            low = [f"{m['name']} ({m['totalStock']} units)" for m in meds if m.get("isLowStock")]
            lines = [f"• {m['name']}: {m['totalStock']} units (Unit Price: Rs {m.get('unitPrice', 0)})" for m in meds[:8]]
            if low:
                highlights.append(f"Low stock items: {', '.join(low)}")
            return "Current Pharmacy Inventory Status:\n" + "\n".join(lines), highlights

        if any(k in q for k in ("bill", "invoice", "payment", "revenue", "due", "balance", "money", "rs")):
            bills = snap.get("bills", [])
            if not bills:
                return "No billing or invoice records are accessible for your current role.", []
            total = sum(b.get("netAmount", 0) for b in bills)
            paid = sum(b.get("paidAmount", 0) for b in bills)
            due = sum(b.get("balanceAmount", 0) for b in bills)
            pending = [f"{b['billNumber']} ({b.get('patientName')}) - Due Rs {b.get('balanceAmount')}" for b in bills if b.get("balanceAmount", 0) > 0]
            highlights.append(f"Collected: Rs {paid:,.0f} | Outstanding: Rs {due:,.0f}")
            return (
                f"Billing Summary across {len(bills)} invoices:\n"
                f"• Total Billed: Rs {total:,.0f}\n"
                f"• Total Collected: Rs {paid:,.0f}\n"
                f"• Outstanding Balance: Rs {due:,.0f}\n"
                + ("• Pending Invoices: " + ", ".join(pending) if pending else "• All invoices are fully paid.")
            ), highlights

        if any(k in q for k in ("lab", "test", "result", "hemoglobin", "glucose", "crp", "troponin")):
            orders = snap.get("labOrders", [])
            if not orders:
                return "No laboratory orders are available in the current data scope.", []
            lines = []
            for o in orders[:5]:
                res_str = ", ".join(f"{r['testName']}: {r['value']} {r.get('unit', '')} [{r.get('flag', 'NORMAL')}]" for r in o.get("results", [])[:5])
                lines.append(f"• {o.get('patientName')} ({o.get('status')}): {res_str or 'Awaiting results'}")
            return "Laboratory Orders & Results:\n" + "\n".join(lines), highlights

        if any(k in q for k in ("bed", "ward", "icu", "admit", "inpatient")):
            wards = snap.get("wards", [])
            if not wards:
                return "No ward/bed records are available in the current data scope.", []
            lines = []
            for w in wards:
                avail = [b["bedNumber"] for b in w.get("beds", []) if b.get("status") == "AVAILABLE"]
                occ = [b["bedNumber"] for b in w.get("beds", []) if b.get("status") == "OCCUPIED"]
                lines.append(f"• {w['name']}: {len(avail)} Available ({', '.join(avail) or 'None'}) | {len(occ)} Occupied")
            return "Ward & Bed Availability:\n" + "\n".join(lines), highlights

        if any(k in q for k in ("waiting", "queue", "appointment", "opd", "doctor", "schedule")):
            appts = snap.get("appointments", [])
            if not appts:
                return "No appointment queue records are available in your current scope.", []
            lines = [
                f"• {a.get('patientName')} ({a.get('caseNo')}) - {a.get('doctorName')} [{a.get('status')}]"
                for a in appts[:10]
            ]
            return f"Current OPD Queue ({len(appts)} total):\n" + "\n".join(lines), highlights

        # General patient / clinical query fallback
        patients = snap.get("patients", [])
        if patients:
            lines = [
                f"• {p.get('patientNumber')}: {p.get('name')} ({p.get('gender')}, Blood: {p.get('bloodGroup', 'N/A')}, Allergies: {p.get('allergies', 'None')})"
                for p in patients[:8]
            ]
            return f"Authorized Patient Records ({len(patients)}):\n" + "\n".join(lines), highlights

        return "Please ask a question related to your role's authorized hospital data (patients, OPD queue, vitals, lab results, pharmacy stock, beds, or billing).", []


role_analysis_service = RoleAnalysisService()
