import { useTheme } from "@/context/ThemeContext";
import { Sun, Moon, Monitor } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useState, useRef, useEffect } from "react";

export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const options: { value: 'light' | 'dark' | 'system'; label: string; icon: React.ReactNode }[] = [
    { value: 'light', label: 'Light', icon: <Sun className="w-5 h-5" /> },
    { value: 'dark', label: 'Dark', icon: <Moon className="w-5 h-5" /> },
    { value: 'system', label: 'System', icon: <Monitor className="w-5 h-5" /> },
  ];

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900/5 dark:bg-white/5 backdrop-blur-sm border border-slate-300 dark:border-white/10 text-slate-700 dark:text-white hover:bg-slate-900/10 dark:hover:bg-white/10 transition-all duration-200"
        aria-label="Theme selector"
        aria-expanded={isOpen}
      >
        <AnimatePresence mode="wait">
          {options.map((opt, i) => (
            <motion.div
              key={opt.value}
              initial={{ opacity: 0, scale: 0.8, rotate: -90 }}
              animate={{ opacity: theme === opt.value ? 1 : 0, scale: theme === opt.value ? 1 : 0.8, rotate: theme === opt.value ? 0 : 90 }}
              exit={{ opacity: 0, scale: 0.8, rotate: 90 }}
              transition={{ duration: 0.2, delay: i * 0.05 }}
              className="absolute"
            >
              {opt.icon}
            </motion.div>
          ))}
        </AnimatePresence>
        <span className="text-sm font-medium text-slate-700 dark:text-white/80 hidden sm:inline">
          {theme.charAt(0).toUpperCase() + theme.slice(1)}
        </span>
        <svg className={`w-4 h-4 text-slate-500 dark:text-white/60 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 mt-2 w-40 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-xl backdrop-blur-lg overflow-hidden z-50"
            role="menu"
          >
            {options.map((opt) => (
              <button
                key={opt.value}
                onClick={() => {
                  setTheme(opt.value);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 text-left text-sm transition-colors ${
                  theme === opt.value
                    ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : 'text-slate-700 dark:text-white/80 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
                role="menuitem"
                aria-selected={theme === opt.value}
              >
                <span className="flex-shrink-0">{opt.icon}</span>
                <span className="font-medium">{opt.label}</span>
                {theme === opt.value && (
                  <svg className="ml-auto w-4 h-4 text-indigo-600 dark:text-indigo-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}