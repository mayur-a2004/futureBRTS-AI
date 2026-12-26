// ── Video Library Page ───────────────────────────────────────────────────────
// Subject-wise lessons and recorded lectures with a clean MNC-demo-ready UI.
// Shows what the server returns; handles empty states honestly.

import React, { useCallback, useEffect, useState } from 'react';
import {
  Play, Loader2, RefreshCw, Search, Filter,
  Layers, BookOpen, Clock, Youtube, ExternalLink, X
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/i18n';
import { cn } from '@/utils/cn';

interface VideoItem {
  id: string;
  title: string;
  subject: string;
  chapter?: string;
  duration?: string;
  thumbnailUrl?: string;
  provider: 'YOUTUBE' | 'INTERNAL';
  videoUrl: string;
}

export const VideosPage: React.FC = () => {
  const { token } = useAuth() as any;
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [playingVideo, setPlayingVideo] = useState<VideoItem | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/integrations/erp/videos', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const body = await res.json();
      if (body.success) {
        const list = (Array.isArray(body.data) ? body.data : []).map((v: any, idx: number) => ({
          ...v,
          id: String(v.videoId || v.id || idx),
          subject: String(v.subjectName || v.subject || v.subjectId || ''),
          videoUrl: String(v.videoUrl || v.url || ''),
          provider: String(v.provider || v.kind || 'YOUTUBE').toUpperCase() === 'MP4' ? 'INTERNAL' : 'YOUTUBE',
        }));
        setVideos(list);
      } else {
        setError(body.message || t('videos.error'));
      }
    } catch (err: any) {
      setError(err.message || 'Connection error');
    } finally {
      setLoading(false);
    }
  }, [token, t]);

  useEffect(() => { void load(); }, [load]);

  const subjects = ['All', ...Array.from(new Set(videos.map(v => v.subject)))];

  const filtered = videos.filter(v => {
    const matchesSearch = v.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          v.subject.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSubject = selectedSubject === 'All' || v.subject === selectedSubject;
    return matchesSearch && matchesSubject;
  });

  const getYouTubeEmbedUrl = (url: string) => {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? `https://www.youtube.com/embed/${match[2]}?autoplay=1` : null;
  };

  return (
    <div className="min-h-screen bg-[#05030a] text-white p-4 sm:p-8 font-inter relative overflow-x-hidden pb-28">
      {/* Background Decor */}
      <div className="absolute top-0 left-1/4 w-[600px] h-[600px] bg-purple-600/5 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-7xl mx-auto relative z-10 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 border-b border-white/5 pb-6">
          <div>
            <h1 className="text-2xl font-black italic uppercase tracking-tight text-white flex items-center gap-3">
              <span className="p-2.5 rounded-2xl bg-purple-500/20 text-purple-400 border border-purple-500/30">
                <Play size={24} />
              </span>
              {t('videos.title')}
            </h1>
            <p className="text-xs font-medium text-gray-500 mt-2 uppercase tracking-[0.2em]">{t('videos.subtitle')}</p>
          </div>

          <div className="flex flex-1 max-w-md relative group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-purple-400 transition-colors" size={16} />
            <input
              type="text"
              placeholder="Search lectures, subjects..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 rounded-2xl bg-white/[0.03] border border-white/5 focus:outline-none focus:border-purple-500/50 transition-all text-sm font-medium"
            />
          </div>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3 overflow-x-auto pb-2 no-scrollbar">
          <Filter size={14} className="text-gray-500 shrink-0" />
          {subjects.map(s => (
            <button
              key={s}
              onClick={() => setSelectedSubject(s)}
              className={cn(
                "px-5 py-2 rounded-full text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap",
                selectedSubject === s
                  ? "bg-purple-600 text-white shadow-lg shadow-purple-600/20"
                  : "bg-white/5 text-gray-400 hover:bg-white/10"
              )}
            >
              {s}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map(i => <div key={i} className="aspect-video rounded-3xl bg-white/5 animate-pulse border border-white/5" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-24 text-center rounded-[3rem] border-2 border-dashed border-white/5 bg-white/[0.02]">
            <div className="max-w-xs mx-auto space-y-4 opacity-30">
              <Layers size={48} className="mx-auto" />
              <p className="text-xs font-black uppercase tracking-widest">{t('videos.noData')}</p>
              <p className="text-[10px] font-medium">{t('videos.empty')}</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filtered.map((v) => (
              <div
                key={v.id}
                onClick={() => setPlayingVideo(v)}
                className="group relative rounded-3xl bg-white/[0.03] border border-white/5 hover:border-purple-500/30 transition-all overflow-hidden cursor-pointer"
              >
                {/* Thumbnail Area */}
                <div className="aspect-video bg-black relative overflow-hidden">
                  {v.thumbnailUrl ? (
                    <img src={v.thumbnailUrl} alt={v.title} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-purple-900/40 to-indigo-900/40">
                      <Play size={32} className="text-white/20 group-hover:text-white/40 transition-colors" />
                    </div>
                  )}

                  {/* Badge */}
                  {v.provider === 'YOUTUBE' && (
                    <div className="absolute top-3 right-3 p-1.5 rounded-lg bg-red-600/90 text-white shadow-lg backdrop-blur-md">
                      <Youtube size={14} />
                    </div>
                  )}

                  {/* Play Overlay */}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-sm">
                    <div className="w-12 h-12 rounded-full bg-purple-600 flex items-center justify-center shadow-xl transform scale-75 group-hover:scale-100 transition-transform">
                      <Play size={20} className="fill-current text-white ml-1" />
                    </div>
                  </div>

                  {v.duration && (
                    <div className="absolute bottom-3 right-3 px-2 py-1 rounded bg-black/80 text-[9px] font-black font-mono tracking-tighter">
                      {v.duration}
                    </div>
                  )}
                </div>

                <div className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9px] font-black uppercase tracking-widest text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/20">
                      {v.subject}
                    </span>
                    {v.chapter && (
                      <span className="text-[9px] font-bold text-gray-500 uppercase truncate">
                        {v.chapter}
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-black text-white leading-snug line-clamp-2 group-hover:text-purple-400 transition-colors">
                    {v.title}
                  </h3>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Video Player Modal */}
      {playingVideo && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-2xl p-4">
          <div className="max-w-5xl w-full animate-in zoom-in-95 duration-300">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <BookOpen size={18} className="text-purple-400" />
                <h3 className="text-sm font-black uppercase tracking-widest text-white truncate max-w-xs sm:max-w-md">
                  {playingVideo.title}
                </h3>
              </div>
              <button
                onClick={() => setPlayingVideo(null)}
                className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-gray-400 hover:text-white transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="aspect-video bg-black rounded-[2rem] overflow-hidden border border-white/10 shadow-2xl ring-1 ring-white/5">
              {playingVideo.provider === 'YOUTUBE' ? (
                <iframe
                  src={getYouTubeEmbedUrl(playingVideo.videoUrl) || ''}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video src={playingVideo.videoUrl} controls autoPlay className="w-full h-full" />
              )}
            </div>

            <div className="mt-6 flex items-center justify-between bg-white/[0.03] p-4 rounded-2xl border border-white/5">
              <div className="flex gap-6">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-widest text-gray-500 mb-1">Subject</p>
                  <p className="text-xs font-bold text-white uppercase">{playingVideo.subject}</p>
                </div>
                {playingVideo.chapter && (
                  <div>
                    <p className="text-[9px] font-black uppercase tracking-widest text-gray-500 mb-1">Chapter</p>
                    <p className="text-xs font-bold text-white uppercase">{playingVideo.chapter}</p>
                  </div>
                )}
              </div>
              <a
                href={playingVideo.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-purple-400 hover:text-purple-300 transition-colors"
              >
                Open in Source <ExternalLink size={14} />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VideosPage;
