from pydantic import BaseModel
from typing import List, Dict, Any, Optional

class RoleReportRequest(BaseModel):
    role: str
    userName: Optional[str] = "Staff"
    dataSnapshot: Dict[str, Any] = {}

class RoleMetric(BaseModel):
    label: str
    value: str
    status: str = "normal"  # normal, warning, critical, good

class RoleReportData(BaseModel):
    title: str
    role: str
    executiveSummary: str
    keyMetrics: List[RoleMetric] = []
    alerts: List[str] = []
    recommendations: List[str] = []
    engineUsed: str = "MediCore Structured Engine"

class RoleReportResponse(BaseModel):
    success: bool = True
    data: RoleReportData

class AskDataRequest(BaseModel):
    role: str
    question: str
    dataSnapshot: Dict[str, Any] = {}

class AskDataResponseData(BaseModel):
    answer: str
    highlights: List[str] = []
    engineUsed: str = "MediCore Structured Engine"

class AskDataResponse(BaseModel):
    success: bool = True
    data: AskDataResponseData
