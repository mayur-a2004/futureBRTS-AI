"""
OCR Service using Tesseract and PaddleOCR
"""

import os
import asyncio
from typing import List, Dict, Any, Optional
from PIL import Image
import pytesseract
from pdf2image import convert_from_path

try:
    from paddleocr import PaddleOCR
    PADDLE_AVAILABLE = True
except ImportError:
    PADDLE_AVAILABLE = False

from config.settings import settings


class OCRService:
    """OCR processing service"""

    def __init__(self):
        self.tesseract_cmd = settings.TESSERACT_PATH or "tesseract"
        pytesseract.pytesseract.tesseract_cmd = self.tesseract_cmd

        # Initialize PaddleOCR if available
        self.paddle_ocr = None
        if PADDLE_AVAILABLE:
            try:
                self.paddle_ocr = PaddleOCR(
                    use_angle_cls=True,
                    lang='en',
                    use_gpu=settings.USE_GPU,
                    show_log=False,
                )
            except Exception as e:
                print(f"PaddleOCR initialization failed: {e}")

    async def process(
        self,
        file_path: str,
        languages: List[str] = None,
        output_format: str = "text",
    ) -> Dict[str, Any]:
        """
        Process OCR on image or PDF

        Args:
            file_path: Path to image or PDF file
            languages: List of language codes (e.g., ['eng', 'hin'])
            output_format: 'text', 'json', 'hocr', 'tsv'

        Returns:
            Dict with text, confidence, metadata
        """
        if not os.path.exists(file_path):
            raise FileNotFoundError(f"File not found: {file_path}")

        ext = os.path.splitext(file_path)[1].lower()

        if ext in ['.pdf']:
            return await self._process_pdf(file_path, languages, output_format)
        elif ext in ['.png', '.jpg', '.jpeg', '.tiff', '.bmp', '.webp']:
            return await self._process_image(file_path, languages, output_format)
        else:
            raise ValueError(f"Unsupported file type: {ext}")

    async def _process_image(
        self,
        image_path: str,
        languages: List[str],
        output_format: str,
    ) -> Dict[str, Any]:
        """Process single image"""
        lang_str = "+".join(languages) if languages else "eng"

        # Try PaddleOCR first if available
        if self.paddle_ocr:
            try:
                result = self.paddle_ocr.ocr(image_path, cls=True)
                text = "\n".join([line[1][0] for page in result for line in page])
                confidence = sum([line[1][1] for page in result for line in page]) / max(len(result), 1)

                return {
                    "success": True,
                    "text": text.strip(),
                    "confidence": round(confidence, 3),
                    "language": languages[0] if languages else "en",
                    "pages": 1,
                    "engine": "paddleocr",
                }
            except Exception as e:
                print(f"PaddleOCR failed, falling back to Tesseract: {e}")

        # Fallback to Tesseract
        try:
            image = Image.open(image_path)

            # Configure Tesseract
            config = f"--oem 3 --psm 6 -l {lang_str}"

            if output_format == "text":
                text = pytesseract.image_to_string(image, config=config)
            elif output_format == "hocr":
                text = pytesseract.image_to_pdf_or_hocr(image, config=config, extension='hocr')
            elif output_format == "tsv":
                text = pytesseract.image_to_data(image, config=config, output_type=pytesseract.Output.DATAFRAME)
                text = text.to_csv(sep='\t', index=False)
            else:
                # JSON with detailed data
                data = pytesseract.image_to_data(image, config=config, output_type=pytesseract.Output.DICT)
                text = " ".join([w for w in data['text'] if w.strip()])

            # Calculate average confidence
            confidences = [int(c) for c in pytesseract.image_to_data(image, config=config, output_type=pytesseract.Output.DICT)['conf'] if int(c) > 0]
            avg_confidence = sum(confidences) / len(confidences) / 100 if confidences else 0

            return {
                "success": True,
                "text": text.strip(),
                "confidence": round(avg_confidence, 3),
                "language": languages[0] if languages else "en",
                "pages": 1,
                "engine": "tesseract",
            }

        except Exception as e:
            return {
                "success": False,
                "text": "",
                "confidence": 0.0,
                "language": languages[0] if languages else "en",
                "pages": 1,
                "error": str(e),
            }

    async def _process_pdf(
        self,
        pdf_path: str,
        languages: List[str],
        output_format: str,
    ) -> Dict[str, Any]:
        """Process PDF by converting to images"""
        try:
            # Convert PDF to images
            images = convert_from_path(pdf_path, dpi=300)

            all_text = []
            all_confidences = []

            for i, image in enumerate(images):
                # Save temp image
                import tempfile
                with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
                    image.save(tmp.name, 'PNG')
                    tmp_path = tmp.name

                try:
                    result = await self._process_image(tmp_path, languages, output_format)
                    if result.get("success"):
                        all_text.append(f"--- Page {i+1} ---\n{result['text']}")
                        all_confidences.append(result.get("confidence", 0))
                finally:
                    os.unlink(tmp_path)

            avg_confidence = sum(all_confidences) / len(all_confidences) if all_confidences else 0

            return {
                "success": True,
                "text": "\n\n".join(all_text),
                "confidence": round(avg_confidence, 3),
                "language": languages[0] if languages else "en",
                "pages": len(images),
                "engine": "tesseract+paddle",
            }

        except Exception as e:
            return {
                "success": False,
                "text": "",
                "confidence": 0.0,
                "language": languages[0] if languages else "en",
                "pages": 0,
                "error": str(e),
            }


# Convenience function
async def process_ocr(
    file_path: str,
    languages: List[str] = None,
    output_format: str = "text",
) -> Dict[str, Any]:
    """Convenience function for OCR processing"""
    service = OCRService()
    return await service.process(file_path, languages, output_format)