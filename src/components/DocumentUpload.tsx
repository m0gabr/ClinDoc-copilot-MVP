"use client";

import { useLiveAPI, UploadedFile } from "@/lib/LiveAPIContext";
import { Upload, X, FileText, Image, BookOpen, Stethoscope, AlertCircle } from "lucide-react";
import { useCallback, useRef, useState } from "react";

const ACCEPTED_TYPES = [
    "image/jpeg", "image/png", "image/gif", "image/webp",
    "application/pdf"
];

const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20MB

function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function FileIcon({ mimeType }: { mimeType: string }) {
    if (mimeType.startsWith("image/")) return <Image className="w-4 h-4 text-blue-500" />;
    return <FileText className="w-4 h-4 text-amber-500" />;
}

// ─── Drop Zone ──────────────────────────────────────────────────────
function DropZone({
    label,
    hint,
    icon: Icon,
    files,
    onAdd,
    onRemove,
    accentColor = "blue",
    isOptional = false
}: {
    label: string;
    hint: string;
    icon: any;
    files: UploadedFile[];
    onAdd: (file: File) => void;
    onRemove: (id: string) => void;
    accentColor?: string;
    isOptional?: boolean;
}) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const validateAndAdd = useCallback((file: File) => {
        setError(null);
        if (!ACCEPTED_TYPES.includes(file.type)) {
            setError(`Unsupported file type: ${file.type}. Use images or PDFs.`);
            return;
        }
        if (file.size > MAX_FILE_SIZE) {
            setError(`File too large (${formatSize(file.size)}). Max 20MB.`);
            return;
        }
        onAdd(file);
    }, [onAdd]);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        Array.from(e.dataTransfer.files).forEach(validateAndAdd);
    }, [validateAndAdd]);

    const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            Array.from(e.target.files).forEach(validateAndAdd);
        }
        // Reset input so re-uploading the same file works
        if (inputRef.current) inputRef.current.value = "";
    }, [validateAndAdd]);

    const borderColor = accentColor === "blue" ? "border-blue-300" : "border-emerald-300";
    const bgDrag = accentColor === "blue" ? "bg-blue-50" : "bg-emerald-50";
    const iconColor = accentColor === "blue" ? "text-blue-500" : "text-emerald-500";

    return (
        <div className="space-y-2">
            <div className="flex items-center gap-2 mb-1">
                <Icon className={`w-4 h-4 ${iconColor}`} />
                <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200">{label}</h4>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">{hint}</p>

            {/* Drop area */}
            <div
                className={`border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-all ${isDragging ? `${borderColor} ${bgDrag}` : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:bg-slate-800"
                    }`}
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => inputRef.current?.click()}
            >
                <Upload className="w-5 h-5 text-slate-400 dark:text-slate-500 mx-auto mb-1" />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                    Drop files here or <span className="text-blue-600 font-medium">browse</span>
                </p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Images & PDFs • Max 20MB</p>
                <input
                    ref={inputRef}
                    type="file"
                    multiple
                    accept={ACCEPTED_TYPES.join(",")}
                    onChange={handleChange}
                    className="hidden"
                />
            </div>

            {error && (
                <div className="flex items-center gap-1.5 text-xs text-red-500 mt-1">
                    <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                    {error}
                </div>
            )}

            {/* File list */}
            {files.length > 0 && (
                <div className="space-y-1 mt-2">
                    {files.map((file) => (
                        <div
                            key={file.id}
                            className="flex items-center justify-between bg-slate-50 dark:bg-slate-800 rounded-md px-3 py-1.5 text-sm group"
                        >
                            <div className="flex items-center gap-2 min-w-0">
                                <FileIcon mimeType={file.mimeType} />
                                <span className="truncate text-slate-700 dark:text-slate-200 text-xs">{file.name}</span>
                                <span className="text-[10px] text-slate-400 dark:text-slate-500 flex-shrink-0">
                                    {formatSize(file.size)}
                                </span>
                            </div>
                            <button
                                onClick={(e) => { e.stopPropagation(); onRemove(file.id); }}
                                className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 hover:bg-red-100 rounded"
                                title="Remove file"
                            >
                                <X className="w-3.5 h-3.5 text-red-500" />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// ─── Main Component ─────────────────────────────────────────────────
export default function DocumentUpload() {
    const {
        patientDocs,
        knowledgeBase,
        addPatientDoc,
        removePatientDoc,
        addKnowledgeDoc,
        removeKnowledgeDoc,
    } = useLiveAPI();

    return (
        <div className="bg-white dark:bg-slate-900 p-5 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 space-y-5">
            {/* Section 1: Patient Documentation */}
            <DropZone
                label="Patient Documentation"
                hint="Upload images or PDFs related to this patient visit (lab results, X-rays, referral letters). The AI will analyze and incorporate findings into the SOAP note."
                icon={Stethoscope}
                files={patientDocs}
                onAdd={addPatientDoc}
                onRemove={removePatientDoc}
                accentColor="blue"
            />

            <hr className="border-slate-100 dark:border-slate-800" />

            {/* Section 2: Clinical Knowledge Base */}
            <DropZone
                label="Clinical Knowledge Base"
                hint="Upload specialty guidelines, protocols, or textbook excerpts. The AI will reference these when asking questions and validating medical accuracy."
                icon={BookOpen}
                files={knowledgeBase}
                onAdd={addKnowledgeDoc}
                onRemove={removeKnowledgeDoc}
                accentColor="emerald"
                isOptional={true}
            />
        </div>
    );
}
