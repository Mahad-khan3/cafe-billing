import { createContext, useContext } from 'react';

export const DEFAULT_SETTINGS = {
  cafeName: 'Cafe & Bakery',
  cafeLogo: '',
  cafeContact: '',
  phone: '',
  address: '',
  email: '',
  currency: 'PKR',
  currencySymbol: 'Rs.',
  dateFormat: 'DD/MM/YYYY',
  timeFormat: '12h',
  businessType: 'Cafe & Bakery',
  businessInfo: '',
  receiptFormat: '80mm',
  showLogo: true,
  showPhone: true,
  showAddress: true,
  allowDiscount: true,
  taxRate: 5,
  receiptFooter: 'Thank you for your visit!',
};

export const PrinterContext = createContext({
  settings: DEFAULT_SETTINGS,
  refreshSettings: async () => DEFAULT_SETTINGS,
  printReceipt: () => {},
});

export function usePrinter() {
  return useContext(PrinterContext);
}
