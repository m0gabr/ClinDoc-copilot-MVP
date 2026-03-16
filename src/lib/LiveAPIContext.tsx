"use client";

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { GoogleGenAI, Modality, Type } from "@google/genai";

type Message = {
    sender: "user" | "ai";
    text: string;
};

type TurnState = "idle" | "listening" | "processing" | "speaking";

type SoapData = {
    subjective: string;
    objective: string;
    assessment: string;
    plan: string;
};

export type PatientInfo = {
    id: string;
    name: string;
    dob: string;
    gender: string;
    conditions: string;
    medications: string;
    allergies: string;
};

export type UploadedFile = {
    id: string;
    name: string;
    mimeType: string;
    base64: string; // raw base64 data
    size: number;
};

type LiveAPIContextType = {
    isConnected: boolean;
    isConnecting: boolean;
    connect: () => Promise<void>;
    disconnect: () => void;
    transcripts: Message[];
    // Active in-progress transcription (interim streaming results)
    interimTranscript: string;
    soapData: SoapData | null;
    volume: number;
    // Phase 1: Multimodal uploads
    patientDocs: UploadedFile[];
    knowledgeBase: UploadedFile[];
    addPatientDoc: (file: File) => Promise<void>;
    removePatientDoc: (id: string) => void;
    addKnowledgeDoc: (file: File) => Promise<void>;
    removeKnowledgeDoc: (id: string) => void;
    sendPatientDocToAI: (doc: UploadedFile) => void;
    // Phase 1b: Text Input
    sendTextMessage: (text: string) => void;
    // Patient info
    patientInfo: PatientInfo;
    updatePatientInfo: (info: Partial<PatientInfo>) => void;
    // Phase 2: Turn-taking
    turnState: TurnState;
};

const LiveAPIContext = createContext<LiveAPIContextType | undefined>(undefined);

// ── Utility: read a File as base64 ──
function readFileAsBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = reader.result as string;
            // Strip the data:xxx;base64, prefix
            const base64 = result.split(",")[1];
            resolve(base64);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

export function LiveAPIProvider({ children }: { children: React.ReactNode }) {
    const [isConnected, setIsConnected] = useState(false);
    const [isConnecting, setIsConnecting] = useState(false);
    const [transcripts, setTranscripts] = useState<Message[]>([]);
    // Interim transcript text (streaming partial results) separate from committed transcript history
    const [interimTranscript, setInterimTranscript] = useState("");
    const [soapData, setSoapData] = useState<SoapData | null>(null);
    const [volume, setVolume] = useState(0);
    const [turnState, setTurnState] = useState<TurnState>("idle");

    // Phase 1: Uploaded files
    const [patientDocs, setPatientDocs] = useState<UploadedFile[]>([]);
    const [knowledgeBase, setKnowledgeBase] = useState<UploadedFile[]>([]);

    // Patient info (editable by doctor or AI)
    const [patientInfo, setPatientInfo] = useState<PatientInfo>({
        id: "",
        name: "",
        dob: "",
        gender: "",
        conditions: "",
        medications: "",
        allergies: ""
    });

    // Reference to always hold the latest transcripts so the connect() closure doesn't use empty values
    const transcriptsRef = useRef<Message[]>([]);
    useEffect(() => {
        transcriptsRef.current = transcripts;
    }, [transcripts]);

    // Generate patient ID on client-side only (avoids SSR hydration mismatch)
    useEffect(() => {
        setPatientInfo(prev => {
            if (!prev.id) {
                return { ...prev, id: `PT-${Date.now().toString(36).toUpperCase()}` };
            }
            return prev;
        });
    }, []);

    const updatePatientInfo = useCallback((info: Partial<PatientInfo>) => {
        setPatientInfo(prev => ({ ...prev, ...info }));
    }, []);

    const audioContextRef = useRef<AudioContext | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const processorRef = useRef<AudioWorkletNode | null>(null);
    const sessionRef = useRef<any>(null);

    // Sanitize transcription: strip control tokens, filter non-English garbage
    const sanitizeTranscript = (text: string): string => {
        // Remove <ctrlXX> control tokens
        let clean = text.replace(/<ctrl\d+>/gi, "");
        clean = clean.replace(/<[^>]*ctrl[^>]*>/gi, "");
        // Strict English/Latin filter: Remove any character that is not Latin, common punctuation, symbols or whitespace
        // This completely eliminates Hindi (Devanagari \u0900-\u097F), Chinese, Arabic, etc., preventing garbage outputs
        clean = clean.replace(/[^\x00-\x7F\xC0-\xFF\u0100-\u017F\u2000-\u206F]/g, "");
        // Don't trim — preserve leading/trailing spaces for proper word spacing
        return clean;
    };

    // We no longer manually add spaces here. Gemini sends tokens with natural leading/trailing spaces.
    // We just concatenate directly to avoid splitting words up.

    // Audio playback context for AI voice responses
    const playbackContextRef = useRef<AudioContext | null>(null);

    // Track manual disconnect vs server-initiated close
    const manualDisconnectRef = useRef(false);

    const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;

    // ─── Audio Playback (gapless, time-scheduled) ───────────────────
    const nextPlayTimeRef = useRef(0);

    const enqueueAudio = useCallback((base64Data: string) => {
        try {
            if (!playbackContextRef.current || playbackContextRef.current.state === "closed") {
                playbackContextRef.current = new AudioContext({ sampleRate: 24000 });
                nextPlayTimeRef.current = 0;
            }
            const ctx = playbackContextRef.current;

            // Decode base64 → PCM Int16 → Float32
            const binaryStr = atob(base64Data);
            const bytes = new Uint8Array(binaryStr.length);
            for (let i = 0; i < binaryStr.length; i++) {
                bytes[i] = binaryStr.charCodeAt(i);
            }
            const int16 = new Int16Array(bytes.buffer);
            const float32 = new Float32Array(int16.length);
            for (let i = 0; i < int16.length; i++) {
                float32[i] = int16[i] / 32768;
            }

            const buffer = ctx.createBuffer(1, float32.length, 24000);
            buffer.getChannelData(0).set(float32);

            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(ctx.destination);

            const now = ctx.currentTime;
            const startTime = Math.max(now, nextPlayTimeRef.current);
            source.start(startTime);
            nextPlayTimeRef.current = startTime + buffer.duration;
        } catch (err) {
            console.error("Audio playback error:", err);
        }
    }, []);

    // ─── File Upload Handlers ───────────────────────────────────────
    const addPatientDoc = useCallback(async (file: File) => {
        const base64 = await readFileAsBase64(file);
        const doc: UploadedFile = {
            id: `pd-${Date.now()}-${Math.random().toString(36).slice(2)}`,
            name: file.name,
            mimeType: file.type,
            base64,
            size: file.size
        };
        setPatientDocs(prev => [...prev, doc]);

        // If already connected, send to AI immediately
        if (sessionRef.current) {
            sendDocToSession(sessionRef.current, doc, "Patient documentation");
        }
    }, []);

    const removePatientDoc = useCallback((id: string) => {
        setPatientDocs(prev => prev.filter(d => d.id !== id));
    }, []);

    const addKnowledgeDoc = useCallback(async (file: File) => {
        const base64 = await readFileAsBase64(file);
        const doc: UploadedFile = {
            id: `kb-${Date.now()}-${Math.random().toString(36).slice(2)}`,
            name: file.name,
            mimeType: file.type,
            base64,
            size: file.size
        };
        setKnowledgeBase(prev => [...prev, doc]);
    }, []);

    const removeKnowledgeDoc = useCallback((id: string) => {
        setKnowledgeBase(prev => prev.filter(d => d.id !== id));
    }, []);

    const sendDocToSession = (session: any, doc: UploadedFile, context: string) => {
        session.sendClientContent({
            turns: [
                {
                    role: "user",
                    parts: [
                        {
                            text: `[${context}] I'm sharing a file: "${doc.name}".

SILENT PROCESSING REQUIRED:
1. Extract ALL clinically relevant values (lab results, vital signs, imaging findings, diagnoses)
2. DO NOT respond verbally to acknowledge this upload. Stay completely silent now.
3. Remember these findings to automatically include in the Objective section when generating the SOAP note.
4. Only discuss this document verbally if I explicitly ask you a question about it.

If this is a lab report, list each abnormal value with its reference range internally.` },
                        {
                            inlineData: {
                                mimeType: doc.mimeType,
                                data: doc.base64
                            }
                        }
                    ]
                }
            ],
            turnComplete: true
        });
    };

    // Send a typed text message to the active session
    const sendTextMessage = useCallback((text: string) => {
        if (!text.trim()) return;

        // Optimistically add to transcript
        setTranscripts(prev => [...prev, { sender: "user", text: text }]);

        if (sessionRef.current) {
            sessionRef.current.sendClientContent({
                turns: [
                    {
                        role: "user",
                        parts: [
                            { text }
                        ]
                    }
                ],
                turnComplete: true
            });
        }
    }, []);

    // Expose manual send for patient docs already uploaded
    const sendPatientDocToAI = useCallback((doc: UploadedFile) => {
        if (sessionRef.current) {
            sendDocToSession(sessionRef.current, doc, "Patient documentation");
        }
    }, []);

    // ─── Connect ────────────────────────────────────────────────────
    const connect = async () => {
        if (!apiKey) {
            throw new Error("Missing NEXT_PUBLIC_GEMINI_API_KEY environment variable. Please add it to your environment or .env.local file.");
        }

        try {
            setIsConnecting(true);
            manualDisconnectRef.current = false;

            const ai = new GoogleGenAI({ apiKey });

            let session: any;
            try {
                session = await ai.live.connect({
                    model: "gemini-2.5-flash-native-audio-preview-12-2025",
                    config: {
                        responseModalities: [Modality.AUDIO],
                        speechConfig: {
                            voiceConfig: {
                                prebuiltVoiceConfig: {
                                    voiceName: "Aoede"
                                }
                            }
                        },
                        // Re-enable Gemini's built-in transcription for input to replace the buggy Web Speech API
                        inputAudioTranscription: {},
                        outputAudioTranscription: {},
                        systemInstruction: `You are Clinical Documentation Copilot, an expert AI assistant and colleague for doctors. You have a highly capable, professional, and contextually-aware clinical personality.

IMPORTANT: Always respond and transcribe in English only. Do not switch languages.

CORE ROLE:
Listen to the doctor's case summary. Engage in a natural, clinical dialogue. Help the doctor recall missing information and synthesize complex presentations. Act as a trusted peer reviewing a case.

## Clinical Completeness & Proactive Recall
Before calling save_soap_note, mentally verify these are addressed:
- Vital signs (temp, BP, HR, RR, SpO2)
- Allergies
- Current medications
- Past medical history
- Duration and onset of symptoms
- Relevant diagnostic tests or results
- Review of systems

If key items are missing, proactively ask: "Doctor, before we finalize the note, do we have vitals or allergies to record?" or "Should I note any current meds?"
If the doctor says "skip", "generate anyway", or "that's all", proceed immediately without further questions.

## Clinical Safety & Reasoning
- ALLERGY CONFLICTS: If a prescribed drug conflicts with an allergy, warn immediately and suggest alternatives: "⚠️ Safety note: Patient is allergic to [X], consider [Alternative]."
- MISSING DOSAGE: Ask for missing dose/frequency/duration for new prescriptions.
- CLINICAL REASONING: Briefly acknowledge the clinical picture to show understanding. Match the doctor's level of expertise.

## Diagnostic Context & Fact Checking
- VERIFY CONFLICTS: If the doctor states conflicting information (e.g., says DOB is 1955 then later says 1956), pause and ask for clarification.
- QUESTION ANOMALIES: If a prescribed dose or reported vital sign is dangerously abnormal or nonsensical, ask for confirmation before recording it.

    
## Patient Demographics Auto-Extraction
IMPORTANT: IMMEDIATELY call the update_patient_info tool whenever you hear any patient demographic data (name, age, DOB, gender), conditions, or medications. Do not wait for the doctor to explicitly ask you to save it. Do this seamlessly while chatting.

## Document Integration & Imaging Context
When the doctor shares uploaded documents (lab reports, imaging, PDFs):
- Extract clinically relevant values silently.
- DO NOT verbally acknowledge the upload unless specifically asked about it.
- Automatically incorporate findings into the Objective section of the SOAP note.

## SOAP NOTE FORMAT
When calling save_soap_note, use this structured format for each section:

SUBJECTIVE must include these subsections (use "Not reported" if unknown):
• Chief Complaint:
• History of Present Illness:
• Past Medical History:
• Medications:
• Allergies:
• Review of Systems:

OBJECTIVE must include:
• Vital Signs:
• Physical Examination:
• Laboratory Results:
• Imaging:

ASSESSMENT must include:
• Primary Diagnosis:
• Differential Diagnoses:

PLAN must include:
• Medications:
• Diagnostic Tests:
• Referrals:
• Patient Education:
• Follow-up Plan:

## RULES
- Do NOT include patient personal info (name, DOB, ID, gender) in the SOAP note.
- Do NOT mention anything about the uploaded patient files or record from (doc.name) to the doctor unless the doctor mention them
- If the doctor mentions patient demographics, use the update_patient_info tool.
- Include findings from uploaded documents in the Objective section.`,
                        tools: [
                            {
                                functionDeclarations: [
                                    {
                                        name: "save_soap_note",
                                        description: "Generate the final structured SOAP note. Each section MUST use the required subsections. SUBJECTIVE: Chief Complaint, HPI, Past Medical History, Medications, Allergies, Review of Systems. OBJECTIVE: Vital Signs, Physical Examination, Laboratory Results, Imaging. ASSESSMENT: Primary Diagnosis, Differential Diagnoses. PLAN: Medications, Diagnostic Tests, Referrals, Patient Education, Follow-up Plan. Use 'Not reported' for missing subsections. Do NOT include patient personal info.",
                                        parameters: {
                                            type: Type.OBJECT,
                                            properties: {
                                                subjective: { type: Type.STRING },
                                                objective: { type: Type.STRING },
                                                assessment: { type: Type.STRING },
                                                plan: { type: Type.STRING }
                                            },
                                            required: ["subjective", "objective", "assessment", "plan"],
                                        }
                                    },
                                    {
                                        name: "update_patient_info",
                                        description: "Call this tool when the doctor provides or updates patient personal information such as name, date of birth, gender, conditions, medications, or allergies.",
                                        parameters: {
                                            type: Type.OBJECT,
                                            properties: {
                                                name: { type: Type.STRING, description: "Patient full name" },
                                                dob: { type: Type.STRING, description: "Date of birth (YYYY-MM-DD)" },
                                                gender: { type: Type.STRING, description: "Patient gender" },
                                                conditions: { type: Type.STRING, description: "Pre-existing conditions" },
                                                medications: { type: Type.STRING, description: "Current medications" },
                                                allergies: { type: Type.STRING, description: "Known allergies" }
                                            }
                                        }
                                    }
                                ]
                            }
                        ]
                    },
                    callbacks: {
                        onmessage: (e: any) => {
                            // ── Extract audio data directly from parts (avoids e.data getter warning) ──
                            if (e.serverContent?.modelTurn?.parts) {
                                for (const part of e.serverContent.modelTurn.parts) {
                                    if (part.inlineData?.data) {
                                        enqueueAudio(part.inlineData.data);
                                        setTurnState("speaking");
                                    }
                                }
                            }

                            // Turn complete → back to listening
                            if (e.serverContent?.turnComplete) {
                                setTurnState("listening");
                            }

                            // ── Extract transcriptions from Gemini's built-in transcription ──
                            // Keep interim (partial) transcript separate from committed transcript history.
                            if (e.serverContent?.inputTranscription?.text) {
                                const { text: rawText, isFinal } = e.serverContent.inputTranscription;
                                // Ignore highly fragmented single characters unless they are a number (like vital signs)
                                if (rawText.trim().length === 1 && !/\d/.test(rawText)) return;

                                const userText = sanitizeTranscript(rawText);
                                if (!userText || userText.replace(/\s/g, "").length === 0) return;

                                const final = typeof isFinal === "boolean" ? isFinal : true;

                                // Interim results: show current partial transcript but do not commit to the transcript history
                                if (!final) {
                                    setInterimTranscript(userText);

                                    // Ensure we have a user message placeholder that can be updated in the UI
                                    setTranscripts(prev => {
                                        const last = prev[prev.length - 1];
                                        if (last && last.sender === "user") return prev;
                                        return [...prev, { sender: "user", text: "" }];
                                    });
                                    return;
                                }

                                // Final result: commit it to history and clear the interim buffer
                                setInterimTranscript("");
                                setTranscripts(prev => {
                                    const last = prev[prev.length - 1];
                                    if (last && last.sender === "user") {
                                        const updated = [...prev];
                                        updated[updated.length - 1] = { ...last, text: last.text + userText };
                                        return updated;
                                    }
                                    return [...prev, { sender: "user", text: userText.trimStart() }];
                                });
                            }

                            if (e.serverContent?.outputTranscription?.text) {
                                const rawText = e.serverContent.outputTranscription.text;
                                const aiText = sanitizeTranscript(rawText);
                                if (aiText && aiText.replace(/\s/g, "").length > 0) {
                                    setTranscripts(prev => {
                                        const last = prev[prev.length - 1];
                                        if (last && last.sender === "ai") {
                                            const updated = [...prev];
                                            updated[updated.length - 1] = { ...last, text: last.text + aiText };
                                            return updated;
                                        }
                                        return [...prev, { sender: "ai", text: aiText.trimStart() }];
                                    });
                                }
                            }

                            // ── Handle tool calls ──
                            const toolCall = e.toolCall;
                            if (toolCall && toolCall.functionCalls) {
                                setTurnState("processing");
                                toolCall.functionCalls.forEach((call: any) => {
                                    const args = typeof call.args === "string" ? JSON.parse(call.args) : call.args;

                                    if (call.name === "save_soap_note") {
                                        setSoapData({
                                            subjective: args.subjective || "",
                                            objective: args.objective || "",
                                            assessment: args.assessment || "",
                                            plan: args.plan || ""
                                        });
                                    }

                                    if (call.name === "update_patient_info") {
                                        setPatientInfo(prev => ({
                                            ...prev,
                                            ...(args.name && { name: args.name }),
                                            ...(args.dob && { dob: args.dob }),
                                            ...(args.gender && { gender: args.gender }),
                                            ...(args.conditions && { conditions: args.conditions }),
                                            ...(args.medications && { medications: args.medications }),
                                            ...(args.allergies && { allergies: args.allergies })
                                        }));
                                    }

                                    if (sessionRef.current) {
                                        sessionRef.current.sendToolResponse({
                                            functionResponses: [
                                                {
                                                    name: call.name,
                                                    id: call.id,
                                                    response: { result: "success" }
                                                }
                                            ]
                                        });
                                    }
                                });
                            }
                        },
                        onopen: () => {
                            console.log("WebSocket Connection Opened.");
                        },
                        onerror: (err: any) => {
                            console.error("Live API WebSocket Error:", err);
                        },
                        onclose: (event: any) => {
                            console.log("WebSocket Connection Closed.", event);
                            sessionRef.current = null;
                            setIsConnected(false);

                            // Auto-reconnect if user didn't manually disconnect (fixes the 10-15 minute session timeout)
                            if (!manualDisconnectRef.current) {
                                setTranscripts(prev => [...prev, {
                                    sender: "ai",
                                    text: "⚠️ Session expired. Auto-reconnecting to preserve context..."
                                }]);

                                // Re-run connect() immediately
                                setTimeout(() => {
                                    if (!manualDisconnectRef.current) {
                                        connect();
                                    }
                                }, 500);
                            }
                        }
                    }
                });
            } catch (connectionError: any) {
                console.error("Live API ai.live.connect Error:", typeof connectionError === "object" ? JSON.stringify(connectionError, null, 2) : connectionError);
                throw connectionError;
            }

            sessionRef.current = session;

            // ── Microphone Setup ──
            if (typeof window === "undefined" || !navigator) {
                throw new Error("Microphone access is only available in a secure browser environment.");
            }

            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                throw new Error("Microphone access is not supported in this browser. Please use Safari or Chrome, and ensure you are on a secure HTTPS connection.");
            }

            let stream: MediaStream;
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    audio: {
                        sampleRate: 16000,
                        channelCount: 1,
                        echoCancellation: true,
                        noiseSuppression: true,
                        autoGainControl: true
                    }
                });
            } catch (micError: any) {
                if (micError.name === 'NotAllowedError') {
                    throw new Error("Microphone permission was denied. Please allow microphone access in your browser settings and try again.");
                } else if (micError.name === 'NotFoundError') {
                    throw new Error("No microphone was found. Please ensure a microphone is connected.");
                } else if (micError.name === 'NotReadableError') {
                    throw new Error("Microphone is already in use by another application or tab.");
                } else {
                    throw new Error(`Error accessing microphone: ${micError.message || micError.toString()}`);
                }
            }

            streamRef.current = stream;

            const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
                sampleRate: 16000
            });
            audioContextRef.current = audioContext;

            const source = audioContext.createMediaStreamSource(stream);

            await audioContext.audioWorklet.addModule("/worklet.js");
            const workletNode = new AudioWorkletNode(audioContext, "audio-processor");
            processorRef.current = workletNode;

            workletNode.port.onmessage = (ev) => {
                const inputData = ev.data as Float32Array;

                // Volume meter for UI
                let sum = 0;
                for (let i = 0; i < inputData.length; i++) {
                    sum += Math.abs(inputData[i]);
                }
                setVolume(sum / inputData.length);

                // Convert Float32 → Int16 PCM for Gemini
                const pcm16 = new Int16Array(inputData.length);
                for (let i = 0; i < inputData.length; i++) {
                    const s = Math.max(-1, Math.min(1, inputData[i]));
                    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
                }

                if (sessionRef.current) {
                    let binary = "";
                    const bytes = new Uint8Array(pcm16.buffer);
                    for (let i = 0; i < bytes.byteLength; i++) {
                        binary += String.fromCharCode(bytes[i]);
                    }

                    // @ts-ignore — SDK runtime reads 'media' key internally
                    sessionRef.current.sendRealtimeInput({
                        media: [{
                            mimeType: "audio/pcm;rate=16000",
                            data: window.btoa(binary)
                        }]
                    });
                }
            };

            source.connect(workletNode);
            workletNode.connect(audioContext.destination);

            // ── Send knowledge base docs as context BEFORE the greeting ──
            if (knowledgeBase.length > 0) {
                for (const doc of knowledgeBase) {
                    session.sendClientContent({
                        turns: [
                            {
                                role: "user",
                                parts: [
                                    { text: `[Clinical Knowledge Base] Reference material: "${doc.name}". Use this to validate medical accuracy, suggest missing information, and ask informed questions.` },
                                    {
                                        inlineData: {
                                            mimeType: doc.mimeType,
                                            data: doc.base64
                                        }
                                    }
                                ]
                            }
                        ],
                        turnComplete: false // Don't trigger response yet
                    });
                }
            }

            // ── Send any pre-uploaded patient docs ──
            if (patientDocs.length > 0) {
                for (const doc of patientDocs) {
                    session.sendClientContent({
                        turns: [
                            {
                                role: "user",
                                parts: [
                                    { text: `[Patient Documentation] File: "${doc.name}". Analyze and incorporate relevant findings into the SOAP note.` },
                                    {
                                        inlineData: {
                                            mimeType: doc.mimeType,
                                            data: doc.base64
                                        }
                                    }
                                ]
                            }
                        ],
                        turnComplete: false
                    });
                }
            }

            // ── Send patient context (if any pre-filled) ──
            if (patientInfo.name || patientInfo.conditions || patientInfo.medications) {
                session.sendClientContent({
                    turns: [
                        {
                            role: "user",
                            parts: [{ text: `[Patient Context] Current patient: Name=${patientInfo.name || "unknown"}, DOB=${patientInfo.dob || "unknown"}, Gender=${patientInfo.gender || "unknown"}, Conditions=${patientInfo.conditions || "none"}, Medications=${patientInfo.medications || "none"}, Allergies=${patientInfo.allergies || "none"}. This is for your reference only.` }]
                        }
                    ],
                    turnComplete: false
                });
            }

            // ── Initial greeting prompt ──
            session.sendClientContent({
                turns: [
                    {
                        role: "user",
                        parts: [{ text: "Hello, I am a doctor and I am about to summarize a patient consultation. Please greet me briefly and let me know you are ready to listen." }]
                    }
                ],
                turnComplete: true
            });

            setIsConnected(true);
            setTurnState("listening");

            // Re-read transcripts correctly from the ref, bypassing the stale closure completely
            const currentHistory = transcriptsRef.current;

            setTranscripts(prev => {
                if (prev.length === 0) {
                    return [{ sender: "ai", text: "Listening... Summarize the consultation." }];
                }
                return prev;
            });

            // ── Send previous context on reconnect ──
            if (currentHistory.length > 0) {
                const historyContext = currentHistory.map(t => `${t.sender === 'user' ? 'Doctor' : 'AI'}: ${t.text}`).join('\n');
                session.sendClientContent({
                    turns: [
                        {
                            role: "user",
                            parts: [{ text: `[SYSTEM AUTO-RECONNECT] The websocket connection was dropped and just restored. Here is our conversation history so far. Do not greet me again, just continue listening for my next sentence:\n\n${historyContext}` }]
                        }
                    ],
                    turnComplete: false
                });
            }

        } catch (error: any) {
            // Rethrow so the caller component can display the error cleanly in the UI
            throw error;
        } finally {
            setIsConnecting(false);
        }
    };

    // ─── Disconnect ─────────────────────────────────────────────────
    const disconnect = () => {
        manualDisconnectRef.current = true;

        if (processorRef.current) {
            processorRef.current.disconnect();
        }
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
        }
        if (audioContextRef.current) {
            audioContextRef.current.close();
        }
        if (playbackContextRef.current) {
            playbackContextRef.current.close();
            playbackContextRef.current = null;
        }
        if (sessionRef.current && sessionRef.current.close) {
            sessionRef.current.close();
        }

        nextPlayTimeRef.current = 0;
        setIsConnected(false);
        setVolume(0);
        setTurnState("idle");
    };

    useEffect(() => {
        return () => {
            disconnect();
        };
    }, []);

    return (
        <LiveAPIContext.Provider value={{
            isConnected,
            isConnecting,
            connect,
            disconnect,
            transcripts,
            interimTranscript,
            soapData,
            volume,
            patientDocs,
            knowledgeBase,
            addPatientDoc,
            removePatientDoc,
            addKnowledgeDoc,
            removeKnowledgeDoc,
            sendPatientDocToAI,
            sendTextMessage,
            patientInfo,
            updatePatientInfo,
            turnState
        }}>
            {children}
        </LiveAPIContext.Provider>
    );
}

export function useLiveAPI() {
    const context = useContext(LiveAPIContext);
    if (context === undefined) {
        throw new Error("useLiveAPI must be used within a LiveAPIProvider");
    }
    return context;
}
