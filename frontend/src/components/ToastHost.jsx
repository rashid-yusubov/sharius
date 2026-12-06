import { useTranslation } from 'react-i18next';
import { CloseIcon } from './icons.jsx';
import './ToastHost.css';

function ToastHost({ onDismiss, toasts }) {
  const { t } = useTranslation();

  return (
    <div
      aria-label={t('a11y.notifications', { defaultValue: 'Notifications' })}
      aria-live="polite"
      className="toast-host"
      role="status"
    >
      {toasts.map((toast) => (
        <div className={`toast toast--${toast.tone}`} key={toast.id}>
          <span className="toast__dot" />
          <p>{toast.message}</p>
          <button
            aria-label={t('a11y.dismiss_notification', { defaultValue: 'Dismiss notification' })}
            onClick={() => onDismiss(toast.id)}
            type="button"
          >
            <CloseIcon />
          </button>
        </div>
      ))}
    </div>
  );
}

export default ToastHost;
