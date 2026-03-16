"use client";

import { LiveAPIProvider, useLiveAPI } from "@/lib/LiveAPIContext";
import PatientPanel from "@/components/PatientPanel";
import VoiceRecorder from "@/components/VoiceRecorder";
import AIConversation from "@/components/AIConversation";
import SOAPViewer from "@/components/SOAPViewer";
import DocumentUpload from "@/components/DocumentUpload";
import ThemeToggle from "@/components/ThemeToggle";
import { useCallback, useEffect, useRef } from "react";

function MainContent() {
  const { transcripts, isConnected } = useLiveAPI();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const autoScrollEnabled = useRef(true);
  const programmaticScrollRef = useRef(false);
  const resumeTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!isConnected) {
      if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
    } else {
      autoScrollEnabled.current = true;
      if (scrollContainerRef.current) {
        setTimeout(() => {
          programmaticScrollRef.current = true;
          if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
          setTimeout(() => { programmaticScrollRef.current = false; }, 50);
        }, 100);
      }
    }
  }, [isConnected]);

  const handleScroll = useCallback(() => {
    if (programmaticScrollRef.current) return;

    const el = scrollContainerRef.current;
    if (!el) return;

    const threshold = 150;
    const isBottom = el.scrollHeight - Math.ceil(el.scrollTop) - el.clientHeight <= threshold;

    autoScrollEnabled.current = isBottom;

    if (resumeTimeoutRef.current) {
      clearTimeout(resumeTimeoutRef.current);
    }

    if (!isBottom && isConnected) {
      resumeTimeoutRef.current = setTimeout(() => {
        autoScrollEnabled.current = true;
        if (scrollContainerRef.current) {
          programmaticScrollRef.current = true;
          scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
          setTimeout(() => { programmaticScrollRef.current = false; }, 50);
        }
      }, 5000);
    }
  }, [isConnected]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    if (autoScrollEnabled.current) {
      const timeoutId = setTimeout(() => {
        programmaticScrollRef.current = true;
        el.scrollTop = el.scrollHeight;
        setTimeout(() => { programmaticScrollRef.current = false; }, 50);
      }, 50);
      return () => clearTimeout(timeoutId);
    }
  }, [transcripts]);

  return (
    <main className="flex flex-col lg:flex-row h-screen w-full bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-50 overflow-hidden">
      {/* Left Column: Context, Controls, Transcripts */}
      <section className="w-full lg:w-1/2 flex flex-col border-r border-slate-200 dark:border-slate-700 h-1/2 lg:h-full">
        <header className="p-6 border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex justify-between items-start flex-shrink-0 z-10">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Clinical Documentation Copilot</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">Hackathon MVP - Live Agent Edition</p>
          </div>
          <ThemeToggle />
        </header>

        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto p-6 space-y-6"
        >
          <PatientPanel />
          <DocumentUpload />
          <VoiceRecorder />
          <AIConversation />
        </div>
      </section>

      {/* Right Column: Dynamic SOAP Note Output */}
      <section className="w-full lg:w-1/2 bg-white dark:bg-slate-900 flex flex-col h-1/2 lg:h-full border-t lg:border-t-0 border-slate-200 dark:border-slate-700">
        <header className="p-6 border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/50 flex justify-between items-center flex-shrink-0 z-10">
          <h2 className="text-xl font-semibold text-slate-800 dark:text-slate-100">Generated SOAP Note</h2>
        </header>

        <div className="flex-1 overflow-y-auto p-6">
          <SOAPViewer />
        </div>
      </section>
    </main>
  );
}

export default function Home() {
  return (
    <LiveAPIProvider>
      <MainContent />
    </LiveAPIProvider>
  );
}
