
import React, { useState } from 'react';
import SectionShell from '../../components/common/SectionShell.tsx';
import { CheckCircle, XCircle, AlertTriangle, Info, Bell, X } from 'lucide-react';

interface AlertProps {
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
  onDismiss?: () => void;
}

const Alert: React.FC<AlertProps> = ({ type, title, message, onDismiss }) => {
  let bgColorClass = '';
  let borderColorClass = '';
  let textColorClass = '';
  let iconColorClass = '';
  let IconComponent: React.ElementType = Info;

  switch (type) {
    case 'success':
      bgColorClass = 'bg-functional-success/10 dark:bg-green-500/10';
      borderColorClass = 'border-functional-success dark:border-green-500';
      textColorClass = 'text-functional-success dark:text-green-400';
      iconColorClass = 'text-functional-success dark:text-green-500';
      IconComponent = CheckCircle;
      break;
    case 'error':
      bgColorClass = 'bg-functional-error/10 dark:bg-red-500/10';
      borderColorClass = 'border-functional-error dark:border-red-500';
      textColorClass = 'text-functional-error dark:text-red-400';
      iconColorClass = 'text-functional-error dark:text-red-500';
      IconComponent = XCircle;
      break;
    case 'warning':
      bgColorClass = 'bg-functional-warning/10 dark:bg-amber-500/10';
      borderColorClass = 'border-functional-warning dark:border-amber-500';
      textColorClass = 'text-functional-warning dark:text-amber-400'; // Text on amber often needs to be darker
      iconColorClass = 'text-functional-warning dark:text-amber-500';
      IconComponent = AlertTriangle;
      break;
    case 'info':
      bgColorClass = 'bg-brand-primary/10 dark:bg-blue-500/10';
      borderColorClass = 'border-brand-primary dark:border-blue-500';
      textColorClass = 'text-brand-primary dark:text-blue-400';
      iconColorClass = 'text-brand-primary dark:text-blue-500';
      IconComponent = Info;
      break;
  }

  return (
    <div className={`p-4 rounded-lg border ${bgColorClass} ${borderColorClass} shadow-md`}>
      <div className="flex">
        <div className="flex-shrink-0">
          <IconComponent size={20} className={iconColorClass} aria-hidden="true" />
        </div>
        <div className="ml-3 flex-grow">
          <h3 className={`text-sm font-semibold ${textColorClass}`}>{title}</h3>
          <p className={`mt-1 text-sm ${textColorClass} opacity-90`}>{message}</p>
        </div>
        {onDismiss && (
          <div className="ml-auto pl-3">
            <div className="-mx-1.5 -my-1.5">
              <button
                type="button"
                onClick={onDismiss}
                className={`inline-flex rounded-md p-1.5 ${textColorClass} opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${bgColorClass} focus-visible:ring-offset-current focus-visible:ring-current`}
                aria-label="Dismiss notification"
              >
                <span className="sr-only">Dismiss</span>
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface ToastProps {
  id: string;
  title: string;
  message: string;
  icon: React.ElementType;
  iconColorClass: string;
  onDismiss: (id: string) => void;
}

const Toast: React.FC<ToastProps> = ({ id, title, message, icon: Icon, iconColorClass, onDismiss }) => (
  <div className="max-w-sm w-full bg-bg-base dark:bg-slate-900 shadow-xl rounded-lg pointer-events-auto ring-1 ring-border-default dark:ring-slate-700 overflow-hidden">
    <div className="p-4">
      <div className="flex items-start">
        <div className="flex-shrink-0">
          <Icon size={20} className={iconColorClass} aria-hidden="true" />
        </div>
        <div className="ml-3 w-0 flex-1 pt-0.5">
          <p className="text-sm font-semibold text-text-primary dark:text-slate-100">{title}</p>
          <p className="mt-1 text-sm text-text-secondary dark:text-slate-400">{message}</p>
        </div>
        <div className="ml-4 flex-shrink-0 flex">
          <button
            onClick={() => onDismiss(id)}
            className="inline-flex rounded-md p-1 text-text-secondary dark:text-slate-400 hover:text-text-primary dark:hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            aria-label="Close notification"
          >
            <span className="sr-only">Close</span>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  </div>
);


const NotificationsAlertsPage: React.FC = () => {
  const [showSuccess, setShowSuccess] = useState(true);
  const [showError, setShowError] = useState(true);
  const [showWarning, setShowWarning] = useState(true);
  const [showInfo, setShowInfo] = useState(true);

  const [toasts, setToasts] = useState<ToastProps[]>([
    { id: 'toast1', title: 'New Update Available', message: 'OrgDown version 1.2.0 is now ready to install.', icon: Bell, iconColorClass: 'text-brand-primary dark:text-blue-400', onDismiss: (id) => setToasts(current => current.filter(t => t.id !== id)) }
  ]);

  const addToast = () => {
    const newToast: ToastProps = {
      id: `toast-${Date.now()}`,
      title: 'Sample Notification',
      message: 'This is a test toast message that appeared.',
      icon: Info,
      iconColorClass: 'text-brand-primary dark:text-blue-400',
      onDismiss: (id) => setToasts(current => current.filter(t => t.id !== id))
    };
    setToasts(current => [...current, newToast]);
  };

  return (
    <SectionShell>
      <div className="bg-bg-subtle dark:bg-slate-900 p-6 rounded-xl shadow-md space-y-6">
        <div className="text-center mb-8">
            <h2 className="text-h2-d font-semibold text-text-primary dark:text-slate-100 mb-1">Notifications & Alerts</h2>
            <p className="text-body text-text-secondary dark:text-slate-400">Showcasing different types of application feedback messages.</p>
        </div>

        {/* Standard Alerts */}
        {showSuccess && (
          <Alert
            type="success"
            title="Action Successful"
            message="Your changes have been saved successfully."
            onDismiss={() => setShowSuccess(false)}
          />
        )}
        {showError && (
          <Alert
            type="error"
            title="Error Occurred"
            message="Failed to process your request. Please try again later."
            onDismiss={() => setShowError(false)}
          />
        )}
        {showWarning && (
          <Alert
            type="warning"
            title="Attention Required"
            message="Your storage is almost full. Consider upgrading your plan."
            onDismiss={() => setShowWarning(false)}
          />
        )}
        {showInfo && (
          <Alert
            type="info"
            title="Information Note"
            message="Scheduled maintenance will occur on Sunday at 2 AM UTC."
            onDismiss={() => setShowInfo(false)}
          />
        )}

        {!showSuccess && !showError && !showWarning && !showInfo && (
            <p className="text-center text-text-secondary dark:text-slate-400">All dismissible alerts have been closed. Refresh to see them again.</p>
        )}

      </div>

      {/* Toast Notifications Section */}
      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Toast Notifications</h3>
        <p className="text-body text-text-secondary dark:text-slate-400 mb-4">
          Toast notifications are typically used for less intrusive, short-lived messages that appear in a corner of the screen. Below is a static representation.
        </p>
        <button
            onClick={addToast}
            className="mb-4 h-10 px-6 rounded-full text-sm font-semibold bg-brand-primary text-white hover:bg-blue-700 active:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
        >
            Show Sample Toast
        </button>

        {/* Fixed Toast Container (Bottom Right Example) */}
        <div aria-live="assertive" className="fixed inset-0 flex items-end px-4 py-6 pointer-events-none sm:p-6 sm:items-end z-50">
          <div className="w-full flex flex-col items-center space-y-4 sm:items-end">
            {toasts.map(toast => (
              <Toast
                key={toast.id}
                id={toast.id}
                title={toast.title}
                message={toast.message}
                icon={toast.icon}
                iconColorClass={toast.iconColorClass}
                onDismiss={toast.onDismiss}
              />
            ))}
          </div>
        </div>

        {toasts.length > 0 &&
            <p className="text-xs text-text-secondary dark:text-slate-500 mt-2">
                Note: Toasts are positioned fixed to the bottom-right for this demo.
            </p>
        }
      </div>
    </SectionShell>
  );
};

export default NotificationsAlertsPage;
