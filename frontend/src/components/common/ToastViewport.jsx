import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { X, CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { dismissToast } from '../../app/uiSlice.js';
import { cn } from '../../utils/cn.js';

export function ToastViewport() {
  const toasts = useSelector((s) => s.ui.toasts);
  const dispatch = useDispatch();

  useEffect(() => {
    if (!toasts.length) return undefined;
    const timers = toasts.map((t) => setTimeout(() => dispatch(dismissToast(t.id)), 4500));
    return () => timers.forEach(clearTimeout);
  }, [toasts, dispatch]);

  if (!toasts.length) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2">
      {toasts.map((toast) => {
        const Icon =
          toast.variant === 'success'
            ? CheckCircle2
            : toast.variant === 'destructive'
              ? AlertCircle
              : Info;
        return (
          <div
            key={toast.id}
            className={cn(
              'flex items-start gap-3 rounded-lg border bg-card p-3.5 text-card-foreground shadow-lg',
              toast.variant === 'destructive' && 'border-destructive/50',
              toast.variant === 'success' && 'border-emerald-500/40'
            )}
          >
            <Icon
              className={cn(
                'mt-0.5 h-4 w-4 shrink-0',
                toast.variant === 'destructive' && 'text-destructive',
                toast.variant === 'success' && 'text-emerald-500',
                toast.variant === 'default' && 'text-primary'
              )}
            />
            <div className="flex-1 text-xs">
              <p className="font-semibold">{toast.title}</p>
              {toast.description && <p className="mt-0.5 text-muted-foreground">{toast.description}</p>}
            </div>
            <button
              type="button"
              onClick={() => dispatch(dismissToast(toast.id))}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
