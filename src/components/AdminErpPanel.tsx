import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  CarFront,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Loader2,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  Booking,
  ErpPeriod,
  ExpenseCategory,
  ExpenseEntry,
  Language,
  PaymentMethod,
  Trip,
  UserProfile,
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
  getSeatLayout,
  toLocalDateString,
} from '../utils/availability';
import {
  computeErpSummary,
  computePaymentMethodBreakdown,
  computeVehicleSettlements,
  expensesToCsv,
  isDateInPeriod,
  PAYMENT_METHODS,
  transactionsToCsv,
} from '../utils/erp';
import { ADMIN_PAGE_SIZE, paginateItems } from '../utils/pagination';
import { TablePagination } from './TablePagination';
import type { AdminMutationResult } from './AdminFleetPanel';

type ErpSection = 'ledger' | 'expenses' | 'settlement';

const EXPENSE_CATEGORIES: { key: ExpenseCategory; en: string; my: string }[] = [
  { key: 'Charging', en: 'EV Charging', my: 'အားသွင်းခ' },
  { key: 'Driver', en: 'Driver Allowance', my: 'ယာဉ်မောင်းစရိတ်' },
  { key: 'Toll', en: 'Highway Toll', my: 'အမြန်လမ်းကြေး' },
  { key: 'Maintenance', en: 'Maintenance / Wash', my: 'ပြင်ဆင်/ဆေးခ' },
  { key: 'Gate', en: 'Gate / Office', my: 'ဂိတ်/ရုံးစရိတ်' },
  { key: 'Other', en: 'Other', my: 'အခြား' },
];

interface AdminErpPanelProps {
  currentUser: UserProfile;
  vehicles: Vehicle[];
  trips: Trip[];
  bookings: Booking[];
  expenses: ExpenseEntry[];
  lang: Language;
  t: TranslationStrings;
  onAddExpense: (entry: ExpenseEntry) => void;
  onDeleteExpense: (id: string) => void;
  onConfirmPayment: (booking: Booking) => Promise<AdminMutationResult>;
  onInspectBooking?: (booking: Booking) => void;
}

function downloadCsvFile(filename: string, content: string): void {
  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export const AdminErpPanel: React.FC<AdminErpPanelProps> = ({
  currentUser,
  vehicles,
  trips,
  bookings,
  expenses,
  lang,
  t,
  onAddExpense,
  onDeleteExpense,
  onConfirmPayment,
  onInspectBooking,
}) => {
  const today = toLocalDateString(new Date());
  const [period, setPeriod] = useState<ErpPeriod>('all');
  const [customFrom, setCustomFrom] = useState(today);
  const [customTo, setCustomTo] = useState(today);
  const [section, setSection] = useState<ErpSection>('ledger');

  // Ledger filters & pagination (20 rows/page)
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [payStatusFilter, setPayStatusFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [payMethodFilter, setPayMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [confirmingPayId, setConfirmingPayId] = useState<string | null>(null);
  const [ledgerPage, setLedgerPage] = useState(1);
  const [expensesPage, setExpensesPage] = useState(1);
  const [settlementPage, setSettlementPage] = useState(1);

  // Add Expense form
  const [expDate, setExpDate] = useState(today);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Charging');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expMethod, setExpMethod] = useState<PaymentMethod>('KBZPay');
  const [expVehicleId, setExpVehicleId] = useState('');
  const [expFeedback, setExpFeedback] = useState<string | null>(null);

  const vehicleMap = useMemo(() => {
    const map = new Map<string, Vehicle>();
    for (const v of vehicles) map.set(v.id, v);
    return map;
  }, [vehicles]);

  const periodBookings = useMemo(
    () =>
      bookings.filter((b) =>
        isDateInPeriod(b.date, period, today, customFrom, customTo)
      ),
    [bookings, period, today, customFrom, customTo]
  );

  const periodTrips = useMemo(
    () =>
      trips.filter((tr) =>
        isDateInPeriod(tr.date, period, today, customFrom, customTo)
      ),
    [trips, period, today, customFrom, customTo]
  );

  const periodExpenses = useMemo(
    () =>
      expenses
        .filter((e) =>
          isDateInPeriod(e.date, period, today, customFrom, customTo)
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [expenses, period, today, customFrom, customTo]
  );

  const summary = useMemo(
    () => computeErpSummary(periodBookings, periodExpenses),
    [periodBookings, periodExpenses]
  );

  const paymentBreakdown = useMemo(
    () => computePaymentMethodBreakdown(periodBookings),
    [periodBookings]
  );

  const settlements = useMemo(
    () => computeVehicleSettlements(vehicles, periodTrips, periodBookings, periodExpenses),
    [vehicles, periodTrips, periodBookings, periodExpenses]
  );

  const ledgerRows = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return [...periodBookings]
      .filter((b) => {
        if (payStatusFilter === 'paid' && b.paymentStatus !== 'paid') return false;
        if (payStatusFilter === 'unpaid' && b.paymentStatus === 'paid') return false;
        if (payMethodFilter !== 'all' && b.paymentMethod !== payMethodFilter) return false;
        if (!q) return true;
        const veh = vehicleMap.get(b.vehicleId);
        return (
          b.referenceCode.toLowerCase().includes(q) ||
          b.passengerName.toLowerCase().includes(q) ||
          b.passengerPhone.toLowerCase().includes(q) ||
          (veh?.plateNumber.toLowerCase().includes(q) ?? false) ||
          (veh?.model.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [periodBookings, ledgerSearch, payStatusFilter, payMethodFilter, vehicleMap]);

  const ledgerPagination = useMemo(
    () => paginateItems(ledgerRows, ledgerPage, ADMIN_PAGE_SIZE),
    [ledgerRows, ledgerPage]
  );

  const expensesPagination = useMemo(
    () => paginateItems(periodExpenses, expensesPage, ADMIN_PAGE_SIZE),
    [periodExpenses, expensesPage]
  );

  const settlementPagination = useMemo(
    () => paginateItems(settlements, settlementPage, ADMIN_PAGE_SIZE),
    [settlements, settlementPage]
  );

  const maxMethodGross = useMemo(
    () => Math.max(1, ...paymentBreakdown.map((p) => p.grossMmk)),
    [paymentBreakdown]
  );

  const handleConfirmPay = async (booking: Booking) => {
    setConfirmingPayId(booking.id);
    try {
      await onConfirmPayment(booking);
    } finally {
      setConfirmingPayId(null);
    }
  };

  const handleAddExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(expAmount);
    if (!expDesc.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      setExpFeedback(
        lang === 'my'
          ? 'အသုံးစရိတ် အကြောင်းအရာနှင့် ငွေပမာဏ မှန်ကန်စွာ ဖြည့်ပါ။'
          : 'Enter a description and valid amount greater than 0.'
      );
      return;
    }

    onAddExpense({
      id: `exp-${Date.now()}`,
      date: expDate || today,
      category: expCategory,
      description: expDesc.trim(),
      amountMmk: Math.round(numeric),
      paymentMethod: expMethod,
      vehicleId: expVehicleId || undefined,
      recordedBy: currentUser.email,
      createdAt: new Date().toISOString(),
    });

    setExpDesc('');
    setExpAmount('');
    setExpFeedback(null);
  };

  const renderSeats = (b: Booking) => {
    if (b.type === 'charter') return t.admin.filterCharter;
    const veh = vehicleMap.get(b.vehicleId);
    const layout = veh ? getSeatLayout(veh.layout) : [];
    return b.seatIds.map((id) => layout.find((s) => s.id === id)?.code ?? id).join(', ');
  };

  const categoryLabel = (cat: ExpenseCategory) => {
    const found = EXPENSE_CATEGORIES.find((c) => c.key === cat);
    return found ? (lang === 'my' ? found.my : found.en) : cat;
  };

  return (
    <div className="space-y-5">
      {/* ERP Header Toolbar: Period Selector + Exports + Print */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-[#1E2538] dark:text-white flex items-center gap-2">
              <span className="h-9 w-9 rounded-xl bg-[#FFCE00] text-[#1E2538] flex items-center justify-center shrink-0">
                <Wallet className="h-5 w-5" />
              </span>
              {lang === 'my' ? 'ERP / အရောင်းနှင့် စာရင်းကိုင်စနစ်' : 'ERP Sales & Accounting'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'my'
                ? 'ရောင်းအား၊ ငွေဝင်/ကျန်ငွေ၊ အသုံးစရိတ်နှင့် ယာဉ်မောင်းစာရင်းရှင်းတမ်းများကို တစ်နေရာတည်းတွင် စီမံပါ။'
                : 'Manage sales transactions, cash reconciliation, operating expenses, and vehicle P&L without external spreadsheets.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() =>
                downloadCsvFile(
                  `evernew-transactions-${period}-${today}.csv`,
                  transactionsToCsv(ledgerRows, vehicleMap)
                )
              }
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1E2538] hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border dark:border-slate-700 px-3 text-xs font-bold text-white cursor-pointer interactive-press"
            >
              <Download className="h-3.5 w-3.5 text-[#FFCE00]" />
              {lang === 'my' ? 'အရောင်း CSV' : 'Sales CSV'}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadCsvFile(
                  `evernew-expenses-${period}-${today}.csv`,
                  expensesToCsv(periodExpenses, vehicleMap)
                )
              }
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 text-xs font-bold text-[#1E2538] dark:text-slate-200 cursor-pointer interactive-press"
            >
              <Download className="h-3.5 w-3.5" />
              {lang === 'my' ? 'စရိတ် CSV' : 'Expenses CSV'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-3 text-xs font-extrabold text-[#1E2538] cursor-pointer interactive-press"
            >
              <Printer className="h-3.5 w-3.5" />
              {lang === 'my' ? 'Print / PDF' : 'Print Report'}
            </button>
          </div>
        </div>

        {/* Period Filter Chips */}
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {(
            [
              ['today', lang === 'my' ? 'ယနေ့' : 'Today'],
              ['week', lang === 'my' ? '၇ ရက်' : '7 Days'],
              ['month', lang === 'my' ? '၃၀ ရက်' : '30 Days'],
              ['all', lang === 'my' ? 'အားလုံး' : 'All Time'],
              ['custom', lang === 'my' ? 'ရက်စွဲရွေး' : 'Custom'],
            ] as [ErpPeriod, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setPeriod(key);
                setLedgerPage(1);
                setExpensesPage(1);
                setSettlementPage(1);
              }}
              className={`min-h-[34px] rounded-xl px-3 text-xs font-bold cursor-pointer interactive-press ${
                period === key
                  ? 'bg-[#FFCE00] text-[#1E2538] shadow-xs'
                  : 'bg-[#F5F6FA] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-[#1E2538] dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}

          {period === 'custom' && (
            <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto mt-1 sm:mt-0">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="From date"
                className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-semibold text-slate-900 dark:text-white"
              />
              <span className="text-xs text-slate-400">→</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="To date"
                className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-semibold text-slate-900 dark:text-white"
              />
            </div>
          )}
        </div>
      </section>

      {/* 6 Executive P&L KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="rounded-2xl bg-[#FFCE00] text-[#1E2538] p-4 shadow-xs">
          <p className="text-[11px] font-bold opacity-80">
            {lang === 'my' ? 'စုစုပေါင်း ရောင်းအား' : 'Gross Sales'}
          </p>
          <p className="mt-1 font-mono text-base sm:text-xl font-extrabold tabular-nums">
            {formatMmk(summary.grossSalesMmk)}
          </p>
          <p className="mt-0.5 text-[10px] font-bold opacity-75 tabular-nums">
            {summary.totalBookings} {lang === 'my' ? 'ဘိုကင်' : 'orders'} ·{' '}
            {summary.seatsSold} {lang === 'my' ? 'ခုံ' : 'seats'} · {summary.charterBookingsCount}{' '}
            {lang === 'my' ? 'စင်းလုံးငှား' : 'charter'}
          </p>
        </div>

        <div className="rounded-2xl bg-emerald-600 text-white p-4 shadow-xs">
          <p className="text-[11px] font-bold text-emerald-100">
            {lang === 'my' ? 'လက်ခံရရှိပြီး (Paid)' : 'Collected (Paid)'}
          </p>
          <p className="mt-1 font-mono text-base sm:text-xl font-extrabold tabular-nums">
            {formatMmk(summary.collectedMmk)}
          </p>
          <p className="mt-0.5 text-[10px] font-semibold text-emerald-100">
            {summary.grossSalesMmk > 0
              ? `${Math.round((summary.collectedMmk / summary.grossSalesMmk) * 100)}% collected`
              : '0% collected'}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/70 p-4">
          <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
            {lang === 'my' ? 'ရရန်ကျန်ငွေ (Pending)' : 'Pending Receivables'}
          </p>
          <p className="mt-1 font-mono text-base sm:text-xl font-extrabold text-[#1E2538] dark:text-white tabular-nums">
            {formatMmk(summary.pendingMmk)}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
            {lang === 'my' ? 'ငွေအတည်ပြုရန်ကျန်' : 'Unpaid invoices'}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-red-200/80 dark:border-red-900/70 p-4">
          <p className="text-[11px] font-bold text-red-600 dark:text-red-400 flex items-center gap-1">
            <TrendingDown className="h-3.5 w-3.5" />
            {lang === 'my' ? 'လုပ်ငန်းအသုံးစရိတ်' : 'Operating Expenses'}
          </p>
          <p className="mt-1 font-mono text-base sm:text-xl font-extrabold text-[#1E2538] dark:text-white tabular-nums">
            {formatMmk(summary.expensesMmk)}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
            {periodExpenses.length} {lang === 'my' ? 'မှတ်တမ်း' : 'entries'}
          </p>
        </div>

        <div className="rounded-2xl bg-[#1E2538] dark:bg-slate-800 border border-transparent dark:border-slate-700 text-white p-4">
          <p className="text-[11px] font-bold text-slate-300 flex items-center gap-1">
            <TrendingUp className="h-3.5 w-3.5 text-[#FFCE00]" />
            {lang === 'my' ? 'အသားတင် အမြတ်' : 'Net Cash Profit'}
          </p>
          <p
            className={`mt-1 font-mono text-base sm:text-xl font-extrabold tabular-nums ${
              summary.netProfitMmk >= 0 ? 'text-[#FFCE00]' : 'text-red-400'
            }`}
          >
            {formatMmk(summary.netProfitMmk)}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            {lang === 'my' ? 'လက်ခံငွေ − စရိတ်' : 'Collected − Expenses'}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            {lang === 'my' ? 'ထိုင်ခုံ / စင်းလုံးငှား' : 'Seat vs Charter'}
          </p>
          <p className="mt-1 font-mono text-xs sm:text-sm font-extrabold text-[#1E2538] dark:text-white tabular-nums">
            {formatMmk(summary.seatRevenueMmk)}
          </p>
          <p className="text-[11px] font-mono font-bold text-amber-600 dark:text-[#FFCE00] tabular-nums">
            + {formatMmk(summary.charterRevenueMmk)} {lang === 'my' ? 'ငှား' : 'charter'}
          </p>
        </div>
      </div>

      {/* Payment Method Reconciliation Bars */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm sm:text-base font-extrabold text-[#1E2538] dark:text-white flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[#D97706] dark:text-[#FFCE00]" />
            {lang === 'my' ? 'ငွေပေးချေမှုနည်းလမ်းအလိုက် စာရင်း' : 'Payment Method Reconciliation'}
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'my' ? 'အစိမ်း = Paid · အဝါ = Pending' : 'Green = Paid · Amber = Pending'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {paymentBreakdown.map((pm) => {
            const totalPct = Math.round((pm.grossMmk / maxMethodGross) * 100);
            const paidPct = pm.grossMmk > 0 ? Math.round((pm.paidMmk / pm.grossMmk) * 100) : 0;
            return (
              <div
                key={pm.method}
                className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#1E2538] dark:text-white">
                    {pm.method}
                  </span>
                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                    {pm.count} {lang === 'my' ? 'ခု' : 'tx'}
                  </span>
                </div>
                <p className="font-mono text-sm font-extrabold text-[#1E2538] dark:text-white tabular-nums">
                  {formatMmk(pm.grossMmk)}
                </p>
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full flex rounded-full overflow-hidden transition-all"
                    style={{ width: `${pm.grossMmk > 0 ? Math.max(8, totalPct) : 0}%` }}
                  >
                    <div className="bg-emerald-500 h-full" style={{ width: `${paidPct}%` }} />
                    <div className="bg-[#FFCE00] h-full flex-1" />
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10px] font-bold tabular-nums">
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {formatMmk(pm.paidMmk)}
                  </span>
                  <span className="text-amber-700 dark:text-amber-300">
                    {formatMmk(pm.pendingMmk)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ERP Sub-Section Switcher */}
      <div className="grid grid-cols-3 gap-1.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-1.5 rounded-2xl print:hidden">
        {(
          [
            ['ledger', lang === 'my' ? 'အရောင်းစာရင်း' : 'Transactions', ledgerRows.length],
            ['expenses', lang === 'my' ? 'အသုံးစရိတ်' : 'Expenses', periodExpenses.length],
            ['settlement', lang === 'my' ? 'ကား/ဒရိုင်ဘာ' : 'Fleet P&L', settlements.length],
          ] as [ErpSection, string, number][]
        ).map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={`min-h-[38px] rounded-xl px-2 text-[11px] sm:text-xs font-extrabold cursor-pointer interactive-press flex items-center justify-center gap-1 ${
              section === key
                ? 'bg-[#1E2538] dark:bg-[#FFCE00] text-white dark:text-[#1E2538] shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#1E2538] dark:hover:text-white'
            }`}
          >
            <span className="truncate">{label}</span>
            <span className="opacity-75 tabular-nums">({count})</span>
          </button>
        ))}
      </div>

      {/* SECTION 1: Transactions Ledger */}
      {section === 'ledger' && (
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5 print:hidden">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={ledgerSearch}
                onChange={(e) => {
                  setLedgerSearch(e.target.value);
                  setLedgerPage(1);
                }}
                placeholder={lang === 'my' ? 'ဘိုကင်ကုဒ်၊ အမည်၊ ကားနံပါတ် ရှာရန်...' : 'Search ref, customer, phone, plate...'}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                value={payStatusFilter}
                onChange={(e) => {
                  setPayStatusFilter(e.target.value as 'all' | 'paid' | 'unpaid');
                  setLedgerPage(1);
                }}
                aria-label="Payment status filter"
                className="flex-1 sm:flex-none min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="all">{lang === 'my' ? 'အားလုံး' : 'All Status'}</option>
                <option value="paid">PAID</option>
                <option value="unpaid">UNPAID</option>
              </select>
              <select
                value={payMethodFilter}
                onChange={(e) => {
                  setPayMethodFilter(e.target.value as 'all' | PaymentMethod);
                  setLedgerPage(1);
                }}
                aria-label="Payment method filter"
                className="flex-1 sm:flex-none min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="all">{lang === 'my' ? 'ငွေနည်းလမ်းအားလုံး' : 'All Methods'}</option>
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            {ledgerRows.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {t.admin.noBookings}
              </p>
            ) : (
              <>
                {/* Mobile Zero-Overflow Stacked Cards */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {ledgerPagination.items.map((b) => {
                    const veh = vehicleMap.get(b.vehicleId);
                    const isPaid = b.paymentStatus === 'paid';
                    const busy = confirmingPayId === b.id;
                    return (
                      <div key={b.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-xs font-extrabold text-[#1E2538] dark:text-[#FFCE00]">
                                {b.referenceCode}
                              </span>
                              <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                {b.paymentMethod}
                              </span>
                            </div>
                            <p className="text-sm font-bold text-[#1E2538] dark:text-white truncate mt-0.5">
                              {b.passengerName} · {b.passengerPhone}
                            </p>
                          </div>
                          <span className="font-mono text-sm font-extrabold text-[#1E2538] dark:text-white tabular-nums shrink-0">
                            {formatMmk(b.totalFareMmk)}
                          </span>
                        </div>

                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {getRouteLabel(b.route, lang)} · {b.date} {formatTimeDisplay(b.time)} ·{' '}
                          {veh?.plateNumber ?? b.vehicleId} ({renderSeats(b)})
                        </p>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          {isPaid ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                              <BadgeCheck className="h-3.5 w-3.5" />
                              {t.ticket.statusPaid}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busy || b.status === 'Cancelled'}
                              onClick={() => void handleConfirmPay(b)}
                              className="min-h-[32px] inline-flex items-center gap-1 rounded-lg bg-[#FFCE00] hover:bg-yellow-300 disabled:opacity-45 px-2.5 text-[11px] font-extrabold text-[#1E2538] cursor-pointer"
                            >
                              {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                              {lang === 'my' ? 'ငွေအတည်ပြု' : 'Mark Paid'}
                            </button>
                          )}

                          {onInspectBooking && (
                            <button
                              type="button"
                              onClick={() => onInspectBooking(b)}
                              className="min-h-[32px] inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-[11px] font-bold text-[#1E2538] dark:text-slate-200 cursor-pointer"
                            >
                              {isPaid ? <ReceiptText className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                              {isPaid ? 'Receipt' : 'Invoice'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="px-4 py-3">Ref / Date</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Route / Car</th>
                        <th className="px-4 py-3">Method</th>
                        <th className="px-4 py-3 text-right">Amount</th>
                        <th className="px-4 py-3">Payment</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {ledgerPagination.items.map((b) => {
                        const veh = vehicleMap.get(b.vehicleId);
                        const isPaid = b.paymentStatus === 'paid';
                        const busy = confirmingPayId === b.id;
                        return (
                          <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="px-4 py-3 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => onInspectBooking?.(b)}
                                className="font-mono text-xs font-extrabold text-red-600 dark:text-[#FFCE00] hover:underline cursor-pointer"
                              >
                                {b.referenceCode}
                              </button>
                              <span className="block text-[11px] text-slate-500 tabular-nums">
                                {b.date} · {formatTimeDisplay(b.time)}
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="font-bold text-slate-900 dark:text-white block">
                                {b.passengerName}
                              </span>
                              <span className="text-xs text-slate-500 tabular-nums">
                                {b.passengerPhone}
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                                {getRouteLabel(b.route, lang)}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {veh?.plateNumber ?? b.vehicleId} · {renderSeats(b)}
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-xs font-bold text-slate-700 dark:text-slate-300">
                              {b.paymentMethod}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-right font-mono text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                              {formatMmk(b.totalFareMmk)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {isPaid ? (
                                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                                  <BadgeCheck className="h-3.5 w-3.5" />
                                  PAID
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy || b.status === 'Cancelled'}
                                  onClick={() => void handleConfirmPay(b)}
                                  className="min-h-[30px] inline-flex items-center gap-1 rounded-lg bg-[#FFCE00] hover:bg-yellow-300 disabled:opacity-45 px-2.5 text-[11px] font-extrabold text-[#1E2538] cursor-pointer"
                                >
                                  {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                                  Mark Paid
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <TablePagination
                  page={ledgerPagination.page}
                  totalPages={ledgerPagination.totalPages}
                  totalItems={ledgerPagination.totalItems}
                  startIndex={ledgerPagination.startIndex}
                  endIndex={ledgerPagination.endIndex}
                  pageSize={ADMIN_PAGE_SIZE}
                  lang={lang}
                  onPageChange={setLedgerPage}
                />
              </>
            )}
          </div>
        </section>
      )}

      {/* SECTION 2: Operating Expenses & Petty Cash */}
      {section === 'expenses' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddExpenseSubmit}
            className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3 print:hidden"
          >
            <h3 className="font-display text-sm sm:text-base font-extrabold text-[#1E2538] dark:text-white flex items-center gap-2">
              <Plus className="h-4 w-4 text-red-600 dark:text-[#FFCE00]" />
              {lang === 'my' ? 'အသုံးစရိတ် အသစ်ထည့်သွင်းရန်' : 'Record Operating Expense'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold text-slate-900 dark:text-white"
              />
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-bold text-slate-900 dark:text-white"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {lang === 'my' ? c.my : c.en}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                placeholder={lang === 'my' ? 'အကြောင်းအရာ (ဥပမာ အားသွင်းခ)' : 'Description (e.g. Fast charge)'}
                className="lg:col-span-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs sm:text-sm text-slate-900 dark:text-white"
              />
              <input
                type="number"
                min={100}
                step={100}
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="MMK"
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono text-xs sm:text-sm font-bold text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-bold cursor-pointer interactive-press"
              >
                <Plus className="h-4 w-4" />
                {lang === 'my' ? 'ထည့်မည်' : 'Save Expense'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={expVehicleId}
                onChange={(e) => setExpVehicleId(e.target.value)}
                className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option value="">{lang === 'my' ? 'ရုံး / အထွေထွေ စရိတ်' : 'General / Office Expense'}</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.model} ({v.plateNumber})
                  </option>
                ))}
              </select>
              <select
                value={expMethod}
                onChange={(e) => setExpMethod(e.target.value as PaymentMethod)}
                className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold text-slate-900 dark:text-white"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>

            {expFeedback && (
              <p className="text-xs font-bold text-red-600 dark:text-red-400">{expFeedback}</p>
            )}
          </form>

          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            {periodExpenses.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {lang === 'my' ? 'အသုံးစရိတ် မှတ်တမ်း မရှိသေးပါ။' : 'No expenses recorded in this period.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {expensesPagination.items.map((exp) => {
                  const veh = exp.vehicleId ? vehicleMap.get(exp.vehicleId) : undefined;
                  return (
                    <div
                      key={exp.id}
                      className="p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-red-50 dark:bg-red-950/60 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:text-red-300">
                            {categoryLabel(exp.category)}
                          </span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {exp.date} · {exp.paymentMethod}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-[#1E2538] dark:text-white truncate">
                          {exp.description}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {veh ? `${veh.model} (${veh.plateNumber})` : lang === 'my' ? 'ရုံး / အထွေထွေ' : 'General / Office'} ·{' '}
                          {exp.recordedBy}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-sm font-extrabold text-red-600 dark:text-red-400 tabular-nums">
                          -{formatMmk(exp.amountMmk)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(exp.id)}
                          aria-label={`Delete expense ${exp.description}`}
                          className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/60 text-slate-500 hover:text-red-600 flex items-center justify-center cursor-pointer print:hidden"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <TablePagination
              page={expensesPagination.page}
              totalPages={expensesPagination.totalPages}
              totalItems={expensesPagination.totalItems}
              startIndex={expensesPagination.startIndex}
              endIndex={expensesPagination.endIndex}
              pageSize={ADMIN_PAGE_SIZE}
              lang={lang}
              onPageChange={setExpensesPage}
            />
          </div>
        </div>
      )}

      {/* SECTION 3: Vehicle & Driver Settlement Summary */}
      {section === 'settlement' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {settlementPagination.items.map((row) => (
            <div
              key={row.vehicleId}
              className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white flex items-center gap-2 truncate">
                    <CarFront className="h-4 w-4 text-[#D97706] dark:text-[#FFCE00] shrink-0" />
                    <span className="truncate">{row.vehicleName}</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {row.plateNumber} · {row.driverName}
                  </p>
                </div>
                <span className="rounded-lg bg-[#FFF6CC] dark:bg-[#FFCE00]/15 px-2.5 py-1 text-[11px] font-extrabold text-[#1E2538] dark:text-[#FFCE00] tabular-nums shrink-0">
                  {row.tripsCount} trips
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-[#F5F6FA] dark:bg-slate-800/70 px-3 py-2">
                  <span className="block text-[10px] text-slate-500">
                    {lang === 'my' ? 'ရောင်းရခုံ / ငှား' : 'Seats / Charters'}
                  </span>
                  <span className="font-mono font-extrabold text-[#1E2538] dark:text-white tabular-nums">
                    {row.seatsSold} · {row.chartersCount}
                  </span>
                </div>
                <div className="rounded-xl bg-[#F5F6FA] dark:bg-slate-800/70 px-3 py-2">
                  <span className="block text-[10px] text-slate-500">
                    {lang === 'my' ? 'စုစုပေါင်း ဝင်ငွေ' : 'Gross Revenue'}
                  </span>
                  <span className="font-mono font-extrabold text-[#1E2538] dark:text-white tabular-nums">
                    {formatMmk(row.grossRevenueMmk)}
                  </span>
                </div>
                <div className="rounded-xl bg-red-50/70 dark:bg-red-950/30 px-3 py-2">
                  <span className="block text-[10px] text-red-600 dark:text-red-400">
                    {lang === 'my' ? 'ကားစရိတ်' : 'Expenses'}
                  </span>
                  <span className="font-mono font-extrabold text-red-700 dark:text-red-300 tabular-nums">
                    {formatMmk(row.expensesMmk)}
                  </span>
                </div>
                <div className="rounded-xl bg-[#1E2538] dark:bg-slate-800 border border-transparent dark:border-slate-700 text-white px-3 py-2">
                  <span className="block text-[10px] text-slate-300">
                    {lang === 'my' ? 'အသားတင်' : 'Net'}
                  </span>
                  <span className="font-mono font-extrabold text-[#FFCE00] tabular-nums">
                    {formatMmk(row.netContributionMmk)}
                  </span>
                </div>
              </div>
            </div>
            ))}
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            <TablePagination
              page={settlementPagination.page}
              totalPages={settlementPagination.totalPages}
              totalItems={settlementPagination.totalItems}
              startIndex={settlementPagination.startIndex}
              endIndex={settlementPagination.endIndex}
              pageSize={ADMIN_PAGE_SIZE}
              lang={lang}
              onPageChange={setSettlementPage}
              className="border-t-0"
            />
          </div>
        </div>
      )}
    </div>
  );
};
