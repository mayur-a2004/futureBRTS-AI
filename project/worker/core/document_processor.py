"""
Document Processor - Extract text, metadata, generate summaries
Supports: PDF, DOCX, PPTX, XLSX, TXT, CSV, MD
"""

import os
import asyncio
import tempfile
from typing import List, Dict, Any, Optional
from pathlib import Path

try:
    import pdfplumber
except ImportError:
    pdfplumber = None

try:
    import docx
except ImportError:
    docx = None

try:
    from pptx import Presentation
except ImportError:
    Presentation = None

try:
    import openpyxl
except ImportError:
    openpyxl = None

try:
    import mammoth
except ImportError:
    mammoth = None

from config.settings import settings
from core.ocr_service import OCRService


class DocumentProcessor:
    """Process documents: extract text, metadata, generate summaries"""

    def __init__(self):
        self.ocr_service = OCRService()
        self.supported_formats = {
            '.pdf': self._process_pdf,
            '.docx': self._process_docx,
            '.doc': self._process_doc,
            '.pptx': self._process_pptx,
            '.xlsx': self._process_xlsx,
            '.xls': self._process_xlsx,
            '.txt': self._process_text,
            '.md': self._process_text,
            '.csv': self._process_csv,
        }

    async def process(
        self,
        file_path: str,
        operations: List[str] = None,
        output_format: str = "json",
    ) -> Dict[str, Any]:
        """
        Process document with specified operations

        Args:
            file_path: Path to document
            operations: List of operations ['extract_text', 'extract_metadata', 'generate_summary', 'extract_images', 'ocr']
            output_format: 'json', 'markdown', 'text'

        Returns:
            Dict with extracted content and metadata
        """
        if not os.path.exists(file_path):
            raise FileNotFoundError(f"File not found: {file_path}")

        ext = Path(file_path).suffix.lower()
        if ext not in self.supported_formats:
            raise ValueError(f"Unsupported file format: {ext}")

        operations = operations or ["extract_text", "extract_metadata"]

        # Process document
        processor = self.supported_formats[ext]
        result = await processor(file_path, operations)

        # Generate summary if requested
        if "generate_summary" in operations and result.get("text"):
            result["summary"] = await self._generate_summary(result["text"])

        # Word count
        if result.get("text"):
            result["word_count"] = len(result["text"].split())

        result["file_path"] = file_path
        result["file_name"] = os.path.basename(file_path)
        result["file_size"] = os.path.getsize(file_path)
        result["file_extension"] = ext

        return result

    async def _process_pdf(self, file_path: str, operations: List[str]) -> Dict[str, Any]:
        """Process PDF file"""
        result = {
            "text": "",
            "metadata": {},
            "pages": 0,
            "images": [],
        }

        if pdfplumber:
            try:
                with pdfplumber.open(file_path) as pdf:
                    result["pages"] = len(pdf.pages)
                    result["metadata"] = pdf.metadata or {}

                    if "extract_text" in operations:
                        texts = []
                        for i, page in enumerate(pdf.pages):
                            text = page.extract_text()
                            if text:
                                texts.append(f"--- Page {i+1} ---\n{text}")
                        result["text"] = "\n\n".join(texts)

                    if "extract_images" in operations:
                        # Extract images would require additional processing
                        pass

            except Exception as e:
                result["error"] = f"pdfplumber error: {str(e)}"

        # Fallback to OCR if text extraction failed
        if "ocr" in operations or (not result["text"] and "extract_text" in operations):
            from core.ocr_service import process_ocr
            ocr_result = await process_ocr(file_path)
            if ocr_result.get("success") and not result["text"]:
                result["text"] = ocr_result["text"]
                result["ocr_confidence"] = ocr_result.get("confidence", 0)

        return result

    async def _process_docx(self, file_path: str, operations: List[str]) -> Dict[str, Any]:
        """Process DOCX file"""
        result = {
            "text": "",
            "metadata": {},
            "images": [],
        }

        if docx:
            try:
                doc = docx.Document(file_path)

                # Core properties
                core_props = doc.core_properties
                result["metadata"] = {
                    "title": core_props.title,
                    "author": core_props.author,
                    "created": str(core_props.created) if core_props.created else None,
                    "modified": str(core_props.modified) if core_props.modified else None,
                    "subject": core_props.subject,
                    "keywords": core_props.keywords,
                }

                if "extract_text" in operations:
                    texts = []
                    for para in doc.paragraphs:
                        if para.text.strip():
                            texts.append(para.text)
                    result["text"] = "\n".join(texts)

                if "extract_images" in operations:
                    # Extract images from docx
                    import zipfile
                    with zipfile.ZipFile(file_path, 'r') as zip_ref:
                        for file_info in zip_ref.infolist():
                            if file_info.filename.startswith('word/media/'):
                                result["images"].append({
                                    "name": file_info.filename,
                                    "size": file_info.file_size,
                                })

            except Exception as e:
                result["error"] = f"docx error: {str(e)}"

        # Fallback to mammoth
        if not result["text"] and mammoth:
            try:
                with open(file_path, "rb") as f:
                    result_mammoth = mammoth.convert_to_html(f)
                    # Extract text from HTML
                    from bs4 import BeautifulSoup
                    soup = BeautifulSoup(result_mammoth.value, 'html.parser')
                    result["text"] = soup.get_text()
            except Exception:
                pass

        return result

    async def _process_doc(self, file_path: str, operations: List[str]) -> Dict[str, Any]:
        """Process legacy DOC file"""
        # Would require antiword or libreoffice conversion
        return {
            "text": "",
            "metadata": {},
            "error": "Legacy DOC format not fully supported. Please convert to DOCX.",
        }

    async def _process_pptx(self, file_path: str, operations: List[str]) -> Dict[str, Any]:
        """Process PPTX file"""
        result = {
            "text": "",
            "metadata": {},
            "slides": 0,
            "images": [],
        }

        if Presentation:
            try:
                prs = Presentation(file_path)
                result["slides"] = len(prs.slides)

                if "extract_text" in operations:
                    texts = []
                    for i, slide in enumerate(prs.slides):
                        slide_text = []
                        for shape in slide.shapes:
                            if shape.has_text_frame:
                                for para in shape.text_frame.paragraphs:
                                    if para.text.strip():
                                        slide_text.append(para.text)
                        if slide_text:
                            texts.append(f"--- Slide {i+1} ---\n" + "\n".join(slide_text))
                    result["text"] = "\n\n".join(texts)

            except Exception as e:
                result["error"] = f"pptx error: {str(e)}"

        return result

    async def _process_xlsx(self, file_path: str, operations: List[str]) -> Dict[str, Any]:
        """Process XLSX/XLS file"""
        result = {
            "text": "",
            "metadata": {},
            "sheets": 0,
            "rows": 0,
            "columns": 0,
        }

        if openpyxl:
            try:
                wb = openpyxl.load_workbook(file_path, read_only=True, data_only=True)
                result["sheets"] = len(wb.sheetnames)

                if "extract_text" in operations:
                    texts = []
                    total_rows = 0
                    max_cols = 0

                    for sheet_name in wb.sheetnames:
                        ws = wb[sheet_name]
                        sheet_text = [f"--- Sheet: {sheet_name} ---"]

                        for row in ws.iter_rows(values_only=True):
                            if any(cell is not None for cell in row):
                                row_text = " | ".join([str(cell) if cell is not None else "" for cell in row])
                                sheet_text.append(row_text)
                                total_rows += 1

                        max_cols = max(max_cols, ws.max_column)
                        texts.append("\n".join(sheet_text))

                    result["text"] = "\n\n".join(texts)
                    result["rows"] = total_rows
                    result["columns"] = max_cols

                wb.close()

            except Exception as e:
                result["error"] = f"xlsx error: {str(e)}"

        return result

    async def _process_text(self, file_path: str, operations: List[str]) -> Dict[str, Any]:
        """Process plain text/markdown file"""
        try:
            with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                text = f.read()

            return {
                "text": text,
                "metadata": {},
                "encoding": "utf-8",
            }
        except Exception as e:
            return {
                "text": "",
                "metadata": {},
                "error": f"text error: {str(e)}",
            }

    async def _process_csv(self, file_path: str, operations: List[str]) -> Dict[str, Any]:
        """Process CSV file"""
        import csv

        try:
            with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                # Detect delimiter
                sample = f.read(1024)
                f.seek(0)
                sniffer = csv.Sniffer()
                delimiter = sniffer.sniff(sample).delimiter

                reader = csv.reader(f, delimiter=delimiter)
                rows = list(reader)

            result = {
                "text": "",
                "metadata": {
                    "delimiter": delimiter,
                    "rows": len(rows),
                    "columns": len(rows[0]) if rows else 0,
                },
            }

            if "extract_text" in operations:
                texts = []
                for i, row in enumerate(rows):
                    if i == 0:
                        texts.append(" | ".join(row))  # Header
                    else:
                        texts.append(" | ".join(row))
                result["text"] = "\n".join(texts)

            return result

        except Exception as e:
            return {
                "text": "",
                "metadata": {},
                "error": f"csv error: {str(e)}",
            }

    async def _generate_summary(self, text: str, max_length: int = 500) -> str:
        """Generate summary of text (placeholder - would use LLM in production)"""
        # Simple extractive summary - first few sentences
        sentences = text.split('. ')
        summary = '. '.join(sentences[:3])
        if len(summary) > max_length:
            summary = summary[:max_length] + "..."
        return summary

    def get_supported_formats(self) -> List[str]:
        """Get list of supported file formats"""
        return list(self.supported_formats.keys())


# Convenience function
async def process_document(
    file_path: str,
    operations: List[str] = None,
    output_format: str = "json",
) -> Dict[str, Any]:
    processor = DocumentProcessor()
    return await processor.process(file_path, operations, output_format)