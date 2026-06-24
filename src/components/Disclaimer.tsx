import React from 'react';
import { useAppStore } from '../store/useAppStore';
import { ShieldCheck, AlertTriangle, ShieldAlert } from 'lucide-react';

export const Disclaimer: React.FC = () => {
  const setDisclaimerAccepted = useAppStore(state => state.setDisclaimerAccepted);

  const handleAccept = () => {
    setDisclaimerAccepted(true);
  };

  const handleCancel = () => {
    alert("Acceptance is required to use ReconPay. No statement data will ever leave your device.");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-6 md:p-8 animate-in fade-in zoom-in duration-300">
        
        {/* Decorative background glow */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 left-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="flex flex-col items-center text-center space-y-6">
          <div className="p-3 bg-indigo-500/10 text-indigo-400 rounded-full border border-indigo-500/20">
            <ShieldCheck className="w-12 h-12" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white font-display">
              Welcome to <span className="bg-gradient-to-r from-indigo-400 via-purple-400 to-emerald-400 bg-clip-text text-transparent">ReconPay</span>
            </h1>
            <p className="text-slate-400 text-sm md:text-base">
              A Privacy-First local Debt Reconciliation & Bank Statement Analysis Tool.
            </p>
          </div>

          <div className="bg-slate-950/50 border border-slate-800 rounded-xl p-5 md:p-6 text-left space-y-4">
            <div className="flex items-start space-x-3">
              <ShieldAlert className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
              <p className="text-slate-300 text-sm leading-relaxed">
                ReconPay processes your bank statements <strong className="text-indigo-300 font-semibold">entirely on your device</strong>. Your files are never uploaded to any server.
              </p>
            </div>
            
            <div className="flex items-start space-x-3">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <p className="text-slate-300 text-sm leading-relaxed">
                ReconPay does not store your statements, account numbers, passwords, or transaction data. All analysis is performed locally within your browser.
              </p>
            </div>

            <div className="flex items-start space-x-3">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <p className="text-slate-300 text-sm leading-relaxed">
                Closing the tab or refreshing the page <strong className="text-amber-400 font-semibold">removes all imported statement data</strong>. No data persists.
              </p>
            </div>

            <hr className="border-slate-800 my-2" />

            <p className="text-slate-400 text-xs leading-relaxed italic text-center">
              ReconPay is a personal finance utility tool and should not be relied upon as legal, tax, accounting, auditing, lending, investment, or financial advice.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row w-full gap-3 pt-2">
            <button
              onClick={handleAccept}
              className="flex-1 px-6 py-3 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white font-medium rounded-xl shadow-lg shadow-indigo-950/20 active:scale-[0.98] transition duration-200 border border-indigo-500/20"
            >
              Accept & Continue
            </button>
            <button
              onClick={handleCancel}
              className="flex-1 px-6 py-3 bg-slate-850 hover:bg-slate-800 text-slate-300 font-medium rounded-xl active:scale-[0.98] transition duration-200 border border-slate-700/50"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
