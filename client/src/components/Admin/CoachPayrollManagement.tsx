import React, { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import { getThisMonthRangeHK } from '../../utils/coachDateRange';
import {
  CalculatorIcon,
  DocumentArrowDownIcon,
  BanknotesIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ClockIcon,
} from '@heroicons/react/24/outline';

type PayrollLine = {
  coachClassId?: string;
  coachClass?: string;
  title: string;
  sessionDateYmd?: string;
  sessionDate?: string;
  startTime: string;
  endTime: string;
  locationLabel: string;
  hours: number;
  hourlyRate: number;
  amount: number;
  multiCoach: boolean;
  storeName?: string;
};

type CoachUnpaidRow = {
  coachId: string;
  name: string;
  email: string;
  phone?: string;
  coachPaymentInfo?: string;
  classCount: number;
  totalHours: number;
  totalAmount: number;
  multiCoachClassCount: number;
  classIds: string[];
  lines: PayrollLine[];
};

type PayoutRow = {
  _id: string;
  coach?: { name?: string; email?: string };
  dateFrom: string;
  dateTo: string;
  classCount: number;
  totalAmount: number;
  totalHours?: number;
  settledAt?: string;
  pdfUrl?: string;
  multiCoachClassCount?: number;
  lines?: PayrollLine[];
};

type ViewMode = 'unpaid' | 'paid';

const money = (n: number) =>
  `$${Number(n || 0).toLocaleString('en-HK', { maximumFractionDigits: 2 })}`;

const lineDate = (line: PayrollLine) => {
  if (line.sessionDateYmd) return line.sessionDateYmd;
  if (!line.sessionDate) return '—';
  const d = new Date(line.sessionDate);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Hong_Kong' });
};

const settledLabel = (iso?: string) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('zh-HK', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const CoachPayrollManagement: React.FC = () => {
  const month = useMemo(() => getThisMonthRangeHK(), []);
  const [dateFrom, setDateFrom] = useState(month.from);
  const [dateTo, setDateTo] = useState(month.to);
  const [viewMode, setViewMode] = useState<ViewMode>('unpaid');
  const [summary, setSummary] = useState<{
    coachCount: number;
    classCount: number;
    totalAmount: number;
    coaches: CoachUnpaidRow[];
  } | null>(null);
  const [paidSummary, setPaidSummary] = useState<{
    coachCount: number;
    classCount: number;
    totalAmount: number;
    coaches: CoachUnpaidRow[];
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [payoutsLoading, setPayoutsLoading] = useState(false);

  const loadPayouts = useCallback(
    async (range?: { from: string; to: string }) => {
      setPayoutsLoading(true);
      try {
        const from = range?.from ?? dateFrom;
        const to = range?.to ?? dateTo;
        const res = await api.get('/coach-classes/payouts', {
          params: {
            limit: 100,
            ...(from && to ? { dateFrom: from, dateTo: to } : {}),
          },
        });
        setPayouts(res.data?.payouts || []);
      } catch (e) {
        console.error(e);
        setPayouts([]);
      } finally {
        setPayoutsLoading(false);
      }
    },
    [dateFrom, dateTo]
  );

  useEffect(() => {
    if (viewMode === 'paid') {
      void loadPayouts();
    }
  }, [viewMode, loadPayouts]);

  const runCalculate = async () => {
    setViewMode('unpaid');
    setLoading(true);
    try {
      const res = await api.get('/coach-classes/unpaid-summary', {
        params: { dateFrom, dateTo },
      });
      setSummary({
        coachCount: res.data?.coachCount || 0,
        classCount: res.data?.classCount || 0,
        totalAmount: res.data?.totalAmount || 0,
        coaches: res.data?.coaches || [],
      });
    } catch (e: any) {
      console.error(e);
      alert(e?.response?.data?.message || '一鍵計數失敗');
      setSummary(null);
    } finally {
      setLoading(false);
    }
  };

  const showPaidHistory = async () => {
    setViewMode('paid');
    setSummary(null);
    setLoading(true);
    try {
      const res = await api.get('/coach-classes/paid-summary', {
        params: { dateFrom, dateTo },
      });
      setPaidSummary({
        coachCount: res.data?.coachCount || 0,
        classCount: res.data?.classCount || 0,
        totalAmount: res.data?.totalAmount || 0,
        coaches: res.data?.coaches || [],
      });
      await loadPayouts({ from: dateFrom, to: dateTo });
    } catch (e: any) {
      console.error(e);
      alert(e?.response?.data?.message || '讀取已付款失敗');
      setPaidSummary(null);
    } finally {
      setLoading(false);
    }
  };

  /** 已逐堂標記付款 → 合併成一張月結 PDF（唔再入會計） */
  const exportPaidPdf = async (row: CoachUnpaidRow) => {
    if (
      !window.confirm(
        `為「${row.name}」匯總已付款課堂出 PDF？\n期間 ${dateFrom} ～ ${dateTo}\n${row.classCount} 堂 · 合計 ${money(
          row.totalAmount
        )}\n\n課堂已標記付款，此步驟只合併明細，唔會重複入會計。`
      )
    ) {
      return;
    }

    setExportingId(row.coachId);
    try {
      const res = await api.post('/coach-classes/export-paid-coach', {
        coachId: row.coachId,
        dateFrom,
        dateTo,
        classIds: row.classIds,
      });
      alert(res.data?.message || '已產生 PDF');
      if (res.data?.payout?._id) {
        await downloadPdf(res.data.payout._id);
      }
      await showPaidHistory();
    } catch (e: any) {
      console.error(e);
      alert(e?.response?.data?.message || '匯總 PDF 失敗');
    } finally {
      setExportingId(null);
    }
  };

  const settleCoach = async (row: CoachUnpaidRow) => {
    const multiNote =
      row.multiCoachClassCount > 0
        ? `\n注意：其中 ${row.multiCoachClassCount} 堂為多教練課堂，確認後會整堂標為已付。`
        : '';
    if (
      !window.confirm(
        `確認結算「${row.name}」？\n期間 ${dateFrom} ～ ${dateTo}\n${row.classCount} 堂 · 合計 ${money(
          row.totalAmount
        )}${multiNote}\n\n完成後會標記已付款、寫入會計，並產生 PDF 明細。`
      )
    ) {
      return;
    }

    setSettlingId(row.coachId);
    try {
      const res = await api.post('/coach-classes/settle-coach', {
        coachId: row.coachId,
        dateFrom,
        dateTo,
        classIds: row.classIds,
      });
      alert(res.data?.message || '結算完成');
      if (res.data?.payout?._id) {
        await downloadPdf(res.data.payout._id);
      }
      await runCalculate();
      await loadPayouts();
    } catch (e: any) {
      console.error(e);
      alert(e?.response?.data?.message || '結算失敗');
    } finally {
      setSettlingId(null);
    }
  };

  const downloadPdf = async (payoutId: string) => {
    try {
      const res = await api.get(`/coach-classes/payouts/${payoutId}/pdf`, {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `coach-payout-${payoutId}.pdf`;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      console.error(e);
      alert(e?.response?.data?.message || '下載 PDF 失敗');
    }
  };

  const resetThisMonth = () => {
    const r = getThisMonthRangeHK();
    setDateFrom(r.from);
    setDateTo(r.to);
  };

  const paidTotals = useMemo(() => {
    if (paidSummary) {
      return {
        coachCount: paidSummary.coachCount,
        classCount: paidSummary.classCount,
        amount: paidSummary.totalAmount,
        payoutCount: payouts.length,
      };
    }
    return {
      coachCount: 0,
      classCount: payouts.reduce((s, p) => s + (p.classCount || 0), 0),
      amount: payouts.reduce((s, p) => s + (Number(p.totalAmount) || 0), 0),
      payoutCount: payouts.length,
    };
  }, [paidSummary, payouts]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <BanknotesIcon className="w-6 h-6 text-violet-600" />
            教練薪資結算
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            建議用「一鍵計數 → 找數並出 PDF」。若已逐堂標記付款，可按「只顯示已付款」再「匯總出 PDF」合併成月結單。
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white p-4">
        <label className="text-sm text-gray-600">期間</label>
        <input
          type="date"
          value={dateFrom}
          max={dateTo || undefined}
          onChange={(e) => setDateFrom(e.target.value)}
          className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm"
        />
        <span className="text-gray-400">至</span>
        <input
          type="date"
          value={dateTo}
          min={dateFrom || undefined}
          onChange={(e) => setDateTo(e.target.value)}
          className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm"
        />
        <button
          type="button"
          onClick={resetThisMonth}
          className="text-xs text-violet-700 hover:underline"
        >
          本月
        </button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={showPaidHistory}
            disabled={payoutsLoading || !dateFrom || !dateTo}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium border disabled:opacity-50 ${
              viewMode === 'paid'
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            <ClockIcon className="w-4 h-4" />
            {payoutsLoading && viewMode === 'paid' ? '載入中…' : '只顯示已付款'}
          </button>
          <button
            type="button"
            onClick={runCalculate}
            disabled={loading || !dateFrom || !dateTo}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm text-white disabled:opacity-50 ${
              viewMode === 'unpaid'
                ? 'bg-violet-600 hover:bg-violet-700'
                : 'bg-violet-500 hover:bg-violet-600'
            }`}
          >
            <CalculatorIcon className="w-4 h-4" />
            {loading ? '計算中…' : '一鍵計數'}
          </button>
        </div>
      </div>

      {viewMode === 'unpaid' && summary && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-violet-100 bg-violet-50 px-4 py-3">
              <div className="text-xs text-violet-700">未付教練</div>
              <div className="text-2xl font-bold text-violet-900">{summary.coachCount}</div>
            </div>
            <div className="rounded-xl border border-violet-100 bg-violet-50 px-4 py-3">
              <div className="text-xs text-violet-700">未付課堂</div>
              <div className="text-2xl font-bold text-violet-900">{summary.classCount}</div>
            </div>
            <div className="rounded-xl border border-violet-100 bg-violet-50 px-4 py-3">
              <div className="text-xs text-violet-700">應付合計</div>
              <div className="text-2xl font-bold text-violet-900">{money(summary.totalAmount)}</div>
            </div>
          </div>

          {summary.coaches.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-10 text-center text-sm text-gray-500">
              此期間沒有未付款課堂
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs text-gray-500 uppercase tracking-wide">
                  <tr>
                    <th className="px-4 py-3">教練</th>
                    <th className="px-4 py-3 text-right">堂數</th>
                    <th className="px-4 py-3 text-right">時數</th>
                    <th className="px-4 py-3 text-right">應付</th>
                    <th className="px-4 py-3 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {summary.coaches.map((row) => {
                    const open = Boolean(expanded[row.coachId]);
                    return (
                      <React.Fragment key={row.coachId}>
                        <tr className="hover:bg-gray-50/80">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 font-medium text-gray-900"
                              onClick={() =>
                                setExpanded((s) => ({ ...s, [row.coachId]: !open }))
                              }
                            >
                              {open ? (
                                <ChevronUpIcon className="w-4 h-4 text-gray-400" />
                              ) : (
                                <ChevronDownIcon className="w-4 h-4 text-gray-400" />
                              )}
                              {row.name}
                            </button>
                            <div className="text-xs text-gray-500 ml-5">
                              {row.email}
                              {row.multiCoachClassCount > 0 && (
                                <span className="ml-2 text-amber-700">
                                  · {row.multiCoachClassCount} 堂多教練
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">{row.classCount}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{row.totalHours}</td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums">
                            {money(row.totalAmount)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              disabled={settlingId === row.coachId}
                              onClick={() => settleCoach(row)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <DocumentArrowDownIcon className="w-4 h-4" />
                              {settlingId === row.coachId ? '結算中…' : '找數並出 PDF'}
                            </button>
                          </td>
                        </tr>
                        {open && (
                          <tr className="bg-slate-50">
                            <td colSpan={5} className="px-4 py-3">
                              <table className="min-w-full text-xs">
                                <thead>
                                  <tr className="text-gray-500">
                                    <th className="py-1 text-left font-medium">日期</th>
                                    <th className="py-1 text-left font-medium">時間</th>
                                    <th className="py-1 text-left font-medium">課堂</th>
                                    <th className="py-1 text-right font-medium">時數</th>
                                    <th className="py-1 text-right font-medium">金額</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {row.lines.map((line) => (
                                    <tr
                                      key={line.coachClassId || line.coachClass}
                                      className="border-t border-gray-100"
                                    >
                                      <td className="py-1.5">{lineDate(line)}</td>
                                      <td className="py-1.5">
                                        {line.startTime}–{line.endTime}
                                      </td>
                                      <td className="py-1.5">
                                        {line.title}
                                        {line.multiCoach && (
                                          <span className="ml-1 text-amber-700">（多教練）</span>
                                        )}
                                        {line.locationLabel && (
                                          <div className="text-gray-400">{line.locationLabel}</div>
                                        )}
                                      </td>
                                      <td className="py-1.5 text-right tabular-nums">{line.hours}</td>
                                      <td className="py-1.5 text-right tabular-nums">
                                        {money(line.amount)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {viewMode === 'paid' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3">
              <div className="text-xs text-emerald-700">已付教練</div>
              <div className="text-2xl font-bold text-emerald-900">{paidTotals.coachCount}</div>
            </div>
            <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3">
              <div className="text-xs text-emerald-700">已付課堂</div>
              <div className="text-2xl font-bold text-emerald-900">{paidTotals.classCount}</div>
            </div>
            <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3">
              <div className="text-xs text-emerald-700">已付合計</div>
              <div className="text-2xl font-bold text-emerald-900">{money(paidTotals.amount)}</div>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">
                已付款課堂（按教練 · {dateFrom} ～ {dateTo}）
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                逐堂標記付款後，喺呢度按教練「匯總出 PDF」合併成一張月結單。
              </p>
            </div>

            {loading ? (
              <div className="text-sm text-gray-500">載入中…</div>
            ) : !paidSummary || paidSummary.coaches.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-10 text-center text-sm text-gray-500">
                此期間沒有已付款課堂
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 text-left text-xs text-gray-500 uppercase tracking-wide">
                    <tr>
                      <th className="px-4 py-3">教練</th>
                      <th className="px-4 py-3 text-right">堂數</th>
                      <th className="px-4 py-3 text-right">時數</th>
                      <th className="px-4 py-3 text-right">已付</th>
                      <th className="px-4 py-3 text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {paidSummary.coaches.map((row) => {
                      const open = Boolean(expanded[`paid-${row.coachId}`]);
                      return (
                        <React.Fragment key={row.coachId}>
                          <tr className="hover:bg-gray-50/80">
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                className="inline-flex items-center gap-1 font-medium text-gray-900"
                                onClick={() =>
                                  setExpanded((s) => ({
                                    ...s,
                                    [`paid-${row.coachId}`]: !open,
                                  }))
                                }
                              >
                                {open ? (
                                  <ChevronUpIcon className="w-4 h-4 text-gray-400" />
                                ) : (
                                  <ChevronDownIcon className="w-4 h-4 text-gray-400" />
                                )}
                                {row.name}
                              </button>
                              <div className="text-xs text-gray-500 ml-5">{row.email}</div>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">{row.classCount}</td>
                            <td className="px-4 py-3 text-right tabular-nums">{row.totalHours}</td>
                            <td className="px-4 py-3 text-right font-semibold tabular-nums">
                              {money(row.totalAmount)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                disabled={exportingId === row.coachId}
                                onClick={() => exportPaidPdf(row)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <DocumentArrowDownIcon className="w-4 h-4" />
                                {exportingId === row.coachId ? '產生中…' : '匯總出 PDF'}
                              </button>
                            </td>
                          </tr>
                          {open && (
                            <tr className="bg-emerald-50/40">
                              <td colSpan={5} className="px-4 py-3">
                                <table className="min-w-full text-xs">
                                  <thead>
                                    <tr className="text-gray-500">
                                      <th className="py-1 text-left font-medium">日期</th>
                                      <th className="py-1 text-left font-medium">時間</th>
                                      <th className="py-1 text-left font-medium">課堂</th>
                                      <th className="py-1 text-right font-medium">時數</th>
                                      <th className="py-1 text-right font-medium">金額</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {row.lines.map((line) => (
                                      <tr
                                        key={line.coachClassId || line.coachClass}
                                        className="border-t border-emerald-100"
                                      >
                                        <td className="py-1.5">{lineDate(line)}</td>
                                        <td className="py-1.5">
                                          {line.startTime}–{line.endTime}
                                        </td>
                                        <td className="py-1.5">
                                          {line.title}
                                          {line.locationLabel && (
                                            <div className="text-gray-400">{line.locationLabel}</div>
                                          )}
                                        </td>
                                        <td className="py-1.5 text-right tabular-nums">
                                          {line.hours}
                                        </td>
                                        <td className="py-1.5 text-right tabular-nums">
                                          {money(line.amount)}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <h3 className="text-sm font-semibold text-gray-900">
            已產生嘅結算 PDF（{paidTotals.payoutCount}）
          </h3>

          {payoutsLoading ? (
            <div className="text-sm text-gray-500">載入中…</div>
          ) : payouts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-8 text-center text-sm text-gray-500">
              未有結算 PDF。上面「匯總出 PDF」後會出現喺呢度。
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs text-gray-500 uppercase tracking-wide">
                  <tr>
                    <th className="px-4 py-3">教練</th>
                    <th className="px-4 py-3">結算期間</th>
                    <th className="px-4 py-3">找數時間</th>
                    <th className="px-4 py-3 text-right">堂數</th>
                    <th className="px-4 py-3 text-right">金額</th>
                    <th className="px-4 py-3 text-right">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {payouts.map((p) => {
                    const open = Boolean(expanded[`payout-${p._id}`]);
                    const lines = Array.isArray(p.lines) ? p.lines : [];
                    return (
                      <React.Fragment key={p._id}>
                        <tr className="hover:bg-gray-50/80">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 font-medium text-gray-900"
                              onClick={() =>
                                setExpanded((s) => ({
                                  ...s,
                                  [`payout-${p._id}`]: !open,
                                }))
                              }
                              disabled={lines.length === 0}
                            >
                              {lines.length > 0 ? (
                                open ? (
                                  <ChevronUpIcon className="w-4 h-4 text-gray-400" />
                                ) : (
                                  <ChevronDownIcon className="w-4 h-4 text-gray-400" />
                                )
                              ) : (
                                <span className="w-4" />
                              )}
                              {p.coach?.name || '—'}
                            </button>
                            {p.coach?.email && (
                              <div className="text-xs text-gray-500 ml-5">{p.coach.email}</div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-gray-600">
                            {p.dateFrom} ～ {p.dateTo}
                          </td>
                          <td className="px-4 py-3 text-gray-600 text-xs">
                            {settledLabel(p.settledAt)}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">{p.classCount}</td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums">
                            {money(p.totalAmount)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => downloadPdf(p._id)}
                              className="inline-flex items-center gap-1 text-violet-700 hover:underline text-xs"
                            >
                              <DocumentArrowDownIcon className="w-4 h-4" />
                              下載
                            </button>
                          </td>
                        </tr>
                        {open && lines.length > 0 && (
                          <tr className="bg-emerald-50/40">
                            <td colSpan={6} className="px-4 py-3">
                              <table className="min-w-full text-xs">
                                <thead>
                                  <tr className="text-gray-500">
                                    <th className="py-1 text-left font-medium">日期</th>
                                    <th className="py-1 text-left font-medium">時間</th>
                                    <th className="py-1 text-left font-medium">課堂</th>
                                    <th className="py-1 text-right font-medium">時數</th>
                                    <th className="py-1 text-right font-medium">金額</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {lines.map((line, idx) => (
                                    <tr
                                      key={`${p._id}-${line.coachClass || idx}`}
                                      className="border-t border-emerald-100"
                                    >
                                      <td className="py-1.5">{lineDate(line)}</td>
                                      <td className="py-1.5">
                                        {line.startTime}–{line.endTime}
                                      </td>
                                      <td className="py-1.5">
                                        {line.title}
                                        {line.multiCoach && (
                                          <span className="ml-1 text-amber-700">（多教練）</span>
                                        )}
                                        {line.locationLabel && (
                                          <div className="text-gray-400">{line.locationLabel}</div>
                                        )}
                                      </td>
                                      <td className="py-1.5 text-right tabular-nums">{line.hours}</td>
                                      <td className="py-1.5 text-right tabular-nums">
                                        {money(line.amount)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CoachPayrollManagement;
