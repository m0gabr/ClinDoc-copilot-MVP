"use client";

import { useLiveAPI } from "@/lib/LiveAPIContext";
import { UserCircle, Pencil, Check, Hash } from "lucide-react";
import { useState } from "react";

export default function PatientPanel() {
    const { patientInfo, updatePatientInfo } = useLiveAPI();
    const [isEditing, setIsEditing] = useState(false);

    const fields: { key: keyof typeof patientInfo; label: string; placeholder: string; type?: string }[] = [
        { key: "name", label: "Full Name", placeholder: "e.g. John Smith" },
        { key: "dob", label: "Date of Birth", placeholder: "YYYY-MM-DD", type: "date" },
        { key: "gender", label: "Gender", placeholder: "e.g. Male" },
        { key: "conditions", label: "Conditions", placeholder: "e.g. Hypertension, Diabetes" },
        { key: "medications", label: "Medications", placeholder: "e.g. Amlodipine 5mg daily" },
        { key: "allergies", label: "Allergies", placeholder: "e.g. Penicillin" },
    ];

    const hasData = patientInfo.name || patientInfo.dob;

    return (
        <div className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
            {/* Header */}
            <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800">
                <div className="flex items-center gap-2.5">
                    <UserCircle className="w-5 h-5 text-blue-500" />
                    <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Patient Information</h3>
                </div>
                <button
                    onClick={() => setIsEditing(!isEditing)}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-blue-600 flex items-center gap-1 transition-colors"
                >
                    {isEditing ? (
                        <><Check className="w-3.5 h-3.5" /> Done</>
                    ) : (
                        <><Pencil className="w-3.5 h-3.5" /> Edit</>
                    )}
                </button>
            </div>

            <div className="p-4">
                {/* ID Badge (always visible, read-only) */}
                <div className="flex items-center gap-1.5 mb-3 text-xs text-slate-400 dark:text-slate-500">
                    <Hash className="w-3.5 h-3.5" />
                    <span className="font-mono">{patientInfo.id}</span>
                </div>

                {isEditing ? (
                    /* Editing mode */
                    <div className="space-y-2.5">
                        {fields.map(({ key, label, placeholder, type }) => (
                            <div key={key}>
                                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-0.5">
                                    {label}
                                </label>
                                <input
                                    type={type || "text"}
                                    value={patientInfo[key]}
                                    onChange={(e) => updatePatientInfo({ [key]: e.target.value })}
                                    placeholder={placeholder}
                                    className="w-full px-2.5 py-1.5 text-sm border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent text-slate-700 dark:text-slate-200 placeholder:text-slate-300"
                                />
                            </div>
                        ))}
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-2 italic">
                            💡 You can also tell the AI: &quot;The patient is John Smith, male, born 1990-03-15&quot;
                        </p>
                    </div>
                ) : (
                    /* View mode */
                    hasData ? (
                        <div className="space-y-1">
                            {patientInfo.name && (
                                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{patientInfo.name}</p>
                            )}
                            <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {patientInfo.dob && <span>DOB: {patientInfo.dob}</span>}
                                {patientInfo.gender && <span>• {patientInfo.gender}</span>}
                            </div>
                            {patientInfo.conditions && (
                                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">
                                    <span className="font-semibold text-slate-500 dark:text-slate-400">Conditions:</span> {patientInfo.conditions}
                                </p>
                            )}
                            {patientInfo.medications && (
                                <p className="text-xs text-slate-600 dark:text-slate-300">
                                    <span className="font-semibold text-slate-500 dark:text-slate-400">Medications:</span> {patientInfo.medications}
                                </p>
                            )}
                            {patientInfo.allergies && (
                                <p className="text-xs text-slate-600 dark:text-slate-300">
                                    <span className="font-semibold text-slate-500 dark:text-slate-400">Allergies:</span> {patientInfo.allergies}
                                </p>
                            )}
                        </div>
                    ) : (
                        <p className="text-xs text-slate-400 dark:text-slate-500 italic">
                            No patient data yet. Click Edit or tell the AI the patient&apos;s details during the conversation.
                        </p>
                    )
                )}
            </div>
        </div>
    );
}
