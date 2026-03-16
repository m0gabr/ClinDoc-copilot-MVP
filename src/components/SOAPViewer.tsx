"use client";

import { useLiveAPI } from "@/lib/LiveAPIContext";
import { CheckCircle2, Save, FileText, Pencil, X, ChevronDown, Download, FileJson } from "lucide-react";
import { useState, useEffect, useRef } from "react";

export default function SOAPViewer() {
    const { soapData } = useLiveAPI();
    const [isEditing, setIsEditing] = useState(false);
    const [showExportMenu, setShowExportMenu] = useState(false);
    const exportMenuRef = useRef<HTMLDivElement>(null);
    const [editData, setEditData] = useState({
        subjective: "",
        objective: "",
        assessment: "",
        plan: ""
    });

    // Sync edit data when soapData changes
    useEffect(() => {
        if (soapData) {
            setEditData({
                subjective: soapData.subjective || "",
                objective: soapData.objective || "",
                assessment: soapData.assessment || "",
                plan: soapData.plan || ""
            });
        }
    }, [soapData]);

    // Close export menu when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
                setShowExportMenu(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    if (!soapData) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 p-12">
                <FileText className="w-16 h-16 mb-4 opacity-50" />
                <p className="text-lg">SOAP note will appear here.</p>
                <p className="text-sm">Finish your dictation to automatically generate.</p>
            </div>
        );
    }

    const displayData = isEditing ? editData : soapData;

    const handleSaveEdit = () => {
        // In a real app, this would persist changes
        setIsEditing(false);
    };

    const handleCancelEdit = () => {
        // Reset to original AI-generated data
        setEditData({
            subjective: soapData.subjective || "",
            objective: soapData.objective || "",
            assessment: soapData.assessment || "",
            plan: soapData.plan || ""
        });
        setIsEditing(false);
    };

    const handleSaveToEMR = () => {
        const data = isEditing ? editData : soapData;
        // For MVP: download as a text file
        const content = `SOAP NOTE
==========

SUBJECTIVE
${data.subjective}

OBJECTIVE
${data.objective}

ASSESSMENT
${data.assessment}

PLAN
${data.plan}

Generated: ${new Date().toLocaleString()}
`;
        const blob = new Blob([content], { type: "text/plain" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `soap_note_${new Date().toISOString().split("T")[0]}.txt`;
        a.click();
        URL.revokeObjectURL(url);
        setShowExportMenu(false);
    };

    const handleSaveToPDF = () => {
        // Native browser print dialog targeted at the page
        window.print();
        setShowExportMenu(false);
    };

    const handleSaveToFHIR = () => {
        const data = isEditing ? editData : soapData;
        const fhirPayload = {
            resourceType: "DocumentReference",
            status: "current",
            type: {
                coding: [
                    {
                        system: "http://loinc.org",
                        code: "11488-4",
                        display: "Consultation note"
                    }
                ]
            },
            subject: {
                display: "Patient"
            },
            date: new Date().toISOString(),
            content: [
                {
                    attachment: {
                        contentType: "text/plain",
                        data: btoa(unescape(encodeURIComponent(
                            `SUBJECTIVE:\n${data.subjective}\n\nOBJECTIVE:\n${data.objective}\n\nASSESSMENT:\n${data.assessment}\n\nPLAN:\n${data.plan}`
                        ))),
                        title: "SOAP Note"
                    }
                }
            ]
        };

        const blob = new Blob([JSON.stringify(fhirPayload, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `fhir_document_${new Date().toISOString().split("T")[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
        setShowExportMenu(false);
    };

    return (
        <div className="space-y-6">
            <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/50 p-4 rounded-lg flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                <div>
                    <h3 className="font-semibold text-emerald-800 dark:text-emerald-300">Note Generated Successfully</h3>
                    <p className="text-sm text-emerald-600 dark:text-emerald-400/80">
                        {isEditing ? "Editing mode — make your changes below." : "Review and save to EMR."}
                    </p>
                </div>
            </div>

            <div className="space-y-4">
                <Section
                    title="Subjective"
                    content={displayData.subjective}
                    isEditing={isEditing}
                    onChange={(v) => setEditData(prev => ({ ...prev, subjective: v }))}
                    color="blue"
                />
                <Section
                    title="Objective"
                    content={displayData.objective}
                    isEditing={isEditing}
                    onChange={(v) => setEditData(prev => ({ ...prev, objective: v }))}
                    color="green"
                />
                <Section
                    title="Assessment"
                    content={displayData.assessment}
                    isEditing={isEditing}
                    onChange={(v) => setEditData(prev => ({ ...prev, assessment: v }))}
                    color="amber"
                />
                <Section
                    title="Plan"
                    content={displayData.plan}
                    isEditing={isEditing}
                    onChange={(v) => setEditData(prev => ({ ...prev, plan: v }))}
                    color="purple"
                />
            </div>

            <div className="pt-6 border-t mt-6 flex justify-end gap-3">
                {isEditing ? (
                    <>
                        <button
                            onClick={handleCancelEdit}
                            className="px-5 py-2 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:bg-slate-800 font-medium transition-colors flex items-center gap-1.5 text-sm"
                        >
                            <X className="w-4 h-4" /> Cancel
                        </button>
                        <button
                            onClick={handleSaveEdit}
                            className="px-5 py-2 bg-emerald-600 rounded-md text-white hover:bg-emerald-700 font-medium flex items-center gap-1.5 transition-colors text-sm"
                        >
                            <CheckCircle2 className="w-4 h-4" /> Save Changes
                        </button>
                    </>
                ) : (
                    <>
                        <button
                            onClick={() => setIsEditing(true)}
                            className="px-5 py-2 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:bg-slate-800 font-medium transition-colors flex items-center gap-1.5 text-sm"
                        >
                            <Pencil className="w-4 h-4" /> Edit
                        </button>
                        <div className="relative" ref={exportMenuRef}>
                            <button
                                onClick={() => setShowExportMenu(!showExportMenu)}
                                className="px-5 py-2 bg-blue-600 rounded-md text-white hover:bg-blue-700 font-medium flex items-center gap-1.5 transition-colors text-sm"
                            >
                                <Save className="w-4 h-4" /> Export Note <ChevronDown className="w-4 h-4 ml-1" />
                            </button>
                            {showExportMenu && (
                                <div className="absolute right-0 bottom-full mb-2 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl py-1 z-50">
                                    <button
                                        onClick={handleSaveToEMR}
                                        className="w-full text-left px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:bg-slate-800 flex items-center gap-2"
                                    >
                                        <FileText className="w-4 h-4 text-slate-400 dark:text-slate-500" /> Save as TXT
                                    </button>
                                    <button
                                        onClick={handleSaveToPDF}
                                        className="w-full text-left px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:bg-slate-800 flex items-center gap-2 border-t border-slate-100 dark:border-slate-800"
                                    >
                                        <Download className="w-4 h-4 text-slate-400 dark:text-slate-500" /> Download PDF/Print
                                    </button>
                                    <button
                                        onClick={handleSaveToFHIR}
                                        className="w-full text-left px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:bg-slate-800 flex items-center gap-2 border-t border-slate-100 dark:border-slate-800"
                                    >
                                        <FileJson className="w-4 h-4 text-slate-400 dark:text-slate-500" /> Export FHIR JSON
                                    </button>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

function Section({
    title,
    content,
    isEditing,
    onChange,
    color
}: {
    title: string;
    content?: string;
    isEditing: boolean;
    onChange: (value: string) => void;
    color: "blue" | "green" | "amber" | "purple"
}) {
    const colorClasses = {
        blue: "border-blue-200 dark:border-blue-900/50 text-blue-700 dark:text-blue-300 bg-blue-50/50 dark:bg-blue-900/10",
        green: "border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-900/10",
        amber: "border-amber-200 dark:border-amber-900/50 text-amber-700 dark:text-amber-300 bg-amber-50/50 dark:bg-amber-900/10",
        purple: "border-purple-200 dark:border-purple-900/50 text-purple-700 dark:text-purple-300 bg-purple-50/50 dark:bg-purple-900/10"
    };

    const headerColorClasses = {
        blue: "text-blue-600 dark:text-blue-400",
        green: "text-emerald-600 dark:text-emerald-400",
        amber: "text-amber-600 dark:text-amber-400",
        purple: "text-purple-600 dark:text-purple-400"
    };

    const renderContent = (text?: string) => {
        if (!text) return <p className="text-slate-500 dark:text-slate-400 italic">No data recorded.</p>;

        return text.split('\n').map((line, i) => {
            // Parse subsection headers like "• Chief Complaint:" or "Chief Complaint:"
            const match = line.match(/^([•\-\*]?\s*)([^:]+:)(.*)$/);
            if (match) {
                return (
                    <div key={i} className="mb-1.5 last:mb-0">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{match[1]}{match[2]}</span>
                        <span className="text-slate-700 dark:text-slate-200 leading-relaxed">{match[3]}</span>
                    </div>
                );
            }
            return <div key={i} className="mb-1.5 last:mb-0 min-h-[1.5rem] text-slate-700 dark:text-slate-200 leading-relaxed max-w-none">{line}</div>;
        });
    };

    return (
        <div className={`p-4 rounded-xl border shadow-sm transition-colors ${isEditing ? "border-sky-300 bg-sky-50" : colorClasses[color]}`}>
            <h4 className={`text-xs font-bold uppercase tracking-widest mb-3 ${headerColorClasses[color]}`}>{title}</h4>
            {isEditing ? (
                <textarea
                    value={content || ""}
                    onChange={(e) => onChange(e.target.value)}
                    rows={4}
                    className="w-full text-slate-800 dark:text-slate-100 leading-relaxed bg-white dark:bg-slate-900/80 border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent resize-y"
                />
            ) : (
                <div className="text-sm">
                    {renderContent(content)}
                </div>
            )}
        </div>
    );
}