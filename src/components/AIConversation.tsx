"use client";

import { useLiveAPI } from "@/lib/LiveAPIContext";
import { useEffect, useRef, useCallback } from "react";
import { Bot, User } from "lucide-react";

export default function AIConversation() {
    const { transcripts, interimTranscript, isConnected } = useLiveAPI();
    const containerRef = useRef<HTMLDivElement>(null);
    const autoScrollEnabled = useRef(true);
    const programmaticScrollRef = useRef(false);
    const resumeTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    useEffect(() => {
        if (!isConnected) {
            if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
        } else {
            autoScrollEnabled.current = true;
            if (containerRef.current) {
                setTimeout(() => {
                    programmaticScrollRef.current = true;
                    if (containerRef.current) containerRef.current.scrollTop = containerRef.current.scrollHeight;
                    setTimeout(() => { programmaticScrollRef.current = false; }, 50);
                }, 100);
            }
        }
    }, [isConnected]);

    // Detect if user is intentionally scrolled up from the bottom
    const handleScroll = useCallback(() => {
        if (programmaticScrollRef.current) return; // Ignore programmatic scrolls

        const el = containerRef.current;
        if (!el) return;

        // At bottom if within 100px
        const threshold = 100;
        const isBottom = el.scrollHeight - Math.ceil(el.scrollTop) - el.clientHeight <= threshold;

        autoScrollEnabled.current = isBottom;

        // Manage auto-resume timeout
        if (resumeTimeoutRef.current) {
            clearTimeout(resumeTimeoutRef.current);
        }

        if (!isBottom && isConnected) {
            // User scrolled up. Wait 5s of no scrolling before resuming tracking.
            resumeTimeoutRef.current = setTimeout(() => {
                autoScrollEnabled.current = true;
                // Force a scroll to bottom visually
                if (containerRef.current) {
                    programmaticScrollRef.current = true;
                    containerRef.current.scrollTop = containerRef.current.scrollHeight;
                    setTimeout(() => { programmaticScrollRef.current = false; }, 50);
                }
            }, 5000);
        }
    }, [isConnected]);

    // Auto-scroll when new messages arrive
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;

        if (autoScrollEnabled.current) {
            // Use setTimeout to allow React to render the DOM changes first
            const timeoutId = setTimeout(() => {
                programmaticScrollRef.current = true;
                el.scrollTop = el.scrollHeight;

                // Release the lock after the scroll event has likely fired
                setTimeout(() => {
                    programmaticScrollRef.current = false;
                }, 50);
            }, 50);

            return () => clearTimeout(timeoutId);
        }
    }, [transcripts]);

    return (
        <div className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col" style={{ maxHeight: "400px" }}>
            {/* Header */}
            <div className="sticky top-0 bg-white dark:bg-slate-900 z-10 px-5 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Live Conversation</h3>
            </div>

            {/* Messages — this is the scroll container */}
            <div
                ref={containerRef}
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto px-4 py-3 space-y-3"
            >
                {transcripts.length === 0 && !interimTranscript ? (
                    <p className="text-slate-400 dark:text-slate-500 text-sm italic text-center py-8">
                        No conversation yet. Click &apos;Start Debrief&apos; to begin.
                    </p>
                ) : (
                    <>
                        {transcripts.map((msg, index) => {
                            const isUser = msg.sender === "user";
                            const isLast = index === transcripts.length - 1;
                            const displayText = isUser && isLast ? `${msg.text}${interimTranscript}` : msg.text;

                            // Show name label when sender changes
                            const prevMsg = index > 0 ? transcripts[index - 1] : null;
                            const showName = !prevMsg || prevMsg.sender !== msg.sender;

                            return (
                                <div key={index} className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
                                    {showName && (
                                        <div className={`flex items-center gap-1.5 mb-1 ${isUser ? "flex-row-reverse" : ""}`}>
                                            {isUser ? (
                                                <User className="w-3.5 h-3.5 text-blue-500" />
                                            ) : (
                                                <Bot className="w-3.5 h-3.5 text-emerald-500" />
                                            )}
                                            <span className={`text-[11px] font-semibold ${isUser ? "text-blue-600" : "text-emerald-600"}`}>
                                                {isUser ? "Doctor" : "AI Copilot"}
                                            </span>
                                        </div>
                                    )}
                                    <div
                                        className={`max-w-[85%] px-3.5 py-2 text-sm leading-relaxed ${isUser
                                            ? "bg-blue-500 text-white rounded-2xl rounded-tr-md"
                                            : "bg-slate-100 dark:bg-slate-800/50 text-slate-800 dark:text-slate-100 rounded-2xl rounded-tl-md"
                                            }`}
                                    >
                                        {displayText.replace(/<ctrl\d+>/gi, "").replace(/<[^>]*ctrl[^>]*>/gi, "")}
                                    </div>
                                </div>
                            );
                        })}

                        {transcripts.length === 0 && interimTranscript && (
                            <div className="flex flex-col items-end">
                                <div className="max-w-[85%] px-3.5 py-2 text-sm leading-relaxed bg-blue-500 text-white rounded-2xl rounded-tr-md">
                                    {interimTranscript.replace(/<ctrl\d+>/gi, "").replace(/<[^>]*ctrl[^>]*>/gi, "")}
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
