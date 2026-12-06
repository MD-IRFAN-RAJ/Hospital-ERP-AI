import os
import io
from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from app.schemas.chat import ChatRequest, ChatResponse, ChatResponseData
from app.schemas.summary import SummaryRequest, SummaryResponse
from app.schemas.ocr import OCRExtractRequest, OCRExtractResponse
from app.schemas.analytics import AnalyticsQueryRequest, AnalyticsQueryResponse
from app.schemas.role_analysis import (
    RoleReportRequest,
    RoleReportResponse,
    AskDataRequest,
    AskDataResponse,
)

from app.services.rag_service import rag_service
from app.services.summary_service import summary_service
from app.services.ocr_service import ocr_service
from app.services.analytics_service import analytics_service
from app.services.role_analysis_service import role_analysis_service
from app.services.llm_client import extract_text_from_image

load_dotenv()

app = FastAPI(
    title="MediCore AI Service",
    description="Assistive AI Microservice for MediCore Hospital ERP (RAG, Summarization, OCR-to-Inference, Role Reports, Data Q&A)",
    version="1.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "medicore-ai-service",
        "ragDocumentsIndexed": len(rag_service.chunks),
        "version": "1.1.0",
    }

@app.post("/api/v1/chat", response_model=ChatResponse)
def chat_endpoint(req: ChatRequest):
    try:
        answer, sources = rag_service.search_and_answer(req.message)
        return ChatResponse(
            success=True,
            data=ChatResponseData(
                answer=answer,
                sources=sources,
                scope=req.contextScope,
            ),
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/v1/summarize", response_model=SummaryResponse)
def summarize_endpoint(req: SummaryRequest):
    try:
        data = summary_service.generate_summary(req)
        return SummaryResponse(success=True, data=data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/v1/ocr/extract", response_model=OCRExtractResponse)
def ocr_endpoint(req: OCRExtractRequest):
    try:
        data = ocr_service.extract_from_report(req)
        return OCRExtractResponse(success=True, data=data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/v1/ocr/upload", response_model=OCRExtractResponse)
async def ocr_upload_endpoint(
    file: UploadFile = File(...),
    role: str = Form("DOCTOR"),
    patientId: str = Form(None),
):
    try:
        content = await file.read()
        filename = file.filename or "uploaded_report"
        lower = filename.lower()
        extracted_text = ""

        if lower.endswith(".pdf"):
            try:
                from pypdf import PdfReader
                reader = PdfReader(io.BytesIO(content))
                extracted_text = "\n".join((page.extract_text() or "") for page in reader.pages)
            except Exception as pdf_err:
                extracted_text = f"PDF file uploaded ({filename}). Extraction note: {pdf_err}"
        elif lower.endswith((".png", ".jpg", ".jpeg", ".webp")):
            mime = "image/png" if lower.endswith(".png") else "image/jpeg"
            vision_text, _ = extract_text_from_image(content, mime_type=mime)
            extracted_text = vision_text or ""
        else:
            extracted_text = content.decode("utf-8", errors="ignore")

        req = OCRExtractRequest(
            rawText=extracted_text,
            fileName=filename,
            patientId=patientId,
            role=role,
        )
        data = ocr_service.extract_from_report(req)
        return OCRExtractResponse(success=True, data=data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/v1/analytics/query", response_model=AnalyticsQueryResponse)
def analytics_endpoint(req: AnalyticsQueryRequest):
    try:
        data = analytics_service.process_query(req)
        return AnalyticsQueryResponse(success=True, data=data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/v1/role-report", response_model=RoleReportResponse)
def role_report_endpoint(req: RoleReportRequest):
    try:
        data = role_analysis_service.generate_role_report(req)
        return RoleReportResponse(success=True, data=data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/v1/ask-data", response_model=AskDataResponse)
def ask_data_endpoint(req: AskDataRequest):
    try:
        data = role_analysis_service.answer_data_question(req)
        return AskDataResponse(success=True, data=data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
