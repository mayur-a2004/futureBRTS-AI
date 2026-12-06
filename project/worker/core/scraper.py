"""
Web Scraper - Scrape websites, search, extract leads
"""

import os
import asyncio
import re
from typing import Dict, Any, List, Optional
from urllib.parse import urljoin, urlparse
import json

try:
    import aiohttp
except ImportError:
    aiohttp = None

try:
    from bs4 import BeautifulSoup
except ImportError:
    BeautifulSoup = None

try:
    from duckduckgo_search import DDGS
except ImportError:
    DDGS = None

try:
    import trafilatura
except ImportError:
    trafilatura = None

from config.settings import settings


class WebScraper:
    """Web scraping service"""

    def __init__(self):
        self.session = None
        self.user_agent = settings.SCRAPER_USER_AGENT
        self.timeout = aiohttp.ClientTimeout(total=settings.SCRAPER_TIMEOUT / 1000) if aiohttp else None

    async def __aenter__(self):
        if aiohttp:
            self.session = aiohttp.ClientSession(
                timeout=self.timeout,
                headers={"User-Agent": self.user_agent},
            )
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        if self.session:
            await self.session.close()

    async def _get_session(self) -> aiohttp.ClientSession:
        if not self.session and aiohttp:
            self.session = aiohttp.ClientSession(
                timeout=self.timeout,
                headers={"User-Agent": self.user_agent},
            )
        return self.session

    async def scrape(
        self,
        url: str,
        selector: str = None,
        wait_for: str = None,
        timeout: int = 30000,
        extract_links: bool = True,
        extract_images: bool = False,
    ) -> Dict[str, Any]:
        """
        Scrape a single URL

        Args:
            url: URL to scrape
            selector: CSS selector for specific content
            wait_for: CSS selector to wait for (for JS-rendered content)
            timeout: Timeout in milliseconds
            extract_links: Whether to extract links
            extract_images: Whether to extract images

        Returns:
            Dict with scraped content
        """
        if not aiohttp:
            return {"success": False, "error": "aiohttp not installed"}

        try:
            session = await self._get_session()
            async with session.get(url) as response:
                if response.status != 200:
                    return {
                        "success": False,
                        "error": f"HTTP {response.status}",
                        "url": url,
                    }

                html = await response.text()

                # Parse with BeautifulSoup
                soup = BeautifulSoup(html, 'html.parser')

                # Remove unwanted elements
                for element in soup(['script', 'style', 'nav', 'footer', 'header', 'noscript', 'iframe']):
                    element.decompose()

                # Extract title
                title = soup.title.string.strip() if soup.title else url

                # Extract main content
                if selector:
                    content_element = soup.select_one(selector)
                    content = content_element.get_text(strip=True) if content_element else ""
                else:
                    # Try to find main content
                    main = soup.find('main') or soup.find('article') or soup.find('div', class_=re.compile(r'content|main|article'))
                    content = main.get_text(strip=True) if main else soup.get_text(strip=True)

                # Clean content
                content = re.sub(r'\s+', ' ', content).strip()

                result = {
                    "success": True,
                    "url": url,
                    "title": title,
                    "content": content[:50000],  # Limit content length
                }

                # Extract links
                if extract_links:
                    links = []
                    for link in soup.find_all('a', href=True):
                        href = link['href']
                        absolute_url = urljoin(url, href)
                        links.append({
                            "url": absolute_url,
                            "text": link.get_text(strip=True),
                            "title": link.get('title', ''),
                        })
                    result["links"] = links[:100]  # Limit

                # Extract images
                if extract_images:
                    images = []
                    for img in soup.find_all('img', src=True):
                        src = img['src']
                        absolute_url = urljoin(url, src)
                        images.append({
                            "url": absolute_url,
                            "alt": img.get('alt', ''),
                            "title": img.get('title', ''),
                        })
                    result["images"] = images[:50]

                # Extract metadata
                meta = {}
                for tag in soup.find_all('meta'):
                    name = tag.get('name') or tag.get('property')
                    content = tag.get('content')
                    if name and content:
                        meta[name] = content
                result["metadata"] = meta

                return result

        except asyncio.TimeoutError:
            return {"success": False, "error": "Timeout", "url": url}
        except Exception as e:
            return {"success": False, "error": str(e), "url": url}

    async def search(
        self,
        query: str,
        max_results: int = 10,
        region: str = "in",
        safe_search: bool = True,
    ) -> List[Dict[str, Any]]:
        """
        Search the web using DuckDuckGo
        """
        if not DDGS:
            return [{"error": "duckduckgo_search not installed"}]

        try:
            results = []
            with DDGS() as ddgs:
                for result in ddgs.text(
                    query,
                    region=region,
                    safesearch="moderate" if safe_search else "off",
                    max_results=max_results,
                ):
                    results.append({
                        "title": result.get("title", ""),
                        "url": result.get("href", ""),
                        "snippet": result.get("body", ""),
                    })
            return results
        except Exception as e:
            return [{"error": str(e)}]

    async def extract_leads(self, url: str) -> Dict[str, Any]:
        """
        Extract contact leads from a page
        """
        if not aiohttp:
            return {"success": False, "error": "aiohttp not installed"}

        try:
            async with aiohttp.ClientSession(timeout=self.timeout) as session:
                async with session.get(url) as response:
                    html = await response.text()
                    soup = BeautifulSoup(html, 'html.parser')

                    # Extract emails
                    email_pattern = r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b'
                    emails = list(set(re.findall(email_pattern, html)))

                    # Extract phones
                    phone_pattern = r'(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}'
                    phones = list(set(re.findall(phone_pattern, html)))

                    # Extract social links
                    socials = []
                    for link in soup.find_all('a', href=True):
                        href = link['href']
                        if any(s in href for s in ['linkedin.com', 'twitter.com', 'facebook.com', 'instagram.com', 'github.com']):
                            socials.append({
                                "platform": href.split('/')[2] if '//' in href else '',
                                "url": href,
                            })

                    # Get page title
                    title = soup.title.string.strip() if soup.title else url

                    return {
                        "success": True,
                        "url": url,
                        "title": title,
                        "emails": emails[:20],
                        "phones": phones[:20],
                        "socials": socials[:20],
                        "description": (soup.find('meta', attrs={'name': 'description'}).get('content', '') if soup.find('meta', attrs={'name': 'description'}) else ''),
                    }

        except Exception as e:
            return {"success": False, "error": str(e)}

    async def scrape_multiple(self, urls: List[str], **kwargs) -> List[Dict[str, Any]]:
        """Scrape multiple URLs concurrently"""
        semaphore = asyncio.Semaphore(5)

        async def scrape_one(url):
            async with semaphore:
                return await self.scrape(url, **kwargs)

        results = await asyncio.gather(*[scrape_one(url) for url in urls], return_exceptions=True)

        processed = []
        for i, result in enumerate(results):
            if isinstance(result, Exception):
                processed.append({"url": urls[i], "success": False, "error": str(result)})
            else:
                processed.append(result)

        return processed

    async def close(self):
        """Close the session"""
        if self.session:
            await self.session.close()
            self.session = None


# Convenience functions
async def scrape_url(
    url: str,
    selector: str = None,
    wait_for: str = None,
    timeout: int = 30000,
    extract_links: bool = True,
    extract_images: bool = False,
) -> Dict[str, Any]:
    async with WebScraper() as scraper:
        return await scraper.scrape(url, selector, wait_for, timeout, extract_links, extract_images)


async def search_web(
    query: str,
    max_results: int = 10,
    region: str = "in",
    safe_search: bool = True,
) -> List[Dict[str, Any]]:
    async with WebScraper() as scraper:
        return await scraper.search(query, max_results, region, safe_search)


async def extract_leads(url: str) -> Dict[str, Any]:
    async with WebScraper() as scraper:
        return await scraper.extract_leads(url)