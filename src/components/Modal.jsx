import { useEffect } from 'react';

export default function Modal({ title, open, onClose, children, wide, size, zIndex = 50, hideClose = false }) {
  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKeyDown(e) {
      if (e.key === 'Escape' && onClose) onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const widthClass =
    size === 'sm'
      ? 'max-w-md'
      : size === 'xl'
        ? 'max-w-5xl'
        : size === 'xxl'
          ? 'max-w-6xl'
          : wide
            ? 'max-w-3xl'
            : 'max-w-lg';

  return (
    <div className="fixed inset-0 flex items-center justify-center p-3 sm:p-5" style={{ zIndex }}>
      <div className="absolute inset-0 bg-stone-950/45 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className={`relative bg-white rounded-2xl shadow-2xl border border-stone-200/80 w-full ${widthClass} max-h-[92vh] flex flex-col overflow-hidden`}
      >
        {(title || (!hideClose && onClose)) && (
          <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-stone-200/80 bg-white shrink-0">
            <h3 className="text-base sm:text-lg font-semibold text-stone-900 leading-snug">{title}</h3>
            {!hideClose && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="w-8 h-8 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-700 flex items-center justify-center transition-colors"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        )}
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}
