"use client";

import { useLiveAPI } from "@/lib/LiveAPIContext";
import { Mic, Square, Loader2, AudioLines, Send } from "lucide-react";
import { useState, KeyboardEvent } from "react";

const turnLabels: Record<string, { text: string; color: string }> = {
    idle: { text: "", color: "" },
    listening: { text: "🎤 Listening...", color: "text-blue-600" },
    speaking: { text: "🔊 AI Speaking...", color: "text-emerald-600" },
    processing: { text: "⏳ Processing...", color: "text-amber-600" },
};

export default function VoiceRecorder() {
    const { isConnected, isConnecting, connect, disconnect, volume, turnState, sendTextMessage } = useLiveAPI();
    const [error, setError] = useState<string | null>(null);
    const [textInput, setTextInput] = useState("");

    const handleToggle = async () => {
        try {
            if (isConnected) {
                disconnect();
            } else {
                await connect();
            }
            setError(null);
        } catch (err: any) {
            setError(err.message || "Failed to access microphone or connect.");
        }
    };

    const turnInfo = turnLabels[turnState] || turnLabels.idle;

    return (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700">
            <div className="flex flex-col items-center justify-center space-y-4">
                <h3 className="text-lg font-medium text-slate-800 dark:text-slate-100">Live Voice Agent</h3>

                {/* Turn state indicator */}
                {isConnected && turnInfo.text && (
                    <div className={`flex items-center gap-1.5 text-sm font-medium ${turnInfo.color}`}>
                        {turnState === "speaking" && <AudioLines className="w-4 h-4 animate-pulse" />}
                        {turnState === "listening" && <Mic className="w-4 h-4 animate-pulse" />}
                        {turnState === "processing" && <Loader2 className="w-4 h-4 animate-spin" />}
                        {turnInfo.text}
                    </div>
                )}

                {/* Dynamic visualizer representation */}
                <div className="flex justify-center items-end h-16 w-full space-x-1 overflow-hidden">
                    {isConnected &&
                        Array.from({ length: 20 }).map((_, i) => (
                            <div
                                key={i}
                                className={`w-2 rounded-t-full transition-all duration-75 ${turnState === "speaking" ? "bg-emerald-500" : "bg-blue-500"
                                    }`}
                                style={{
                                    height: `${Math.max(10, Math.random() * volume * 800)}%`,
                                    opacity: volume > 0.005 ? 0.8 : 0.2
                                }}
                            />
                        ))}
                </div>

                <button
                    onClick={handleToggle}
                    disabled={isConnecting}
                    className={`flex items-center gap-2 px-6 py-3 rounded-full text-white font-semibold transition-all shadow-md ${isConnecting ? "bg-slate-400 cursor-not-allowed" :
                        isConnected ? "bg-red-500 hover:bg-red-600 animate-pulse" : "bg-blue-600 hover:bg-blue-700"
                        }`}
                >
                    {isConnecting ? (
                        <><Loader2 className="w-5 h-5 animate-spin" /> Connecting...</>
                    ) : isConnected ? (
                        <><Square className="w-5 h-5 fill-current" /> Stop Dictation</>
                    ) : (
                        <><Mic className="w-5 h-5" /> Start Debrief</>
                    )}
                </button>

                {error && (
                    <div className="text-red-500 text-sm mt-2">{error}</div>
                )}

                <div className="w-full mt-4 flex flex-col items-center gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
                    <span className="text-xs text-slate-400 dark:text-slate-500 font-medium tracking-widest uppercase">or</span>
                    <div className="w-full flex items-center gap-2">
                        <input
                            type="text"
                            value={textInput}
                            onChange={(e) => setTextInput(e.target.value)}
                            disabled={!isConnected}
                            onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                                if (e.key === "Enter" && textInput.trim() && isConnected) {
                                    sendTextMessage(textInput);
                                    setTextInput("");
                                }
                            }}
                            placeholder={isConnected ? "Type your message here..." : "Start debriefing to type..."}
                            className="flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white focus:dark:bg-slate-900 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                        />
                        <button
                            onClick={() => {
                                if (textInput.trim() && isConnected) {
                                    sendTextMessage(textInput);
                                    setTextInput("");
                                }
                            }}
                            disabled={!textInput.trim() || !isConnected}
                            className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:dark:bg-slate-800 disabled:dark:text-slate-500 disabled:cursor-not-allowed text-white p-2.5 rounded-full transition-colors flex-shrink-0"
                            title="Send Message"
                        >
                            <Send className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
