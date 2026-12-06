"""
YouTube Analyzer - Find best educational playlists/videos
"""

import os
import asyncio
import re
from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
from urllib.parse import urlparse, parse_qs

try:
    import yt_dlp
except ImportError:
    yt_dlp = None

from config.settings import settings


class YouTubeAnalyzer:
    """Find and rank YouTube educational content"""

    def __init__(self):
        self.ydl_opts = {
            'quiet': True,
            'no_warnings': True,
            'extract_flat': 'in_playlist',
            'skip_download': True,
            'format': 'best',
        }

        # In-memory cache
        self.cache = {}
        self.cache_ttl = timedelta(days=7)

    async def find_best_playlist(
        self,
        topic: str,
        metadata: Dict[str, Any] = None,
    ) -> List[Dict[str, Any]]:
        """
        Search for best playlists/videos for a topic

        Args:
            topic: Search topic
            metadata: Additional context (type, context, etc.)

        Returns:
            List of top assets
        """
        if not yt_dlp:
            return [{
                "title": f"{topic} (Search)",
                "url": f"https://www.youtube.com/results?search_query={topic.replace(' ', '+')}+playlist",
                "views": 0,
                "score": 0,
                "type": "playlist",
                "source": "YouTube Search",
            }]

        # Check cache
        cache_key = topic.lower().strip()
        if cache_key in self.cache:
            cached = self.cache[cache_key]
            if datetime.now() - cached["timestamp"] < self.cache_ttl:
                return cached["assets"]

        metadata = metadata or {}
        is_video = metadata.get("type") == "video"
        context = metadata.get("context", "")

        if is_video:
            search_query = f"ytsearch5:{topic} {context} industrial guide tutorial"
        else:
            search_query = f"ytsearchplaylist5:{topic} industrial guide playlist"

        try:
            with yt_dlp.YoutubeDL(self.ydl_opts) as ydl:
                info = ydl.extract_info(search_query, download=False)

                if not info or 'entries' not in info:
                    return []

                assets = []
                for entry in info['entries']:
                    if not entry:
                        continue

                    views = entry.get('view_count', 0) or 0
                    title = entry.get('title', 'Unknown Asset')
                    description = entry.get('description', '')
                    url = entry.get('url') or entry.get('webpage_url')

                    if not url:
                        vid = entry.get('id')
                        if vid:
                            url = f"https://www.youtube.com/watch?v={vid}" if is_video else f"https://www.youtube.com/playlist?list={vid}"

                    if not url:
                        continue

                    # Calculate relevance score
                    score = views / 1_000_000.0
                    if topic.lower() in title.lower():
                        score += 5.0  # Title match bonus
                    if any(kw in title.lower() for kw in ['tutorial', 'guide', 'course', 'lecture', 'explained']):
                        score += 2.0  # Educational content bonus

                    assets.append({
                        "title": title,
                        "description": description[:200] + "..." if description else "",
                        "url": url,
                        "views": views,
                        "score": round(score, 2),
                        "type": "video" if is_video else "playlist",
                        "source": "YouTube Intelligence",
                        "duration": entry.get('duration'),
                        "uploader": entry.get('uploader'),
                        "upload_date": entry.get('upload_date'),
                    })

                # Sort by score descending
                assets.sort(key=lambda x: x['score'], reverse=True)

                top_assets = assets[:3]

                # Update cache
                self.cache[cache_key] = {
                    "assets": top_assets,
                    "timestamp": datetime.now(),
                }

                return top_assets

        except Exception as e:
            print(f"YouTube Discovery Failed: {e}")
            # Fallback
            return [{
                "title": f"{topic} (Search)",
                "url": f"https://www.youtube.com/results?search_query={topic.replace(' ', '+')}+playlist",
                "views": 0,
                "score": 0,
                "type": "playlist",
                "source": "YouTube Search",
            }]

    async def search_videos(
        self,
        query: str,
        max_results: int = 10,
    ) -> List[Dict[str, Any]]:
        """Search for individual videos"""
        if not yt_dlp:
            return []

        search_query = f"ytsearch{max_results}:{query}"

        try:
            with yt_dlp.YoutubeDL(self.ydl_opts) as ydl:
                info = ydl.extract_info(search_query, download=False)

                if not info or 'entries' not in info:
                    return []

                videos = []
                for entry in info['entries']:
                    if not entry:
                        continue

                    views = entry.get('view_count', 0) or 0
                    title = entry.get('title', 'Unknown Video')
                    url = entry.get('url') or entry.get('webpage_url')
                    vid = entry.get('id')

                    if vid and not url:
                        url = f"https://www.youtube.com/watch?v={vid}"

                    videos.append({
                        "title": title,
                        "url": url,
                        "video_id": vid,
                        "views": views,
                        "duration": entry.get('duration'),
                        "uploader": entry.get('uploader'),
                        "thumbnail": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg" if vid else None,
                        "description": entry.get('description', '')[:200],
                    })

                return videos

        except Exception as e:
            print(f"YouTube video search failed: {e}")
            return []

    async def get_video_details(self, video_id: str) -> Optional[Dict[str, Any]]:
        """Get detailed info for a specific video"""
        if not yt_dlp:
            return None

        try:
            with yt_dlp.YoutubeDL(self.ydl_opts) as ydl:
                info = ydl.extract_info(f"https://www.youtube.com/watch?v={video_id}", download=False)

                return {
                    "title": info.get('title'),
                    "description": info.get('description'),
                    "duration": info.get('duration'),
                    "views": info.get('view_count'),
                    "likes": info.get('like_count'),
                    "uploader": info.get('uploader'),
                    "upload_date": info.get('upload_date'),
                    "tags": info.get('tags', []),
                    "categories": info.get('categories', []),
                    "thumbnail": info.get('thumbnail'),
                }

        except Exception as e:
            print(f"Failed to get video details: {e}")
            return None


# Convenience functions
youtube_analyzer = YouTubeAnalyzer()

async def find_best_playlist(topic: str, metadata: Dict = None) -> List[Dict[str, Any]]:
    return await youtube_analyzer.find_best_playlist(topic, metadata)


async def search_youtube_videos(query: str, max_results: int = 10) -> List[Dict[str, Any]]:
    return await youtube_analyzer.search_videos(query, max_results)


async def get_youtube_video_details(video_id: str) -> Optional[Dict[str, Any]]:
    return await youtube_analyzer.get_video_details(video_id)