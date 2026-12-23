import { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Play } from 'lucide-react';
import type { ValidationCheckResult } from '../types/travel';
import { formatDurationMs } from '../utils/exportPlan';

interface ValidationReport {
  ranAt: string;
  total: number;
  passed: number;
  failed: number;
  results: ValidationCheckResult[];
}

type FilterCategory = 'all' | ValidationCheckResult['category'];

const FILTER_OPTIONS: Array<{ id: FilterCategory; label: string }> = [
  { id: 'all', label: 'All Checks' },
  { id: 'validation', label: 'Validation' },
  { id: 'checkpoint', label: 'Checkpointing' },
  { id: 'workflow', label: 'Workflow' },
  { id: 'error-handling', label: 'Safety' },
  { id: 'api', label: 'API Config' },
];

export function ValidationView() {
  const [report, setReport] = useState<ValidationReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterCategory>('all');

  const handleRunSuite = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/validation/run', { method: 'POST' });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Validation run failed.');
      }
      setReport(data as ValidationReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute validation checks.');
    } finally {
      setLoading(false);
    }
  };

  const filteredResults =
    report?.results.filter((item) => filter === 'all' || item.category === filter) ?? [];

  return (
    <div className="max-w-6xl mx-auto px-6 lg:px-10 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Objective 05 · Verification &amp; Reliability
          </p>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            System Validation Suite
          </h1>
          <p className="mt-2 text-sm text-slate-600 max-w-2xl leading-relaxed">
            Run live checks against the backend server covering schema boundaries, date chronology,
            thread identifier sanitization, atomic checkpoint round-trips, and API configuration.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRunSuite}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Running Checks
            </>
          ) : (
            <>
              <Play className="w-4 h-4" aria-hidden="true" />
              Run Validation Suite
            </>
          )}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!report && !loading ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Ready to run live checks</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Execute the automated backend verification suite to confirm input guards, thread
            persistence, and agent topology are operating cleanly.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={handleRunSuite}
              className="px-4 py-2 text-sm font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
            >
              Start Verification
            </button>
          </div>
        </div>
      ) : null}

      {report && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-lg border border-slate-200 bg-white">
            <div className="p-5">
              <div className="text-xs text-slate-500">Total Checks</div>
              <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
                {report.total}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Passed</div>
              <div className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">
                {report.passed}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Failed</div>
              <div
                className={`mt-1 text-2xl font-semibold tabular-nums ${
                  report.failed > 0 ? 'text-red-700' : 'text-slate-900'
                }`}
              >
                {report.failed}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Last Executed</div>
              <div className="mt-1 text-sm font-mono font-medium text-slate-900 tabular-nums">
                {new Date(report.ranAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Test Name</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Result Details</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredResults.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 align-top">
                      <div className="font-medium text-slate-900">{item.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{item.description}</div>
                    </td>
                    <td className="py-3.5 px-4 align-top text-xs text-slate-600 capitalize whitespace-nowrap">
                      {item.category.replace('-', ' ')}
                    </td>
                    <td className="py-3.5 px-4 align-top text-xs text-slate-700 font-mono leading-relaxed">
                      {item.details}
                    </td>
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      {item.status === 'passed' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Passed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
                          <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          Failed
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDurationMs(item.durationMs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
