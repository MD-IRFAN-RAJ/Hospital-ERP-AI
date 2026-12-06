import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { CheckCircle, AlertTriangle, XCircle, Info, X } from 'lucide-react';

const NotificationContext = createContext();

export const NotificationProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const confirmResolverRef = useRef(null);

  const dismissToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const addToast = useCallback((type, message, title = null, duration = 4500) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts(prev => [...prev, { id, type, message, title }]);
    if (duration > 0) {
      setTimeout(() => {
        dismissToast(id);
      }, duration);
    }
  }, [dismissToast]);

  const notify = {
    success: (msg, title = 'Success') => addToast('success', msg, title),
    error: (msg, title = 'Error') => addToast('error', msg, title, 6000),
    warning: (msg, title = 'Notice') => addToast('warning', msg, title, 5000),
    info: (msg, title = 'Info') => addToast('info', msg, title),
  };

  const confirmAction = useCallback(({
    title = 'Confirm Action',
    message = 'Are you sure you want to proceed?',
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    variant = 'danger'
  }) => {
    return new Promise((resolve) => {
      confirmResolverRef.current = resolve;
      setConfirmState({ title, message, confirmText, cancelText, variant });
    });
  }, []);

  const handleConfirmResponse = (result) => {
    if (confirmResolverRef.current) {
      confirmResolverRef.current(result);
      confirmResolverRef.current = null;
    }
    setConfirmState(null);
  };

  return (
    <NotificationContext.Provider value={{ notify, confirmAction }}>
      {children}

      {/* In-App Toast Stack (Top Right) */}
      <div className="fixed top-14 right-4 z-[100] flex flex-col space-y-2 max-w-sm w-full pointer-events-none">
        {toasts.map((t) => {
          const styles = {
            success: 'bg-emerald-50 border-emerald-400 text-emerald-900',
            error: 'bg-red-50 border-red-400 text-red-900',
            warning: 'bg-amber-50 border-amber-400 text-amber-900',
            info: 'bg-sky-50 border-sky-400 text-sky-900',
          }[t.type] || 'bg-white border-slate-300 text-slate-800';

          const Icon = {
            success: CheckCircle,
            error: XCircle,
            warning: AlertTriangle,
            info: Info,
          }[t.type] || Info;

          const iconColor = {
            success: 'text-emerald-600',
            error: 'text-red-600',
            warning: 'text-amber-600',
            info: 'text-sky-600',
          }[t.type] || 'text-slate-600';

          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start space-x-2.5 p-3 rounded-lg border shadow-lg text-xs transition-all ${styles}`}
            >
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
              <div className="flex-1">
                {t.title && <div className="font-bold text-xs mb-0.5">{t.title}</div>}
                <div className="leading-snug">{t.message}</div>
              </div>
              <button
                onClick={() => dismissToast(t.id)}
                className="text-slate-400 hover:text-slate-700 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* In-App Confirmation Modal */}
      {confirmState && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-[110] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl max-w-sm w-full p-4 border border-slate-300 text-xs">
            <div className="flex items-center space-x-2 border-b pb-2 mb-3">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <h3 className="font-bold text-sm text-slate-800">{confirmState.title}</h3>
            </div>
            <p className="text-slate-600 leading-relaxed mb-4">{confirmState.message}</p>
            <div className="flex justify-end space-x-2 pt-2 border-t">
              <button
                onClick={() => handleConfirmResponse(false)}
                className="bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold px-3 py-1.5 rounded transition"
              >
                {confirmState.cancelText}
              </button>
              <button
                onClick={() => handleConfirmResponse(true)}
                className={`text-white font-semibold px-3 py-1.5 rounded transition ${
                  confirmState.variant === 'danger'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-teal-700 hover:bg-teal-800'
                }`}
              >
                {confirmState.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </NotificationContext.Provider>
  );
};

export const useNotification = () => useContext(NotificationContext);
