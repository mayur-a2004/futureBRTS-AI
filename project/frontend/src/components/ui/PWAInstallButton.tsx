import { useState, useEffect } from "react";
import { Download, X, Monitor, Smartphone, Check } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PWAInstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    // Check if already installed
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    if (isStandalone) {
      setIsInstalled(true);
      return;
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setIsInstallable(true);

      // Show prompt after 30 seconds if not dismissed
      const timer = setTimeout(() => {
        setShowPrompt(true);
      }, 30000);

      return () => clearTimeout(timer);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setIsInstallable(false);
      setShowPrompt(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Also check for custom event from main.tsx
    const handlePWAInstallable = (e: CustomEvent) => {
      setDeferredPrompt(e.detail.prompt);
      setIsInstallable(true);
    };
    window.addEventListener('pwa-installable', handlePWAInstallable as EventListener);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('pwa-installable', handlePWAInstallable as EventListener);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;

    setShowPrompt(false);
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;

    if (choice.outcome === 'accepted') {
      setIsInstalled(true);
    }
    setDeferredPrompt(null);
    setIsInstallable(false);
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    // Don't show again for this session
    sessionStorage.setItem('pwa-install-dismissed', 'true');
  };

  // Don't show if already installed or dismissed this session
  if (isInstalled || sessionStorage.getItem('pwa-install-dismissed') === 'true') {
    return null;
  }

  return (
    <AnimatePresence>
      {/* Floating install button */}
      {isInstallable && !isInstalled && (
        <motion.button
          initial={{ opacity: 0, scale: 0.8, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: 20 }}
          transition={{ duration: 0.3, delay: 0.5 }}
          onClick={handleInstall}
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-2xl bg-indigo-600 text-white font-medium shadow-xl hover:bg-indigo-500 active:scale-95 transition-all duration-200 backdrop-blur-sm border border-white/10"
          aria-label="Install Future BRTS"
        >
          <Download className="w-5 h-5" />
          <span className="hidden sm:inline">Install App</span>
        </motion.button>
      )}

      {/* Full install prompt modal */}
      {showPrompt && !isInstalled && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={handleDismiss}
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-prompt-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden border border-white/10 dark:border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative p-6">
              <button
                onClick={handleDismiss}
                className="absolute top-4 right-4 p-1 rounded-lg text-white/50 hover:text-white/80 hover:bg-white/10 transition-colors"
                aria-label="Dismiss"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-4 mb-4">
                <div className="p-3 rounded-xl bg-indigo-500/20">
                  <Download className="w-8 h-8 text-indigo-400" />
                </div>
                <div>
                  <h2 id="install-prompt-title" className="text-xl font-bold text-white dark:text-white">
                    Install Future BRTS
                  </h2>
                  <p className="text-sm text-white/60 dark:text-slate-400">
                    Add to home screen for instant access
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 mb-6 p-4 rounded-xl bg-white/5 dark:bg-white/5">
                <div className="flex flex-col items-center gap-1">
                  <Monitor className="w-6 h-6 text-indigo-400" />
                  <span className="text-xs text-white/70 dark:text-slate-300">Desktop</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <Smartphone className="w-6 h-6 text-indigo-400" />
                  <span className="text-xs text-white/70 dark:text-slate-300">Mobile</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <Check className="w-6 h-6 text-green-400" />
                  <span className="text-xs text-white/70 dark:text-slate-300">Offline</span>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={handleDismiss}
                  className="flex-1 py-3 px-4 rounded-xl text-white/80 font-medium bg-white/10 dark:bg-white/5 hover:bg-white/20 dark:hover:bg-white/10 transition-colors"
                >
                  Not Now
                </button>
                <motion.button
                  onClick={handleInstall}
                  whileTap={{ scale: 0.98 }}
                  className="flex-1 py-3 px-4 rounded-xl text-white font-semibold bg-indigo-600 hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-500/25"
                >
                  Install
                </motion.button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}