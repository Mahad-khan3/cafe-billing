import Modal from './Modal';
import Icon from './Icons';

const TONE_STYLES = {
  danger: {
    iconBg: 'bg-red-100 text-red-700',
    btn: 'bg-red-600 hover:bg-red-700 text-white',
    icon: 'alert',
  },
  warning: {
    iconBg: 'bg-amber-100 text-amber-700',
    btn: 'bg-amber-600 hover:bg-amber-700 text-white',
    icon: 'alert',
  },
  primary: {
    iconBg: 'bg-stone-900 text-white',
    btn: 'bg-[#1f1410] hover:bg-[#34241d] text-white',
    icon: 'check',
  },
};

export default function ConfirmDialog({
  open,
  title = 'Are you sure?',
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  tone = 'danger',
  loading = false,
  onConfirm,
  onCancel,
  onClose,
  children,
}) {
  const style = TONE_STYLES[tone] || TONE_STYLES.danger;
  const close = onCancel || onClose;

  return (
    <Modal title="" open={open} onClose={loading ? undefined : close} hideClose size="sm" zIndex={90}>
      <div className="space-y-4 -mt-2">
        <div className="flex items-start gap-3.5">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${style.iconBg}`}>
            <Icon name={style.icon} size={22} />
          </div>
          <div className="min-w-0 pt-0.5">
            <h3 className="text-base font-semibold text-stone-900 leading-snug">{title}</h3>
            {message && <div className="mt-1.5 text-sm text-stone-600 leading-relaxed">{message}</div>}
          </div>
        </div>
        {children}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-stone-100">
          <button
            type="button"
            onClick={close}
            disabled={loading}
            className="px-4 py-2 rounded-xl border border-stone-200 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50 transition-colors"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-50 transition-colors ${style.btn}`}
          >
            {loading ? 'Please wait...' : confirmText}
          </button>
        </div>
      </div>
    </Modal>
  );
}
