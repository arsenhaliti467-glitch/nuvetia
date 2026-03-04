import React, { useState, useEffect } from 'react';
import { Page, OrderItem } from '../types';
import { jsPDF } from 'jspdf';
import { getExchangeRate, getExchangeRateALLtoEUR, formatPriceEUR, formatPriceALL, EXCHANGE_RATE_ALL_TO_EUR, FIXED_EUR_TO_ALL_RATE } from '../lib';

interface OrderSuccessProps {
  onNavigate: (page: Page) => void;
  setOrderItems: React.Dispatch<React.SetStateAction<OrderItem[]>>;
  orderItems: OrderItem[];
  orderId?: string;
}

const currencyFormatter = new Intl.NumberFormat('sq-AL', {
  style: 'currency',
  currency: 'ALL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// IBAN constants for different currencies
const IBAN_ALL = 'AL4220512046942263CLPRCLALLA';
const IBAN_EUR = 'AL0320512644942263CLPRCFEURA';

const dateFormatter = new Intl.DateTimeFormat('sq-AL', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function formatCurrency(value: number): string {
  return currencyFormatter.format(Number.isFinite(value) ? value : 0);
}

const OrderSuccess: React.FC<OrderSuccessProps> = ({ onNavigate, setOrderItems, orderItems, orderId }) => {
  const displayOrderId = orderId || 'ORD-PENDING';
  const subtotal = orderItems.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const [exchangeRate, setExchangeRate] = useState<number>(EXCHANGE_RATE_ALL_TO_EUR);
  const [pdfCurrency, setPdfCurrency] = useState<'EUR' | 'ALL'>(
    () => (typeof window !== 'undefined' ? (localStorage.getItem('pdf_currency') as 'EUR' | 'ALL') || 'EUR' : 'EUR')
  );

  // Fetch exchange rate on mount
  useEffect(() => {
    const loadExchangeRate = async () => {
      try {
        const rate = await getExchangeRateALLtoEUR();
        setExchangeRate(rate);
      } catch (err) {
        console.error('Failed to fetch exchange rate:', err);
      }
    };
    void loadExchangeRate();
  }, []);

  // Save currency preference to localStorage
  const handleCurrencyChange = (currency: 'EUR' | 'ALL') => {
    setPdfCurrency(currency);
    if (typeof window !== 'undefined') {
      localStorage.setItem('pdf_currency', currency);
    }
  };

  // Format price based on PDF currency selection (input is now in ALL from database) (input is now in ALL)
  const formatPdfPrice = (allAmount: number): string => {
    if (pdfCurrency === 'EUR') {
      return formatPriceEUR(allAmount);
    }
    return formatPriceALL(allAmount);
  };

  const handleContinue = () => {
    setOrderItems([]);
    onNavigate(Page.CATALOG);
  };

  const downloadInvoicePDF = () => {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const createdAt = new Date();
    const vatRate = 0.2;
    const discountPercent = 0;
    const companyName = 'Nuvetia';
    const ownerName = 'Kleidi Shala';
    const nipt = 'L52110533K';
    const businessAddress = 'Durres Plazh/13, Durres';
    const operatorCode = 'system';
    const paymentMethod = 'Kartmonedha dhe monedha';

    // Format currency based on selected PDF currency
    const currencyName = pdfCurrency === 'EUR' ? 'EUR' : 'LEK';
    const selectedIBAN = pdfCurrency === 'EUR' ? IBAN_EUR : IBAN_ALL;

    // Format currency values (input is now in ALL)
    const formatPdfValue = (allValue: number): string => {
      if (pdfCurrency === 'EUR') {
        return formatPriceEUR(allValue);
      }
      return formatPriceALL(allValue).replace(/ L$/, ` ${currencyName}`);
    };

    // Format quantity - plain number
    const formatQty = (value: number): string => {
      return String(Math.round(value));
    };

    // Format discount - plain percentage
    const formatDiscount = (value: number): string => {
      return value.toFixed(0);
    };

    const margin = 12;
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const contentLeft = margin;
    const contentRight = pageWidth - margin;
    const contentWidth = contentRight - contentLeft;
    const frameInset = 4;
    const safeOrderId = displayOrderId.replace(/[^\w-]+/g, '_');
    const invoiceNumber = `${createdAt.getFullYear()}/${safeOrderId}`;

    const columns: Array<{ key: string; label: string; width: number; align: 'left' | 'right' | 'center' }> = [
      { key: 'product', label: 'Artikulli/ Sherbimi', width: 56, align: 'left' },
      { key: 'unit', label: 'Njesia', width: 14, align: 'center' },
      { key: 'qty', label: 'Sasia', width: 14, align: 'right' },
      { key: 'unitExVat', label: 'Cmimi pa TVSH', width: 24, align: 'right' },
      { key: 'valueExVat', label: 'Vlefta pa TVSH', width: 24, align: 'right' },
      { key: 'vat', label: 'TVSH', width: 16, align: 'right' },
      { key: 'valueWithVat', label: 'Vlefta me TVSH', width: 24, align: 'right' },
      { key: 'discount', label: '% Ulje', width: 14, align: 'right' },
    ];
    const tableWidth = columns.reduce((sum, col) => sum + col.width, 0);
    const tableX = contentLeft + (contentWidth - tableWidth) / 2;

    const invoiceRows = orderItems.map((item) => {
      const quantity = Number(item.quantity || 0);
      const lineWithVat = Number(item.product.price || 0) * quantity;
      const lineExVat = lineWithVat / (1 + vatRate);
      const lineVat = lineWithVat - lineExVat;
      const unitExVat = quantity > 0 ? lineExVat / quantity : 0;

      return {
        product: String(item.product.name || 'Produkt'),
        unit: 'Cope',
        qty: quantity,
        unitExVat,
        valueExVat: lineExVat,
        vat: lineVat,
        valueWithVat: lineWithVat,
        discount: discountPercent,
      };
    });

    const totals = invoiceRows.reduce(
      (acc, row) => ({
        exVat: acc.exVat + row.valueExVat,
        vat: acc.vat + row.vat,
        withVat: acc.withVat + row.valueWithVat,
      }),
      { exVat: 0, vat: 0, withVat: 0 }
    );

    let y = 0;

    const drawFrame = () => {
      doc.setDrawColor(190, 190, 190);
      doc.setLineWidth(0.2);
      doc.rect(
        contentLeft - frameInset,
        margin - frameInset,
        contentWidth + frameInset * 2,
        pageHeight - (margin - frameInset) * 2
      );
    };

    const drawHeader = () => {
      drawFrame();

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(25, 25, 25);
      doc.text(ownerName, contentLeft, 16);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(`NIPT: ${nipt}`, contentLeft, 21);
      doc.text(`Adresa: ${businessAddress}`, contentLeft, 26);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text(companyName.toUpperCase(), contentRight, 16, { align: 'right' });

      // Payment Information Section with Currency and IBAN
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(40, 40, 40);
      doc.text('Informacioni i pageses', contentRight, 26, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(80, 80, 80);
      doc.text(`Monedha: ${currencyName}`, contentRight, 31, { align: 'right' });
      doc.text(`IBAN: ${selectedIBAN}`, contentRight, 36, { align: 'right' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(15);
      doc.text('FATURE', pageWidth / 2, 39, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(`Data: ${dateFormatter.format(createdAt)}`, contentLeft, 52);
      doc.text(`Numri: ${invoiceNumber}`, contentLeft, 57);
      doc.text(`Operatori: ${operatorCode}`, contentLeft, 62);
      doc.text(`Menyra e pageses: ${paymentMethod}`, contentLeft, 67);

      return 74;
    };

    const drawTableHeader = (tableY: number) => {
      doc.setDrawColor(145, 145, 145);
      doc.setLineWidth(0.3);
      doc.line(tableX, tableY - 3, tableX + tableWidth, tableY - 3);
      doc.line(tableX, tableY + 5, tableX + tableWidth, tableY + 5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(40, 40, 40);

      let cursorX = tableX;
      for (const col of columns) {
        const textX =
          col.align === 'left'
            ? cursorX + 1
            : col.align === 'center'
              ? cursorX + col.width / 2
              : cursorX + col.width - 1;
        doc.text(col.label, textX, tableY + 1, {
          align: col.align === 'left' ? 'left' : col.align === 'center' ? 'center' : 'right',
        });
        cursorX += col.width;
      }
    };

    const ensureSpace = (requiredHeight: number) => {
      if (y + requiredHeight <= pageHeight - 36) return;
      doc.addPage();
      y = drawHeader();
      drawTableHeader(y);
      y += 8;
    };

    y = drawHeader();
    drawTableHeader(y);
    y += 8;

    if (invoiceRows.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(100, 100, 100);
      doc.text('Nuk ka artikuj per kete fature.', tableX + 1, y + 2);
      y += 8;
    } else {
      invoiceRows.forEach((row) => {
        const productLines = doc.splitTextToSize(row.product, columns[0].width - 2) as string[];
        const rowHeight = Math.max(8, productLines.length * 4.2 + 2);
        ensureSpace(rowHeight + 2);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(55, 55, 55);

        const rowValues: Record<string, string> = {
          product: row.product,
          unit: row.unit,
          qty: formatQty(row.qty),
          unitExVat: formatPdfValue(row.unitExVat),
          valueExVat: formatPdfValue(row.valueExVat),
          vat: formatPdfValue(row.vat),
          valueWithVat: formatPdfValue(row.valueWithVat),
          discount: formatDiscount(row.discount),
        };

        let cursorX = tableX;
        columns.forEach((col) => {
          if (col.key === 'product') {
            doc.text(productLines, cursorX + 1, y + 1.5);
          } else {
            const textX =
              col.align === 'center' ? cursorX + col.width / 2 : cursorX + col.width - 1;
            doc.text(rowValues[col.key], textX, y + 1.5, {
              align: col.align === 'center' ? 'center' : 'right',
            });
          }
          cursorX += col.width;
        });

        y += rowHeight;
        doc.setDrawColor(180, 180, 180);
        doc.setLineWidth(0.2);
        doc.line(tableX, y - 1.5, tableX + tableWidth, y - 1.5);
      });
    }

    ensureSpace(46);
    y += 6;

    const vatTableX = tableX;
    const vatTableWidth = 94;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(35, 35, 35);
    doc.text('Nivelet e TVSH', vatTableX, y);

    const vatHeadY = y + 8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('TVSH', vatTableX + 2, vatHeadY);
    doc.text('Vlera pa TVSH', vatTableX + 34, vatHeadY);
    doc.text('Vlera e TVSH', vatTableX + 68, vatHeadY);
    doc.setDrawColor(155, 155, 155);
    doc.line(vatTableX, vatHeadY + 3, vatTableX + vatTableWidth, vatHeadY + 3);
    doc.text('20%', vatTableX + 2, vatHeadY + 11);
    doc.text(formatPdfValue(totals.exVat), vatTableX + 34, vatHeadY + 11);
    doc.text(formatPdfValue(totals.vat), vatTableX + 68, vatHeadY + 11);
    doc.line(vatTableX, vatHeadY + 14, vatTableX + vatTableWidth, vatHeadY + 14);

    const totalsX = tableX + tableWidth - 64;
    const totalsY = y + 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Total pa TVSH', totalsX, totalsY);
    doc.text(formatPdfValue(totals.exVat), tableX + tableWidth, totalsY, { align: 'right' });
    doc.text('TVSH', totalsX, totalsY + 7);
    doc.text(formatPdfValue(totals.vat), tableX + tableWidth, totalsY + 7, { align: 'right' });
    doc.text('Total me TVSH', totalsX, totalsY + 14);
    doc.text(formatPdfValue(totals.withVat), tableX + tableWidth, totalsY + 14, { align: 'right' });

    const pageCount = doc.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
      doc.setPage(page);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(115, 115, 115);
      doc.text(`Fature e gjeneruar nga ${companyName}.`, contentLeft, pageHeight - 8);
      doc.text(`Faqe ${page}/${pageCount}`, contentRight, pageHeight - 8, { align: 'right' });
    }

    doc.save(`Invoice_${safeOrderId}.pdf`);
  };

  return (
    <main className="max-w-[1000px] mx-auto px-6 py-12 animate-in fade-in zoom-in-95 duration-500">
      <div className="flex flex-col items-center text-center mb-10">
        <div className="w-24 h-24 bg-emerald-100 rounded-full flex items-center justify-center mb-8 shadow-inner">
          <span className="material-symbols-outlined text-emerald-600 text-5xl">check_circle</span>
        </div>
        <h1 className="text-slate-900 tracking-tight text-4xl font-bold leading-tight pb-2">Porosia u dergua me sukses</h1>
        <p className="text-slate-500 text-lg font-medium leading-normal max-w-xl">
          Porosia juaj <span className="font-bold text-primary">#{displayOrderId}</span> u regjistrua me sukses.
        </p>
      </div>

      <div className="flex flex-wrap justify-center gap-4 mb-12">
        {/* Currency Selector */}
        <div className="flex items-center gap-2 bg-white border-2 border-slate-300 rounded-lg px-4">
          <span className="text-xs font-semibold text-slate-500">Valuta PDF:</span>
          <div className="flex">
            <button
              onClick={() => handleCurrencyChange('EUR')}
              className={`px-3 py-2 text-xs font-bold transition-all focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 ${
                pdfCurrency === 'EUR' 
                  ? 'text-primary' 
                  : 'text-slate-400 hover:text-slate-600'
              }`}
              aria-label="EUR currency"
            >
              EUR
            </button>
            <button
              onClick={() => handleCurrencyChange('ALL')}
              className={`px-3 py-2 text-xs font-bold transition-all focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 ${
                pdfCurrency === 'ALL' 
                  ? 'text-primary' 
                  : 'text-slate-400 hover:text-slate-600'
              }`}
              aria-label="ALL currency"
            >
              ALL
            </button>
          </div>
        </div>
        <button
          onClick={downloadInvoicePDF}
          className="flex min-w-[240px] cursor-pointer items-center justify-center gap-3 rounded-lg h-14 bg-primary text-white text-base font-bold shadow-lg shadow-primary/30 hover:bg-blue-600 transition-all hover:scale-[1.02] active:scale-95 focus:ring-2 focus:ring-primary focus:ring-offset-2"
          aria-label="Shkarko faturen PDF"
        >
          <span className="material-symbols-outlined">picture_as_pdf</span>
          <span>Shkarko faturen PDF</span>
        </button>
        <button
          onClick={handleContinue}
          className="flex min-w-[240px] cursor-pointer items-center justify-center gap-3 rounded-lg h-14 bg-white border-2 border-slate-300 text-slate-900 text-base font-bold transition-all hover:bg-slate-50 hover:border-primary/30 active:scale-95 focus:ring-2 focus:ring-primary focus:ring-offset-2"
          aria-label="Kthehu te katalogu"
        >
          <span className="material-symbols-outlined">shopping_basket</span>
          <span>Kthehu te katalogu</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
            <div className="p-6 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-lg text-slate-900">Detajet e porosise</h3>
            </div>
            <div className="p-8 grid grid-cols-1 sm:grid-cols-2 gap-y-8 gap-x-12">
              <div className="space-y-1">
                <p className="text-slate-500 text-[10px] uppercase font-semibold tracking-widest">Referenca</p>
                <p className="font-bold text-slate-900">{displayOrderId}</p>
              </div>
              <div className="space-y-1">
                <p className="text-slate-500 text-[10px] uppercase font-semibold tracking-widest">Data</p>
                <p className="font-bold text-slate-900">{dateFormatter.format(new Date())}</p>
              </div>
              <div className="space-y-1">
                <p className="text-slate-500 text-[10px] uppercase font-semibold tracking-widest">Monedha</p>
                <p className="font-bold text-slate-900">{pdfCurrency}</p>
              </div>
              <div className="space-y-1">
                <p className="text-slate-500 text-[10px] uppercase font-semibold tracking-widest">Totali i porosise</p>
                <p className="font-bold text-slate-900">{formatPdfPrice(subtotal)}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-8 shadow-sm">
            <h3 className="font-bold text-lg text-slate-900 mb-6">Hapat e radhes</h3>
            <div className="space-y-8">
              <div className="flex gap-5">
                <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 shadow-sm">
                  <span className="material-symbols-outlined text-[24px]">mail</span>
                </div>
                <div className="space-y-1">
                  <p className="font-bold text-sm text-slate-900">Njoftimi me email</p>
                  <p className="text-xs text-slate-500 leading-relaxed">Ekipi i shitjeve mori njoftimin e porosise suaj.</p>
                </div>
              </div>
              <div className="flex gap-5">
                <div className="size-10 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center shrink-0 shadow-sm">
                  <span className="material-symbols-outlined text-[24px]">package_2</span>
                </div>
                <div className="space-y-1">
                  <p className="font-bold text-sm text-slate-900">Pergatitja e porosise</p>
                  <p className="text-xs text-slate-500 leading-relaxed">Artikujt do te paketohen dhe kalojne ne proces dergese.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};

export default OrderSuccess;
