import os
import re

dir_path = "d:\\Devpost google hackathon\\antigravity\\clinical-copilot\\src"

replacements = {
    "bg-white": "bg-white dark:bg-slate-900",
    "bg-slate-50": "bg-slate-50 dark:bg-slate-800",
    "bg-slate-100": "bg-slate-100 dark:bg-slate-800/50",
    "border-slate-200": "border-slate-200 dark:border-slate-700",
    "border-slate-100": "border-slate-100 dark:border-slate-800",
    "border-slate-300": "border-slate-300 dark:border-slate-600",
    "text-slate-800": "text-slate-800 dark:text-slate-100",
    "text-slate-700": "text-slate-700 dark:text-slate-200",
    "text-slate-600": "text-slate-600 dark:text-slate-300",
    "text-slate-500": "text-slate-500 dark:text-slate-400",
    "text-slate-400": "text-slate-400 dark:text-slate-500",
    "text-slate-900": "text-slate-900 dark:text-slate-50",
}

for root, dirs, files in os.walk(dir_path):
    for file in files:
        if file.endswith(".tsx") or file.endswith(".ts"):
            file_path = os.path.join(root, file)
            with open(file_path, "r", encoding="utf-8") as f:
                content = f.read()
            
            new_content = content
            for k, v in replacements.items():
                new_content = re.sub(r'(?<!dark:)\b' + k + r'\b(?! dark:)', v, new_content)
                
            if new_content != content:
                with open(file_path, "w", encoding="utf-8") as f:
                    f.write(new_content)
                print(f"Updated {file_path}")
