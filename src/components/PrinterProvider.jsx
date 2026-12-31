import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, getAuthToken, setFormatPrefs } from '../api';
import Receipt from './Receipt';
import { DEFAULT_SETTINGS, PrinterContext } from '../context/printerStore';

const PAGE_STYLES = {
  '58mm': '@page { size: 58mm auto; margin: 2mm; }',
  '80mm': '@page { size: 80mm auto; margin: 3mm; }',
  a4: '@page { size: A4 portrait; margin: 12mm; }',
};

export default function PrinterProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [job, setJob] = useState(null);
  const originalTitleRef = useRef(typeof document !== 'undefined' ? document.title : '');

  useEffect(() => {
    if (!getAuthToken()) return undefined;
    api
      .get('/settings')
      .then((s) => {
        const merged = { ...DEFAULT_SETTINGS, ...s };
        setFormatPrefs(merged);
        setSettings(merged);
      })
      .catch(() => {});
  }, []);

  const refreshSettings = useCallback(async () => {
    const s = await api.get('/settings');
    const merged = { ...DEFAULT_SETTINGS, ...s };
    setFormatPrefs(merged);
    setSettings(merged);
    return merged;
  }, []);

  const printReceipt = useCallback(
    (order, formatOverride, settingsOverride) => {
      const fmt = String(formatOverride || settings.receiptFormat || '80mm').toLowerCase();
      setJob({ order, format: fmt, settings: settingsOverride || settings });
    },
    [settings]
  );

  useEffect(() => {
    if (!job) return undefined;

    const styleEl = document.createElement('style');
    styleEl.id = 'receipt-dynamic-page-style';
    styleEl.textContent = PAGE_STYLES[job.format] || PAGE_STYLES['80mm'];
    document.head.appendChild(styleEl);

    if (!originalTitleRef.current) originalTitleRef.current = document.title;
    document.title = `${job.order.orderId || 'Receipt'} - ${job.format}`;

    let cancelled = false;
    const timer = setTimeout(() => {
      if (!cancelled) window.print();
    }, 300);

    const handleAfterPrint = () => {
      clearTimeout(timer);
      if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
      document.title = originalTitleRef.current || 'Cafe POS';
      setJob(null);
    };

    window.addEventListener('afterprint', handleAfterPrint, { once: true });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('afterprint', handleAfterPrint);
      if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
      document.title = originalTitleRef.current || 'Cafe POS';
    };
  }, [job]);

  return (
    <PrinterContext.Provider value={{ settings, refreshSettings, printReceipt }}>
      {children}
      {job &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="print-receipt-portal">
            <Receipt order={job.order} settings={job.settings} format={job.format} preview={false} />
          </div>,
          document.body
        )}
    </PrinterContext.Provider>
  );
}
