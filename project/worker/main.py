"""
Future OS Python Worker (FastAPI)
Handles: OCR, Document Processing, Code Execution, ML Inference, Web Scraping, YouTube Analysis
"""

import os
import sys
import json
import uuid
import traceback
import asyncio
from datetime import datetime
from typing import Dict, Any, List, Optional
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import uvicorn

# Core services
from core.ocr_service import OCRService
from core.document_processor import DocumentProcessor
from core.code_executor import CodeExecutor
from core.ml_inference import MLInference
from core.scraper import WebScraper
from core.youtube_analyzer import YouTubeAnalyzer
from core.image_generator import ImageGenerator
from core.vision_service import VisionService

# Config
from config.settings import settings

# Initialize services
ocr_service = OCRService()
doc_processor = DocumentProcessor()
code_executor = CodeExecutor()
ml_inference = MLInference()
scraper = WebScraper()
youtube_analyzer = YouTubeAnalyzer()
image_generator = ImageGenerator()
vision_service = VisionService()

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown events"""
    print("🚀 Future OS Python Worker starting...")
    print(f"📍 Port: {settings.PORT}")
    print(f"🔧 Environment: {settings.ENVIRONMENT}")
    yield
    print("🛑 Future OS Python Worker shutting down...")

app = FastAPI(
    title="Future OS Python Worker",
    description="ML Inference, OCR, Document Processing, Code Execution, Scraping",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ============================================================
# REQUEST/RESPONSE MODELS
# ============================================================

class ExecuteRequest(BaseModel):
    job_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    task_type: str = "python_execution"
    command: str = ""
    prompt: str = ""
    metadata: Dict[str, Any] = {}
    code: Optional[str] = None
    file_path: Optional[str] = None
    timeout: int = 120

class ExecuteResponse(BaseModel):
    status: str
    job_id: str
    task_type: str
    summary: str
    extracted_text: str = ""
    result: Dict[str, Any] = {}

class OCRRequest(BaseModel):
    file_path: str
    languages: List[str] = ["eng"]
    output_format: str = "text"

class OCRResponse(BaseModel):
    success: bool
    text: str
    confidence: float
    language: str
    pages: int = 1

class ScrapeRequest(BaseModel):
    url: str
    selector: Optional[str] = None
    wait_for: Optional[str] = None
    timeout: int = 30000
    extract_links: bool = True
    extract_images: bool = False

class ScrapeResponse(BaseModel):
    success: bool
    url: str
    title: str
    content: str
    links: List[str] = []
    images: List[str] = []
    metadata: Dict[str, Any] = {}

class SearchRequest(BaseModel):
    query: str
    max_results: int = 10
    region: str = "in"
    safe_search: bool = True

class SearchResponse(BaseModel):
    success: bool
    query: str
    results: List[Dict[str, Any]] = []

class YouTubeRequest(BaseModel):
    topic: str
    type: str = "playlist"  # playlist or video
    context: str = ""
    max_results: int = 5

class YouTubeResponse(BaseModel):
    success: bool
    topic: str
    assets: List[Dict[str, Any]] = []

class DocumentProcessRequest(BaseModel):
    file_path: str
    operations: List[str] = ["extract_text", "extract_metadata", "generate_summary"]
    output_format: str = "json"

class DocumentProcessResponse(BaseModel):
    success: bool
    extracted_text: str
    metadata: Dict[str, Any]
    summary: str = ""
    pages: int = 0
    word_count: int = 0

class MLInferenceRequest(BaseModel):
    model: str
    inputs: Dict[str, Any]
    options: Dict[str, Any] = {}

class MLInferenceResponse(BaseModel):
    success: bool
    predictions: Any
    confidence: float = 0.0
    model_version: str = "1.0.0"

class ImageGenerateRequest(BaseModel):
    prompt: str
    model: str = "dall-e-3"
    size: str = "1024x1024"
    quality: str = "standard"
    n: int = 1
    style: str = "vivid"

class ImageGenerateResponse(BaseModel):
    success: bool
    images: List[Dict[str, Any]] = []

class VisionRequest(BaseModel):
    image_path: str
    task: str = "describe"  # describe, ocr, analyze, extract_data
    prompt: Optional[str] = None

class VisionResponse(BaseModel):
    success: bool
    result: str
    data: Dict[str, Any] = {}

# ============================================================
# HEALTH CHECK
# ============================================================

@app.get("/health")
@app.get("/")
async def health_check():
    return {
        "status": "ONLINE",
        "service": "Future OS Python Worker",
        "version": "1.0.0",
        "python_version": sys.version,
        "port": settings.PORT,
        "timestamp": datetime.utcnow().isoformat(),
        "services": {
            "ocr": "ready",
            "document_processor": "ready",
            "code_executor": "ready",
            "ml_inference": "ready",
            "scraper": "ready",
            "youtube_analyzer": "ready",
            "image_generator": "ready",
            "vision_service": "ready",
        }
    }

# ============================================================
# CODE EXECUTION
# ============================================================

@app.post("/execute", response_model=ExecuteResponse)
@app.post("/api/execute", response_model=ExecuteResponse)
async def execute_code(request: ExecuteRequest):
    """Execute Python code or process files"""
    try:
        print(f"[Python Worker] Executing Job: {request.job_id} | Type: {request.task_type}")

        result = await code_executor.execute(
            job_id=request.job_id,
            command=request.command,
            prompt=request.prompt,
            metadata=request.metadata,
            code=request.code,
            file_path=request.file_path,
            timeout=request.timeout,
        )

        return ExecuteResponse(
            status="SUCCESS",
            job_id=request.job_id,
            task_type=request.task_type,
            summary=result.get("summary", "Processed successfully"),
            extracted_text=result.get("extracted_text", ""),
            result=result.get("result", {}),
        )

    except Exception as e:
        print(f"[Python Worker Error] {traceback.format_exc()}")
        raise HTTPException(status_code=500, detail=str(e))

# ============================================================
# OCR
# ============================================================

@app.post("/ocr", response_model=OCRResponse)
async def process_ocr(request: OCRRequest):
    """Process OCR on image or PDF"""
    try:
        result = await ocr_service.process(
            file_path=request.file_path,
            languages=request.languages,
            output_format=request.output_format,
        )
        return OCRResponse(**result)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/ocr/upload", response_model=OCRResponse)
async def upload_ocr(file: UploadFile = File(...), languages: str = Form("eng")):
    """Upload and process OCR"""
    try:
        # Save temp file
        import tempfile
        with tempfile.NamedTemporaryFile(delete=False, suffix=f".{file.filename.split('.')[-1]}") as tmp:
            content = await file.read()
            tmp.write(content)
            tmp_path = tmp.name

        try:
            lang_list = languages.split(",") if languages else ["eng"]
            result = await ocr_service.process(tmp_path, lang_list)
            return OCRResponse(**result)
        finally:
            os.unlink(tmp_path)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ============================================================
# DOCUMENT PROCESSING
# ============================================================

@app.post("/document/process", response_model=DocumentProcessResponse)
async def process_document(request: DocumentProcessRequest):
    """Process document: extract text, metadata, generate summary"""
    try:
        result = await doc_processor.process(
            file_path=request.file_path,
            operations=request.operations,
            output_format=request.output_format,
        )
        return DocumentProcessResponse(**result)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/document/upload", response_model=DocumentProcessResponse)
async def upload_document(
    file: UploadFile = File(...),
    operations: str = Form("extract_text,extract_metadata,generate_summary"),
):
    """Upload and process document"""
    try:
        import tempfile
        with tempfile.NamedTemporaryFile(delete=False, suffix=f".{file.filename.split('.')[-1]}") as tmp:
            content = await file.read()
            tmp.write(content)
            tmp_path = tmp.name

        try:
            op_list = operations.split(",") if operations else ["extract_text", "extract_metadata", "generate_summary"]
            result = await doc_processor.process(tmp_path, op_list)
            return DocumentProcessResponse(**result)
        finally:
            os.unlink(tmp_path)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ============================================================
# WEB SCRAPING
# ============================================================

@app.post("/scrape", response_model=ScrapeResponse)
async def scrape_url(request: ScrapeRequest):
    """Scrape a single URL"""
    try:
        result = await scraper.scrape(
            url=request.url,
            selector=request.selector,
            wait_for=request.wait_for,
            timeout=request.timeout,
            extract_links=request.extract_links,
            extract_images=request.extract_images,
        )
        return ScrapeResponse(**result)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/search", response_model=SearchResponse)
async def search_web(request: SearchRequest):
    """Search the web"""
    try:
        results = await scraper.search(
            query=request.query,
            max_results=request.max_results,
            region=request.region,
            safe_search=request.safe_search,
        )
        return SearchResponse(success=True, query=request.query, results=results)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/scrape/leads")
async def scrape_leads(url: str = Form(...)):
    """Scrape contact leads from a page"""
    try:
        result = await scraper.extract_leads(url)
        return {"success": True, "data": result}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ============================================================
# YOUTUBE ANALYSIS
# ============================================================

@app.post("/youtube/analyze", response_model=YouTubeResponse)
async def analyze_youtube(request: YouTubeRequest):
    """Find best YouTube playlists/videos for a topic"""
    try:
        assets = await youtube_analyzer.find_best_playlist(
            topic=request.topic,
            metadata={"type": request.type, "context": request.context},
        )
        return YouTubeResponse(success=True, topic=request.topic, assets=assets[:request.max_results])
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ============================================================
# ML INFERENCE
# ============================================================

@app.post("/ml/infer", response_model=MLInferenceResponse)
async def ml_inference(request: MLInferenceRequest):
    """Run ML model inference"""
    try:
        result = await ml_inference.predict(
            model=request.model,
            inputs=request.inputs,
            options=request.options,
        )
        return MLInferenceResponse(
            success=True,
            predictions=result.get("predictions"),
            confidence=result.get("confidence", 0.0),
            model_version=result.get("model_version", "1.0.0"),
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/ml/irt")
async def irt_inference(
    responses: List[Dict[str, Any]] = Form(...),
    items: List[Dict[str, Any]] = Form(...),
):
    """IRT ability estimation"""
    try:
        from ml.irt import estimateAbilityEAP
        from ml.irt import IRTItem, IRTResponse

        irt_items = [IRTItem(**item) for item in items]
        irt_responses = [IRTResponse(**resp) for resp in responses]

        ability = estimateAbilityEAP(irt_responses, irt_items)
        return {"success": True, "ability": ability.__dict__}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/ml/sm2")
async def sm2_inference(
    card: Dict[str, Any] = Form(...),
    grade: str = Form(...),
):
    """SM-2 spaced repetition calculation"""
    try:
        from ml.sm2 import calculateSM2
        from ml.sm2 import SM2Card, SM2Grade

        sm2_card = SM2Card(**card)
        result = calculateSM2(sm2_card, SM2Grade(grade))
        return {"success": True, "result": result.__dict__}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/ml/predictions")
async def predictions_inference(
    model_type: str = Form(...),
    data: str = Form(...),
):
    """Business predictions"""
    try:
        from ml.predictions import (
            linearRegressionForecast,
            predictChurnRisk,
            predictFundingProbability,
            predictFeatureImpact,
        )

        input_data = json.loads(data)

        if model_type == "revenue_forecast":
            result = linearRegressionForecast(input_data)
        elif model_type == "churn_risk":
            result = predictChurnRisk(input_data)
        elif model_type == "funding_probability":
            result = predictFundingProbability(input_data)
        elif model_type == "feature_impact":
            result = predictFeatureImpact(input_data)
        else:
            raise ValueError(f"Unknown model type: {model_type}")

        return {"success": True, "result": result.__dict__ if hasattr(result, '__dict__') else result}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ============================================================
# IMAGE GENERATION
# ============================================================

@app.post("/image/generate", response_model=ImageGenerateResponse)
async def generate_image(request: ImageGenerateRequest):
    """Generate image using DALL-E or Stable Diffusion"""
    try:
        result = await image_generator.generate(
            prompt=request.prompt,
            model=request.model,
            size=request.size,
            quality=request.quality,
            n=request.n,
            style=request.style,
        )
        return ImageGenerateResponse(success=True, images=result)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ============================================================
# VISION SERVICE
# ============================================================

@app.post("/vision/analyze", response_model=VisionResponse)
async def analyze_vision(request: VisionRequest):
    """Analyze image with vision model"""
    try:
        result = await vision_service.analyze(
            image_path=request.image_path,
            task=request.task,
            prompt=request.prompt,
        )
        return VisionResponse(success=True, result=result.get("result", ""), data=result.get("data", {}))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/vision/upload", response_model=VisionResponse)
async def upload_vision(
    file: UploadFile = File(...),
    task: str = Form("describe"),
    prompt: str = Form(""),
):
    """Upload and analyze image"""
    try:
        import tempfile
        with tempfile.NamedTemporaryFile(delete=False, suffix=f".{file.filename.split('.')[-1]}") as tmp:
            content = await file.read()
            tmp.write(content)
            tmp_path = tmp.name

        try:
            result = await vision_service.analyze(tmp_path, task, prompt or None)
            return VisionResponse(success=True, result=result.get("result", ""), data=result.get("data", {}))
        finally:
            os.unlink(tmp_path)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ============================================================
# BATCH PROCESSING
# ============================================================

@app.post("/batch/process")
async def batch_process(jobs: List[ExecuteRequest]):
    """Process multiple jobs in parallel"""
    try:
        semaphore = asyncio.Semaphore(5)  # Max 5 concurrent

        async def process_one(job: ExecuteRequest):
            async with semaphore:
                return await code_executor.execute(
                    job_id=job.job_id,
                    command=job.command,
                    prompt=job.prompt,
                    metadata=job.metadata,
                    code=job.code,
                    file_path=job.file_path,
                    timeout=job.timeout,
                )

        results = await asyncio.gather(*[process_one(job) for job in jobs], return_exceptions=True)

        processed = []
        for i, result in enumerate(results):
            if isinstance(result, Exception):
                processed.append({
                    "job_id": jobs[i].job_id,
                    "status": "FAILED",
                    "error": str(result),
                })
            else:
                processed.append({
                    "job_id": jobs[i].job_id,
                    "status": "SUCCESS",
                    "result": result,
                })

        return {"success": True, "results": processed}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ============================================================
# ENTRY POINT
# ============================================================

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=settings.PORT,
        reload=settings.ENVIRONMENT == "development",
        log_level="info",
    )