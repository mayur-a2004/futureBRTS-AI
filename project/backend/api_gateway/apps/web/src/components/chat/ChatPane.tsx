'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { trpc } from '@/lib/trpc';
import { cn } from '@/lib/utils';
import { Send, Mic, Paperclip, Sparkles, Bot, ChevronDown, Smile, Image, FileText, Code, Mic2 } from 'lucide-react';

type Persona = 'CHILD' | 'STUDENT' | 'ADULT' | 'SENIOR' | 'EXPERT';
type ChatMode = 'TUTOR' | 'BUILDER' | 'MARKETING' | 'GENERAL';

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  artifacts?: any[];
  suggestions?: string[];
}

interface ChatPaneProps {
  mode: ChatMode;
  persona: Persona;
  onModeChange: (mode: ChatMode) => void;
  onPersonaChange: (persona: Persona) => void;
  showPersonaSelector: boolean;
  setShowPersonaSelector: (show: boolean) => void;
}

const modeConfig: Record<ChatMode, { label: string; icon: any; description: string }> = {
  TUTOR: { label: 'Tutor', icon: Bot, description: 'Learn with adaptive AI tutor' },
  BUILDER: { label: 'Builder', icon: Sparkles, description: 'Generate production code & projects' },
  MARKETING: { label: 'Marketing', icon: BarChart3, description: 'Business intelligence & ads' },
  GENERAL: { label: 'General', icon: Bot, description: 'General purpose assistant' },
};

const personaConfig: Record<Persona, { label: string; description: string; color: string }> = {
  CHILD: { label: 'Child (5-12)', description: 'Simple, visual, gamified', color: 'text-purple-500' },
  STUDENT: { label: 'Student (13-22)', description: 'Exam-focused, structured', color: 'text-blue-500' },
  ADULT: { label: 'Adult (23-60)', description: 'Practical, ROI-focused', color: 'text-green-500' },
  SENIOR: { label: 'Senior (60+)', description: 'Clear, patient, voice-first', color: 'text-amber-500' },
  EXPERT: { label: 'Expert', description: 'Technical, dense, no guardrails', color: 'text-red-500' },
};

export function ChatPane({
  mode,
  persona,
  onModeChange,
  onPersonaChange,
  showPersonaSelector,
  setShowPersonaSelector,
}: ChatPaneProps) {
  const { data: session } = useSession();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [showAttachments, setShowAttachments] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [streamContent, setStreamContent] = useState('');

  // Create session mutation
  const createSession = trpc.chat.createSession.useMutation();
  const sendMessage = trpc.chat.sendMessage.useMutation();
  const streamMessage = trpc.chat.streamMessage.useMutation();
  const getSessions = trpc.chat.getSessions.useQuery({ limit: 20 });
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamContent]);

  // Load or create session on mount
  useEffect(() => {
    if (session?.user) {
      if (getSessions.data?.sessions?.length) {
        setCurrentSessionId(getSessions.data.sessions[0].id);
      } else {
        createSession.mutate({ mode }, {
          onSuccess: (data) => setCurrentSessionId(data.session.id),
        });
      }
    }
  }, [session]);

  const handleSend = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!input.trim() && attachments.length === 0) || isStreaming || !currentSessionId) return;

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: input,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    const userInput = input;
    setInput('');
    setAttachments([]);
    setShowAttachments(false);
    setIsStreaming(true);
    setStreamContent('');

    try {
      // Use streaming mutation
      for await (const chunk of streamMessage.mutateAsync({
        sessionId: currentSessionId,
        content: userInput,
        attachments: attachments.map(f => ({
          name: f.name,
          type: f.type,
          size: f.size,
        })),
      })) {
        if (chunk.type === 'token') {
          setStreamContent(prev => prev + chunk.token);
        } else if (chunk.type === 'metadata') {
          // Update with final message
          setMessages(prev => [...prev.slice(0, -1), {
            ...userMessage,
            content: chunk.data.messages[chunk.data.messages.length - 1].content,
          }]);
          setIsStreaming(false);
          setStreamContent('');
        }
      }
    } catch (error) {
      console.error('Failed to send message:', error);
      setIsStreaming(false);
      setStreamContent('');
    }
  }, [input, attachments, isStreaming, currentSessionId, streamMessage]);

  const handleFileSelect = (files: FileList) => {
    const newFiles = Array.from(files).slice(0, 5);
    setAttachments(prev => [...prev, ...newFiles].slice(0, 5));
    setShowAttachments(true);
  };

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border bg-background/50 sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            {modeConfig[mode].icon: React.ReactElement<any> | null; }
            <span className="font-medium">{modeConfig[mode].label}</span>
          </div>
          <span className="px-2 py-0.5 text-xs bg-primary/10 text-primary rounded">
            {personaConfig[persona].label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowPersonaSelector(!showPersonaSelector)}
            className={cn(
              'flex items-center gap-1 px-2 py-1 text-xs rounded hover:bg-accent',
              personaConfig[persona].color
            )}
          >
            <Bot className="h-3 w-3" />
            {personaConfig[persona].label}
            <ChevronDown className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Persona selector dropdown */}
      {showPersonaSelector && (
        <div className="absolute right-4 top-full mt-2 w-56 bg-card border border-border rounded-lg shadow-lg py-1 z-20">
          {(Object.keys(personaConfig) as Persona[]).map((p) => (
            <button
              key={p}
              onClick={() => { onPersonaChange(p); setShowPersonaSelector(false); }}
              className={cn(
                'w-full px-4 py-2 text-left text-sm hover:bg-accent',
                persona === p && 'bg-accent'
              )}
            >
              <span className={cn('font-medium', personaConfig[p].color)}>{personaConfig[p].label}</span>
              <p className="text-xs text-muted-foreground">{personaConfig[p].description}</p>
            </button>
          ))}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6" role="log" aria-live="polite">
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}

        {/* Streaming message */}
        {isStreaming && (
          <div className="flex gap-3">
            <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center">
              <Sparkles className="h-4 w-4 text-primary-foreground" />
            </div>
            <div className="bg-card rounded-2xl p-4 max-w-[80%]">
              <p className="whitespace-pre-wrap">{streamContent}</p>
              <div className="h-2 w-4 flex gap-1 mt-2">
                {[0, 1, 2].map(i => (
                  <div key={i} className="h-2 w-2 bg-primary/30 rounded-full animate-bounce" style={{ animationDelay: `${i * 150}ms` }} />
                ))}
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Attachments preview */}
      {showAttachments && attachments.length > 0 && (
        <div className="p-4 border-t border-border bg-background/50">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">Attachments ({attachments.length})</span>
            <button onClick={() => { setAttachments([]); setShowAttachments(false); }} className="text-sm text-muted-foreground hover:text-foreground">Clear all</button>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-2">
            {attachments.map((file, i) => (
              <div key={i} className="flex items-center gap-2 px-3 py-1 bg-card rounded-lg border border-border shrink-0">
                <FileText className="h-4 w-4 text-primary" />
                <span className="text-sm truncate max-w-[150px]">{file.name}</span>
                <span className="text-xs text-muted-foreground">{(file.size / 1024).toFixed(1)} KB</span>
                <button onClick={() => removeAttachment(i)} className="text-muted-foreground hover:text-red-500">×</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Input area */}
      <div className="p-4 border-t border-border bg-background/50">
        <form onSubmit={handleSend} className="flex flex-col gap-3">
          <div className="flex items-end gap-2">
            <div className="flex-1 relative">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`${personaConfig[persona].label} mode • ${modeConfig[mode].description} • ⌘+Enter to send`}
                className={cn(
                  'w-full px-4 py-3 pr-12 bg-card border border-border rounded-xl',
                  'text-sm placeholder:text-muted-foreground',
                  'focus:outline-none focus:ring-2 focus:ring-ring',
                  'resize-none min-h-[52px] max-h-[200px]'
                )}
                rows={1}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    handleSend(e);
                  }
                }}
              />
              <div className="absolute right-3 bottom-3 flex items-center gap-1">
                <button type="button" onClick={() => setShowAttachments(!showAttachments)} className="p-2 hover:bg-accent rounded" aria-label="Attach files">
                  <Paperclip className="h-5 w-5" />
                </button>
                <button type="button" className="p-2 hover:bg-accent rounded" aria-label="Voice input">
                  <Mic className="h-5 w-5" />
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={(!input.trim() && attachments.length === 0) || isStreaming}
              className={cn(
                'p-3 rounded-xl transition-colors',
                'bg-primary text-primary-foreground hover:bg-primary/90',
                'disabled:opacity-50 disabled:cursor-not-allowed'
              )}
              aria-label="Send message"
            >
              <Send className="h-5 w-5" />
            </button>
          </div>

          {/* Quick suggestions */}
          <div className="flex flex-wrap gap-2">
            {[
              'Explain simply',
              'Give me examples',
              'Create practice problems',
              'Generate mindmap',
            ].map((suggestion, i) => (
              <button
                key={i}
                type="button"
                onClick={() => { setInput(suggestion); handleSend(new Event('submit')); }}
                className="px-3 py-1.5 text-xs bg-accent text-accent-foreground rounded-full hover:bg-accent/80"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </form>
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === 'user';

  return (
    <div className={cn('flex gap-3', isUser && 'flex-row-reverse')}>
      <div className={cn(
        'h-8 w-8 rounded-full flex items-center justify-center flex-shrink-0',
        isUser ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary'
      )}>
        {isUser ? (
          <span className="text-xs font-medium">{message.content.slice(0,1).toUpperCase()}</span>
        ) : (
          <Bot className="h-4 w-4" />
        )}
      </div>
      <div className={cn(
        'max-w-[75%] rounded-2xl p-4',
        isUser ? 'bg-primary text-primary-foreground rounded-br-none' : 'bg-card border border-border rounded-bl-none'
      )}>
        <div className="prose prose-sm max-w-none whitespace-pre-wrap">
          {message.content}
        </div>
        {message.suggestions && message.suggestions.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {message.suggestions.map((s, i) => (
              <button key={i} className="px-2 py-1 text-xs bg-accent text-accent-foreground rounded">
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}