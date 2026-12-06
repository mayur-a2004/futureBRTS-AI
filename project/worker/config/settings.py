"""
Configuration settings for Python Worker
"""

import os
from typing import Optional
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Server
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    ENVIRONMENT: str = "development"

    # API Keys
    OPENAI_API_KEY: Optional[str] = None
    ANTHROPIC_API_KEY: Optional[str] = None
    GOOGLE_API_KEY: Optional[str] = None
    STABILITY_API_KEY: Optional[str] = None

    # Database
    MONGODB_URI: str = "mongodb://localhost:27017/future-os"
    REDIS_URL: str = "redis://localhost:6379"
    POSTGRES_URL: str = "postgresql://postgres:postgres@localhost:5432/future_os"

    # External Services
    ERP_BASE_URL: str = "http://localhost:8080"
    ERP_CLIENT_ID: str = ""
    ERP_CLIENT_SECRET: str = ""

    # ML Models
    ML_MODEL_PATH: str = "./models"
    USE_GPU: bool = False

    # Storage
    TEMP_DIR: str = "/tmp/future-os"
    MAX_FILE_SIZE: int = 50 * 1024 * 1024  # 50MB

    # OCR
    TESSERACT_PATH: Optional[str] = None
    OCR_LANGUAGES: str = "eng,hin,guj,mar,ben,tam,tel"

    # Code Execution
    PYTHON_TIMEOUT: int = 120
    MAX_MEMORY_MB: int = 512

    # Scraping
    SCRAPER_USER_AGENT: str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
    SCRAPER_TIMEOUT: int = 30000

    # YouTube
    YOUTUBE_API_KEY: Optional[str] = None

    # Image Generation
    STABILITY_ENGINE_ID: str = "stable-diffusion-xl-1024-v1-0"

    # Logging
    LOG_LEVEL: str = "INFO"

    class Config:
        env_file = ".env"
        case_sensitive = True
        extra = "ignore"


settings = Settings()

# Create temp directory
os.makedirs(settings.TEMP_DIR, exist_ok=True)