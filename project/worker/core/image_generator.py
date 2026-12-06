"""
Image Generator - Generate images using DALL-E, Stable Diffusion, or other models
"""

import os
import asyncio
import base64
import aiohttp
from typing import Dict, Any, List, Optional
from pathlib import Path

try:
    import openai
except ImportError:
    openai = None

try:
    import replicate
except ImportError:
    replicate = None

from config.settings import settings


class ImageGenerator:
    """Generate images using various AI models"""

    def __init__(self):
        self.openai_client = None
        if openai and settings.OPENAI_API_KEY:
            self.openai_client = openai.AsyncOpenAI(api_key=settings.OPENAI_API_KEY)

        self.replicate_client = None
        if replicate and settings.REPLICATE_API_TOKEN:
            self.replicate_client = replicate.Client(api_token=settings.REPLICATE_API_TOKEN)

    async def generate(
        self,
        prompt: str,
        model: str = "dall-e-3",
        size: str = "1024x1024",
        quality: str = "standard",
        n: int = 1,
        style: str = "vivid",
    ) -> List[Dict[str, Any]]:
        """
        Generate images using specified model

        Args:
            prompt: Text prompt for image generation
            model: Model to use ('dall-e-3', 'dall-e-2', 'stable-diffusion', 'midjourney')
            size: Image size ('1024x1024', '1792x1024', '1024x1792', '512x512', '256x256')
            quality: 'standard' or 'hd' (DALL-E 3)
            n: Number of images to generate (1-10 for DALL-E 2, 1 for DALL-E 3)
            style: 'vivid' or 'natural' (DALL-E 3)

        Returns:
            List of generated image objects with URLs
        """
        try:
            if model.startswith("dall-e"):
                return await self._generate_dalle(prompt, model, size, quality, n, style)
            elif model == "stable-diffusion":
                return await self._generate_stable_diffusion(prompt, size, n)
            elif model == "midjourney":
                return await self._generate_midjourney(prompt, size, n)
            else:
                raise ValueError(f"Unknown model: {model}")

        except Exception as e:
            return [{
                "success": False,
                "error": str(e),
                "prompt": prompt,
            }]

    async def _generate_dalle(
        self,
        prompt: str,
        model: str,
        size: str,
        quality: str,
        n: int,
        style: str,
    ) -> List[Dict[str, Any]]:
        """Generate using DALL-E"""
        if not self.openai_client:
            raise ValueError("OpenAI API key not configured")

        # DALL-E 3 only supports n=1
        if model == "dall-e-3":
            n = 1

        # Validate size
        valid_sizes = {
            "dall-e-2": ["256x256", "512x512", "1024x1024"],
            "dall-e-3": ["1024x1024", "1792x1024", "1024x1792"],
        }

        if size not in valid_sizes.get(model, []):
            size = valid_sizes[model][0]

        response = await self.openai_client.images.generate(
            model=model,
            prompt=prompt,
            size=size,
            quality=quality if model == "dall-e-3" else "standard",
            n=n,
            style=style if model == "dall-e-3" else None,
            response_format="url",
        )

        images = []
        for img in response.data:
            images.append({
                "success": True,
                "url": img.url,
                "prompt": prompt,
                "model": model,
                "size": size,
                "quality": quality,
                "style": style,
                "revised_prompt": getattr(img, 'revised_prompt', None),
            })

        return images

    async def _generate_stable_diffusion(
        self,
        prompt: str,
        size: str,
        n: int,
    ) -> List[Dict[str, Any]]:
        """Generate using Stable Diffusion via Replicate"""
        if not self.replicate_client:
            raise ValueError("Replicate API token not configured")

        width, height = map(int, size.split('x'))

        # Use Stable Diffusion XL
        output = await asyncio.to_thread(
            self.replicate_client.run,
            "stability-ai/sdxl:39ed52f2a78e934b3ba6e2a89f5b1c712de7dfea535525255b1aa35c5565e08b",
            input={
                "prompt": prompt,
                "width": width,
                "height": height,
                "num_outputs": min(n, 4),
                "scheduler": "K_EULER",
                "num_inference_steps": 30,
                "guidance_scale": 7.5,
                "apply_watermark": False,
            },
        )

        images = []
        for url in output:
            images.append({
                "success": True,
                "url": url,
                "prompt": prompt,
                "model": "stable-diffusion-xl",
                "size": size,
            })

        return images

    async def _generate_midjourney(
        self,
        prompt: str,
        size: str,
        n: int,
    ) -> List[Dict[str, Any]]:
        """Generate using Midjourney via Replicate"""
        if not self.replicate_client:
            raise ValueError("Replicate API token not configured")

        # Midjourney doesn't support custom sizes directly
        output = await asyncio.to_thread(
            self.replicate_client.run,
            "lucataco/midjourney:5e8d5e3b9e5c4f4a8b9c1d2e3f4g5h6i7j8k9l0m1n2o3p4q5r6s7t8u9v0w",
            input={
                "prompt": prompt,
                "num_outputs": min(n, 4),
            },
        )

        images = []
        for url in output:
            images.append({
                "success": True,
                "url": url,
                "prompt": prompt,
                "model": "midjourney",
                "size": size,
            })

        return images

    async def edit_image(
        self,
        image_path: str,
        prompt: str,
        mask_path: str = None,
        model: str = "dall-e-2",
        size: str = "1024x1024",
    ) -> List[Dict[str, Any]]:
        """Edit image using DALL-E 2 inpainting"""
        if not self.openai_client:
            raise ValueError("OpenAI API key not configured")

        if model != "dall-e-2":
            raise ValueError("Image editing only supported with DALL-E 2")

        with open(image_path, "rb") as img_file:
            image_data = img_file.read()

        mask_data = None
        if mask_path:
            with open(mask_path, "rb") as mask_file:
                mask_data = mask_file.read()

        response = await self.openai_client.images.edit(
            model="dall-e-2",
            image=image_data,
            mask=mask_data,
            prompt=prompt,
            size=size,
            n=1,
            response_format="url",
        )

        return [{
            "success": True,
            "url": response.data[0].url,
            "prompt": prompt,
            "model": model,
            "size": size,
        }]

    async def create_variation(
        self,
        image_path: str,
        model: str = "dall-e-2",
        size: str = "1024x1024",
        n: int = 1,
    ) -> List[Dict[str, Any]]:
        """Create variations of an image"""
        if not self.openai_client:
            raise ValueError("OpenAI API key not configured")

        with open(image_path, "rb") as img_file:
            image_data = img_file.read()

        response = await self.openai_client.images.create_variation(
            model=model,
            image=image_data,
            size=size,
            n=min(n, 10),
            response_format="url",
        )

        images = []
        for img in response.data:
            images.append({
                "success": True,
                "url": img.url,
                "model": model,
                "size": size,
            })

        return images

    async def download_and_save(
        self,
        url: str,
        output_dir: str = None,
    ) -> str:
        """Download image from URL and save locally"""
        output_dir = output_dir or settings.TEMP_DIR
        os.makedirs(output_dir, exist_ok=True)

        async with aiohttp.ClientSession() as session:
            async with session.get(url) as response:
                if response.status != 200:
                    raise ValueError(f"Failed to download image: {response.status}")

                content = await response.read()

                # Generate filename
                import hashlib
                filename = hashlib.md5(url.encode()).hexdigest()[:16] + ".png"
                filepath = os.path.join(output_dir, filename)

                with open(filepath, "wb") as f:
                    f.write(content)

                return filepath


# Convenience functions
image_generator = ImageGenerator()

async def generate_image(
    prompt: str,
    model: str = "dall-e-3",
    size: str = "1024x1024",
    quality: str = "standard",
    n: int = 1,
    style: str = "vivid",
) -> List[Dict[str, Any]]:
    return await image_generator.generate(prompt, model, size, quality, n, style)


async def edit_image(
    image_path: str,
    prompt: str,
    mask_path: str = None,
    model: str = "dall-e-2",
    size: str = "1024x1024",
) -> List[Dict[str, Any]]:
    return await image_generator.edit_image(image_path, prompt, mask_path, model, size)


async def create_image_variation(
    image_path: str,
    model: str = "dall-e-2",
    size: str = "1024x1024",
    n: int = 1,
) -> List[Dict[str, Any]]:
    return await image_generator.create_variation(image_path, model, size, n)