from pydantic import BaseModel, Field, field_validator
from typing import Optional, Dict, Any
import re

class WorkerRequest(BaseModel):
    # New Standard Fields
    job_id: Optional[str] = Field(default=None, max_length=64, pattern=r'^[a-zA-Z0-9_-]+$')
    session_id: Optional[str] = Field(default=None, max_length=64, pattern=r'^[a-zA-Z0-9_-]+$')
    file_path: Optional[str] = Field(default=None, max_length=512)
    original_name: Optional[str] = Field(default=None, max_length=256)
    command: Optional[str] = Field(default=None, max_length=128, pattern=r'^[a-zA-Z0-9_.-]+$')
    requested_by: Optional[str] = Field(default=None, max_length=128, pattern=r'^[a-zA-Z0-9@._-]+$')
    timestamp: Optional[str] = Field(default=None, pattern=r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}')

    # Legacy/Fallback Support (so we don't crash instantly if Node sends old format)
    taskId: Optional[str] = Field(default=None, max_length=64, pattern=r'^[a-zA-Z0-9_-]+$')
    taskType: Optional[str] = Field(default=None, max_length=128, pattern=r'^[a-zA-Z0-9_.-]+$')
    prompt: Optional[str] = Field(default=None, max_length=10000)
    metadata: Optional[Dict[str, Any]] = None

    @field_validator('file_path')
    @classmethod
    def validate_file_path(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        # Prevent path traversal
        if '..' in v or v.startswith('/') or '\\' in v:
            raise ValueError('Invalid file path')
        return v

    @field_validator('prompt')
    @classmethod
    def validate_prompt(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        # Basic injection prevention
        dangerous_patterns = [
            r'__import__', r'eval\s*\(', r'exec\s*\(', r'compile\s*\(',
            r'subprocess', r'os\.system', r'open\s*\(', r'__builtins__'
        ]
        for pattern in dangerous_patterns:
            if re.search(pattern, v, re.IGNORECASE):
                raise ValueError('Potentially dangerous content in prompt')
        return v
