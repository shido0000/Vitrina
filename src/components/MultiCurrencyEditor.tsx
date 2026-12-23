import { Plus, Trash2 } from 'lucide-react';
import { formatMoney } from '../lib/api.ts';

export interface PriceDraftRow {
  currency: string;
  amount: string;
}

const SUGGESTED_CURRENCIES = ['USD', 'EUR', 'CUP', 'MLC', 'MXN', 'GBP', 'USDT'];

interface MultiCurrencyEditorProps {
  rows: PriceDraftRow[];
  onChange: (rows: PriceDraftRow[]) => void;
}

const inputClass =
  'w-full rounded-lg border border-[#D8DCE6] bg-white px-3 py-2 text-sm font-mono text-[#0F141C] placeholder:text-[#737E92] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-[#242E42] dark:bg-[#0D1119] dark:text-[#F3F5F9] dark:placeholder:text-[#6E7A90] dark:focus:border-[#3B82F6] dark:focus:ring-[#3B82F6]/25';

export function MultiCurrencyEditor({ rows, onChange }: MultiCurrencyEditorProps) {
  const safeRows: PriceDraftRow[] = rows.length > 0 ? rows : [{ currency: 'USD', amount: '0' }];

  const updateRow = (index: number, patch: Partial<PriceDraftRow>) => {
    const next = safeRows.map((row, idx) => (idx === index ? { ...row, ...patch } : row));
    onChange(next);
  };

  const addCurrency = (currencyCode = '') => {
    const existing = new Set(safeRows.map((r) => r.currency.trim().toUpperCase()));
    const fallbackCode =
      currencyCode || SUGGESTED_CURRENCIES.find((c) => !existing.has(c)) || '';
    if (safeRows.length >= 12) return;
    onChange([...safeRows, { currency: fallbackCode, amount: '' }]);
  };

  const removeRow = (index: number) => {
    if (safeRows.length <= 1) return;
    onChange(safeRows.filter((_, idx) => idx !== index));
  };

  const existingCodes = new Set(safeRows.map((r) => r.currency.trim().toUpperCase()));
  const quickSuggestions = SUGGESTED_CURRENCIES.filter((c) => !existingCodes.has(c));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0]">
            Precios por moneda
          </p>
          <p className="text-[11px] text-[#525B6B] dark:text-[#94A0B5]">
            La primera fila es la moneda principal. Deja el monto en 0 para que la app sea gratuita.
          </p>
        </div>
        <button
          type="button"
          onClick={() => addCurrency('')}
          disabled={safeRows.length >= 12}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DCE6] bg-white px-3 py-1.5 text-xs font-medium text-[#0F141C] hover:bg-[#ECEFF4] dark:border-[#242E42] dark:bg-[#1A2232] dark:text-[#F3F5F9] dark:hover:bg-[#222B3D] disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Agregar moneda</span>
        </button>
      </div>

      <div className="space-y-2">
        {safeRows.map((row, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2.5 items-center">
            <div className="col-span-5 sm:col-span-4">
              <input
                type="text"
                required
                maxLength={8}
                value={row.currency}
                onChange={(e) =>
                  updateRow(idx, {
                    currency: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                  })
                }
                placeholder="USD"
                aria-label={`Moneda ${idx + 1}`}
                className={inputClass}
              />
            </div>
            <div className="col-span-5 sm:col-span-6">
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={row.amount}
                onChange={(e) => updateRow(idx, { amount: e.target.value })}
                placeholder="0.00"
                aria-label={`Precio en ${row.currency || 'moneda'}`}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div className="col-span-2 flex items-center justify-end gap-1.5">
              {idx === 0 ? (
                <span className="text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA] whitespace-nowrap">
                  Base
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => removeRow(idx)}
                  aria-label={`Quitar ${row.currency || 'moneda'}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E5EC] text-[#525B6B] hover:border-[#F5C2C7] hover:text-[#B91C1C] dark:border-[#242E42] dark:text-[#94A0B5] dark:hover:border-rose-500/40 dark:hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {quickSuggestions.length > 0 && safeRows.length < 12 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#525B6B] dark:text-[#94A0B5]">
          <span>Añadir rápido:</span>
          {quickSuggestions.slice(0, 5).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => addCurrency(code)}
              className="font-mono font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              +{code}
            </button>
          ))}
        </div>
      )}

      {safeRows.length > 1 && (
        <p className="text-[11px] text-[#525B6B] dark:text-[#94A0B5]">
          Vista previa:{' '}
          <span className="font-mono text-[#0F141C] dark:text-[#DCE3F0]">
            {safeRows
              .filter((r) => r.currency.trim())
              .map((r) => formatMoney(Number(r.amount || 0), r.currency.trim()))
              .join(' · ')}
          </span>
        </p>
      )}
    </div>
  );
}

export function buildPricesPayload(rows: PriceDraftRow[]) {
  const cleaned = rows
    .map((r) => ({
      currency: r.currency.trim().toUpperCase(),
      amount: Math.max(0, Number(r.amount || 0)),
    }))
    .filter((r) => r.currency.length >= 2);

  if (cleaned.length === 0) {
    return {
      price: 0,
      currency: 'USD',
      prices: [{ currency: 'USD', amount: 0 }],
    };
  }

  return {
    price: cleaned[0].amount,
    currency: cleaned[0].currency,
    prices: cleaned,
  };
}

export function toPriceDraftRows(
  prices?: Array<{ currency: string; amount: number }>,
  fallbackPrice = 0,
  fallbackCurrency = 'USD',
): PriceDraftRow[] {
  if (Array.isArray(prices) && prices.length > 0) {
    return prices.map((p) => ({ currency: p.currency.toUpperCase(), amount: String(p.amount) }));
  }
  return [{ currency: fallbackCurrency.toUpperCase(), amount: String(fallbackPrice) }];
}
