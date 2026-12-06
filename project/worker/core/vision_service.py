"""
Vision Service - Analyze images with GPT-4V, CLIP, or other vision models
"""

import os
import asyncio
import base64
import aiohttp
from typing import Dict, Any, List, Optional

try:
    import openai
except ImportError:
    openai = None

from config.settings import settings


class VisionService:
    """Analyze images with vision models"""

    def __init__(self):
        self.openai_client = None
        if openai and settings.OPENAI_API_KEY:
            self.openai_client = openai.AsyncOpenAI(api_key=settings.OPENAI_API_KEY)

    async def analyze(
        self,
        image_path: str,
        task: str = "describe",
        prompt: str = None,
    ) -> Dict[str, Any]:
        """
        Analyze image with vision model

        Args:
            image_path: Path to image file
            task: Task type ('describe', 'ocr', 'analyze', 'extract_data', 'classify', 'caption')
            prompt: Custom prompt for the task

        Returns:
            Dict with analysis results
        """
        if not self.openai_client:
            return {"success": False, "error": "OpenAI API key not configured"}

        # Read and encode image
        try:
            with open(image_path, "rb") as img_file:
                image_data = img_file.read()

            base64_image = base64.b64encode(image_data).decode('utf-8')
            mime_type = self._get_mime_type(image_path)

        except Exception as e:
            return {"success": False, "error": f"Failed to read image: {str(e)}"}

        # Build prompt based on task
        system_prompt = self._get_system_prompt(task)
        user_prompt = prompt or self._get_default_prompt(task)

        try:
            response = await self.openai_client.chat.completions.create(
                model="gpt-4o",
                messages=[
                    {"role": "system", "content": system_prompt},
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": user_prompt},
                            {
                                "type": "image_url",
                                "image_url": {
                                    "url": f"data:{mime_type};base64,{base64_image}",
                                    "detail": "high",
                                },
                            },
                        ],
                    },
                ],
                max_tokens=2000,
                temperature=0.1,
            )

            result_text = response.choices[0].message.content

            return {
                "success": True,
                "result": result_text,
                "task": task,
                "model": "gpt-4o",
            }

        except Exception as e:
            return {"success": False, "error": str(e)}

    def _get_system_prompt(self, task: str) -> str:
        """Get system prompt for task"""
        prompts = {
            "describe": "You are an expert image analyst. Provide detailed, accurate descriptions of images.",
            "ocr": "You are an OCR specialist. Extract ALL text from images accurately, preserving formatting.",
            "analyze": "You are an analytical expert. Provide deep insights, patterns, and observations from images.",
            "extract_data": "You are a data extraction specialist. Extract structured data from images (tables, forms, charts, diagrams).",
            "classify": "You are a classification expert. Categorize images accurately with confidence scores.",
            "caption": "You are a creative caption writer. Write engaging, accurate captions for images.",
            "code": "You are a code analysis expert. Extract and explain code from screenshots.",
            "math": "You are a mathematics expert. Solve and explain mathematical problems from images.",
            "diagram": "You are a diagram interpretation expert. Explain flowcharts, architecture diagrams, UML, etc.",
        }
        return prompts.get(task, prompts["describe"])

    def _get_default_prompt(self, task: str) -> str:
        """Get default user prompt for task"""
        prompts = {
            "describe": "Describe this image in detail. Include objects, people, setting, colors, composition, and any text visible.",
            "ocr": "Extract all text from this image. Preserve formatting, line breaks, and structure. Include tables, forms, and handwritten text.",
            "analyze": "Analyze this image deeply. Identify patterns, anomalies, relationships, and insights. What story does this image tell?",
            "extract_data": "Extract structured data from this image. If there are tables, convert to JSON. If charts, extract values. If forms, extract field-value pairs.",
            "classify": "Classify this image. Provide: 1) Primary category, 2) Subcategories, 3) Confidence scores, 4) Key features that led to classification.",
            "caption": "Write 3 captions for this image: 1) Descriptive, 2) Creative/Social media, 3) Technical/Accessibility (alt text).",
            "code": "Extract and explain any code in this image. Include language, purpose, key functions, and any errors or improvements.",
            "math": "Solve and explain the mathematical problem in this image. Show steps, formulas, and final answer.",
            "diagram": "Explain this diagram/flowchart. Identify components, relationships, flow, and purpose. Convert to structured description.",
        }
        return prompts.get(task, prompts["describe"])

    def _get_mime_type(self, file_path: str) -> str:
        """Get MIME type from file extension"""
        ext = os.path.splitext(file_path)[1].lower()
        mime_types = {
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.gif': 'image/gif',
            '.webp': 'image/webp',
            '.bmp': 'image/bmp',
            '.tiff': 'image/tiff',
        }
        return mime_types.get(ext, 'image/jpeg')

    async def analyze_batch(
        self,
        image_paths: List[str],
        task: str = "describe",
        prompt: str = None,
    ) -> List[Dict[str, Any]]:
        """Analyze multiple images concurrently"""
        semaphore = asyncio.Semaphore(3)

        async def analyze_one(path):
            async with semaphore:
                return await self.analyze(path, task, prompt)

        results = await asyncio.gather(*[analyze_one(p) for p in image_paths], return_exceptions=True)

        processed = []
        for i, result in enumerate(results):
            if isinstance(result, Exception):
                processed.append({"success": False, "error": str(result), "path": image_paths[i]})
            else:
                processed.append(result)

        return processed

    async def extract_text(self, image_path: str) -> Dict[str, Any]:
        """Convenience method for OCR"""
        return await self.analyze(image_path, "ocr")

    async def extract_table(self, image_path: str) -> Dict[str, Any]:
        """Extract table data as JSON"""
        prompt = "Extract all tables from this image. Convert each table to a JSON array of objects. Include headers as keys. Preserve data types (numbers, dates, text)."
        return await self.analyze(image_path, "extract_data", prompt)

    async def extract_form(self, image_path: str) -> Dict[str, Any]:
        """Extract form fields"""
        prompt = "Extract all form fields from this image. Return as JSON object with field names as keys and values as values. Include checkboxes, radio buttons, dropdowns, and text fields."
        return await self.analyze(image_path, "extract_data", prompt)

    async def explain_code(self, image_path: str) -> Dict[str, Any]:
        """Explain code from screenshot"""
        return await self.analyze(image_path, "code")

    async def solve_math(self, image_path: str) -> Dict[str, Any]:
        """Solve math problem from image"""
        prompt = "Solve the mathematical problem in this image. Show all steps, formulas used, and the final answer. Explain concepts clearly."
        return await self.analyze(image_path, "math", prompt)

    async def explain_diagram(self, image_path: str) -> Dict[str, Any]:
        """Explain diagram/flowchart"""
        return await self.analyze(image_path, "diagram")


# Convenience functions
vision_service = VisionService()

async def analyze_image(
    image_path: str,
    task: str = "describe",
    prompt: str = None,
) -> Dict[str, Any]:
    return await vision_service.analyze(image_path, task, prompt)


async def extract_text_from_image(image_path: str) -> Dict[str, Any]:
    return await vision_service.extract_text(image_path)


async def extract_table_from_image(image_path: str) -> Dict[str, Any]:
    return await vision_service.extract_table(image_path)


async def extract_form_from_image(image_path: str) -> Dict[str, Any]:
    return await vision_service.extract_form(image_path)


async def explain_code_from_image(image_path: str) -> Dict[str, Any]:
    return await vision_service.explain_code(image_path)


async def solve_math_from_image(image_path: str) -> Dict[str, Any]:
    return await vision_service.solve_math(image_path)


async def explain_diagram_from_image(image_path: str) -> Dict[str, Any]:
    return await vision_service.explain_diagram(image_path)