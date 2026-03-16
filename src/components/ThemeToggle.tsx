"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export default function ThemeToggle() {
    const [isDark, setIsDark] = useState(false);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        const root = window.document.documentElement;
        const initialTheme = root.classList.contains("dark") ||
            (window.matchMedia("(prefers-color-scheme: dark)").matches && !("theme" in localStorage)) ||
            localStorage.theme === 'dark';

        setIsDark(initialTheme);
        if (initialTheme) {
            root.classList.add("dark");
        } else {
            root.classList.remove("dark");
        }
    }, []);

    const toggle = () => {
        const root = window.document.documentElement;
        if (isDark) {
            root.classList.remove("dark");
            localStorage.theme = 'light';
            setIsDark(false);
        } else {
            root.classList.add("dark");
            localStorage.theme = 'dark';
            setIsDark(true);
        }
    };

    if (!mounted) {
        return <div className="w-9 h-9"></div>; // Placeholder to avoid layout shift
    }

    return (
        <button
            onClick={toggle}
            className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            title="Toggle Theme"
        >
            {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
    );
}
