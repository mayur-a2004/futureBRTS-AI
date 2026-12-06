'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { trpc } from '@/lib/trpc';
import { ChatPane } from './ChatPane';
import { ArtifactPane } from './ArtifactPane';
import { NotesPanel } from './NotesPanel';
import { ProgressTree } from './ProgressTree';
import { cn } from '@/lib/utils';
import { LayoutDashboard, Bot, FileText, BarChart3, Settings, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';

type Persona = 'CHILD' | 'STUDENT' | 'ADULT' | 'SENIOR' | 'EXPERT';
type ChatMode = 'TUTOR' | 'BUILDER' | 'MARKETING' | 'GENERAL';

export function ChatCanvas() {
  const { data: session } = useSession();
  const [splitRatio, setSplitRatio] = useState(60); // Chat pane width %
  const [rightPanelTab, setRightPanelTab] = useState<'artifacts' | 'notes' | 'progress' | 'analytics'>('artifacts');
  const [chatMode, setChatMode] = useState<ChatMode>('TUTOR');
  const [persona, setPersona] = useState<Persona>(session?.user?.persona as Persona || 'STUDENT');
  const [showPersonaSelector, setShowPersonaSelector] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const splitRef = useRef<HTMLDivElement>(null);
  const chatPaneRef = useRef<HTMLDivElement>(null);

  // Handle split resize
  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!isDragging || !splitRef.current) return;
    const containerRect = splitRef.current.parentElement?.getBoundingClientRect();
    if (!containerRect) return;
    const newRatio = ((e.clientX - containerRect.left) / containerRect.width) * 100;
    setSplitRatio(Math.max(30, Math.min(80, newRatio)));
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey) {
        switch (e.key) {
          case 'b':
            e.preventDefault();
            setRightPanelTab('artifacts');
            break;
          case 'n':
            e.preventDefault();
            setRightPanelTab('notes');
            break;
          case 'p':
            e.preventDefault();
            setRightPanelTab('progress');
            break;
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div ref={splitRef} className="flex-1 flex overflow-hidden">
      {/* Left: Chat Pane */}
      <div
        ref={chatPaneRef}
        className={cn(
          'flex flex-col transition-all duration-200',
          'border-r border-border',
          `w-[${splitRatio}%] min-w-[30%] max-w-[80%]`
        )}
      >
        <ChatPane
          mode={chatMode}
          persona={persona}
          onModeChange={setChatMode}
          onPersonaChange={setPersona}
          showPersonaSelector={showPersonaSelector}
          setShowPersonaSelector={setShowPersonaSelector}
        />
      </div>

      {/* Resize handle */}
      <div
        className={cn(
          'w-1 flex items-center justify-center cursor-col-resize select-none transition-colors',
          'hover:bg-primary/20 bg-transparent',
          isDragging && 'bg-primary/30'
        )}
        onMouseDown={handleMouseDown}
        aria-label="Resize chat panel"
        role="separator"
        tabIndex={0}
      >
        <div className="h-8 w-px bg-border" />
        <ChevronLeft className="h-4 w-4 text-muted-foreground/50" />
        <ChevronRight className="h-4 w-4 text-muted-foreground/50" />
      </div>

      {/* Right: Artifact/Notes/Progress Panel */}
      <div className={cn(
        'flex flex-col transition-all duration-200',
        'border-l border-border',
        `w-[${100 - splitRatio}%] min-w-[20%] max-w-[70%]`
      )}>
        {/* Tab bar */}
        <div className="flex border-b border-border bg-background/50">
          {[
            { id: 'artifacts', label: 'Artifacts', icon: FileText, shortcut: '⌘B' },
            { id: 'notes', label: 'Notes', icon: Bot, shortcut: '⌘N' },
            { id: 'progress', label: 'Progress', icon: BarChart3, shortcut: '⌘P' },
            { id: 'analytics', label: 'Analytics', icon: BarChart3, shortcut: '' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setRightPanelTab(tab.id as any)}
              className={cn(
                'flex items-center gap-2 px-4 py-2 text-sm font-medium transition-colors',
                'border-b-2 border-transparent hover:bg-accent',
                rightPanelTab === tab.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground'
              )}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
              {tab.shortcut && <span className="text-xs text-muted-foreground ml-auto">{tab.shortcut}</span>}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-hidden">
          {rightPanelTab === 'artifacts' && <ArtifactPane />}
          {rightPanelTab === 'notes' && <NotesPane />}
          {rightPanelTab === 'progress' && <ProgressPane />}
          {rightPanelTab === 'analytics' && <AnalyticsPane />}
        </div>
      </div>
    </div>
  );
}

// Placeholder components for right panel tabs
function ArtifactPane() {
  return (
    <div className="flex-1 flex flex-col p-4 overflow-auto">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Artifacts</h2>
        <button className="text-sm text-primary hover:underline">New Artifact</button>
      </div>
      <div className="space-y-3">
        {[
          { type: 'zip', title: 'Project Bundle', size: '2.4 MB', time: '2 hours ago' },
          { type: 'docx', title: 'Technical Spec', size: '156 KB', time: 'Yesterday' },
          { type: 'pdf', title: 'Architecture Diagram', size: '892 KB', time: '3 days ago' },
          { type: 'pptx', title: 'Pitch Deck', size: '4.1 MB', time: 'Last week' },
        ].map((artifact, i) => (
          <div key={i} className="flex items-center gap-3 p-3 bg-card rounded-lg border border-border">
            <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
              <span className="text-primary font-bold text-sm">{artifact.type.toUpperCase()}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium truncate">{artifact.title}</p>
              <p className="text-sm text-muted-foreground">{artifact.size} • {artifact.time}</p>
            </div>
            <button className="p-2 hover:bg-accent rounded">⋮</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function NotesPane() {
  return (
    <div className="flex-1 flex flex-col p-4 overflow-auto">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Notes</h2>
        <button className="text-sm text-primary hover:underline">New Note</button>
      </div>
      <div className="space-y-3">
        {[
          { title: 'Physics: Mechanics Notes', tags: ['physics', 'mechanics'], updated: '2 hours ago' },
          { title: 'JEE Study Plan', tags: ['jee', 'study-plan'], updated: 'Yesterday' },
          { title: 'Project Ideas', tags: ['builder', 'ideas'], updated: '3 days ago' },
        ].map((note, i) => (
          <div key={i} className="p-3 bg-card rounded-lg border border-border">
            <p className="font-medium truncate">{note.title}</p>
            <div className="flex items-center gap-2 mt-2">
              {note.tags.map((tag, j) => (
                <span key={j} className="text-xs px-2 py-1 bg-primary/10 text-primary rounded-full">{tag}</span>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-2">{note.updated}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProgressPane() {
  return (
    <div className="flex-1 p-4 overflow-auto">
      <h2 className="text-lg font-semibold mb-4">Learning Progress</h2>
      <div className="space-y-4">
        <div>
          <div className="flex justify-between text-sm mb-2">
            <span>Physics - Mechanics</span>
            <span className="font-medium">73%</span>
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-primary rounded-full" style={{ width: '73%' }} />
          </div>
        </div>
        <div>
          <div className="flex justify-between text-sm mb-2">
            <span>Mathematics - Calculus</span>
            <span className="font-medium">45%</span>
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-primary rounded-full" style={{ width: '45%' }} />
          </div>
        </div>
        <div>
          <div className="flex justify-between text-sm mb-2">
            <span>Chemistry - Organic</span>
            <span className="font-medium">62%</span>
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-primary rounded-full" style={{ width: '62%' }} />
          </div>
        </div>
      </div>
    </div>
  );
}

function AnalyticsPane() {
  return (
    <div className="flex-1 p-4 overflow-auto">
      <h2 className="text-lg font-semibold mb-4">Analytics</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="p-4 bg-card rounded-lg border border-border">
          <p className="text-sm text-muted-foreground">Messages this week</p>
          <p className="text-3xl font-bold">247</p>
        </div>
        <div className="p-4 bg-card rounded-lg border border-border">
          <p className="text-sm text-muted-foreground">Artifacts created</p>
          <p className="text-3xl font-bold">12</p>
        </div>
        <div className="p-4 bg-card rounded-lg border border-border">
          <p className="text-sm text-muted-foreground">Study time</p>
          <p className="text-3xl font-bold">14h 32m</p>
        </div>
        <div className="p-4 bg-card rounded-lg border border-border">
          <p className="text-sm text-muted-foreground">Quiz battles won</p>
          <p className="text-3xl font-bold">8</p>
        </div>
      </div>
    </div>
  );
}