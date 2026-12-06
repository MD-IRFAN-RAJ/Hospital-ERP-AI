from pydantic import BaseModel
from typing import List, Optional

class ExtractedField(BaseModel):
    testName: str
    category: str = "General"
    value: str
    unit: str
    referenceRange: str
    flag: str = "NORMAL"  # NORMAL, HIGH, LOW, CRITICAL
    confidence: float = 0.95

class ClinicalInference(BaseModel):
    riskLevel: str = "MODERATE"  # LOW, MODERATE, HIGH
    summary: str
    abnormalFindings: List[str] = []
    recommendedActions: List[str] = []
    engineUsed: str = "MediCore Clinical Engine"
    disclaimer: str = "Assistive AI inference only. Must be verified by a qualified clinician before clinical action."

class OCRExtractRequest(BaseModel):
    rawText: Optional[str] = None
    fileName: Optional[str] = "lab_report.pdf"
    patientId: Optional[str] = None
    role: Optional[str] = "DOCTOR"

class OCRExtractResponseData(BaseModel):
    documentName: str
    extractedRawText: Optional[str] = None
    testsExtracted: List[ExtractedField] = []
    clinicalInference: Optional[ClinicalInference] = None
    overallRemarks: str
    humanReviewRequired: bool = True
    status: str = "DRAFT"

class OCRExtractResponse(BaseModel):
    success: bool = True
    data: OCRExtractResponseData
