import React, { useState } from 'react';
import {
  Play,
  RotateCw,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Check,
  Download,
  AlertTriangle,
  Database,
} from 'lucide-react';
import { ConsoleStatusResponse, FlushResponse } from '../types';
import { consoleApi } from '../api';

interface SpoolTabProps {
  status: ConsoleStatusResponse | null;
  onTriggerFlush: () => Promise<FlushResponse | void>;
  isFlushing: boolean;
  lastFlushResult: FlushResponse | null;
  onRefresh: () => void;
}

export const SpoolTab: React.FC<SpoolTabProps> = ({
  status,
  onTriggerFlush,
  isFlushing,
  lastFlushResult,
  onRefresh,
}) => {
  const [localFeedback, setLocalFeedback] = useState<FlushResponse | null>(null);

  const pending = status?.pending ?? status?.spool?.pending ?? 0;
  const maxRecords = status?.spool?.max_records ?? 100000;
  const flushBatch = status?.spool?.flush_max_records || 20;
  const flushInterval = status?.spool?.flush_interval_seconds || 5.0;
  const storageMode = status?.storage_mode || 'databricks';
  const isLocal = storageMode === 'local';
  const databricksConfigured = status?.databricks_configured ?? false;
  const lastFlush = status?.last_flush;

  const capacityPct = maxRecords > 0 ? Math.min(100, Math.round((pending / maxRecords) * 100)) : 0;

  const handleFlushClick = async () => {
    try {
      const res = await onTriggerFlush();
      if (res) {
        setLocalFeedback(res);
      }
    } catch {
      // handled in parent
    }
  };

  const activeFeedback = localFeedback || lastFlushResult;

  return (
    <div className="space-y-6">
      {/* 1. Large Hero Metric: Spool Queue Depth & Export/Flush Controls */}
      <div className="bg-[#12181f] border border-[#1e2630] rounded-xl p-6 shadow-none relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-[#1e2630] pb-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#9aa8b7] uppercase tracking-wider">
                Durable Spool Queue Depth
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                isLocal
                  ? 'bg-[#18212b] text-[#fbbf24] border-[#fbbf24]/30'
                  : 'bg-emerald-950/30 text-[#34d399] border-emerald-800/40'
              }`}>
                {isLocal ? 'Local Storage (Cloud Flush Paused)' : 'Cloud Streaming Active'}
              </span>
            </div>

            <div className="mt-2 flex items-baseline gap-3">
              <span className="text-4xl sm:text-5xl font-extrabold font-mono text-[#e8eef5] tracking-tight">
                {pending.toLocaleString()}
              </span>
              <span className="text-sm text-[#9aa8b7]">
                pending records / {maxRecords > 0 ? `${maxRecords.toLocaleString()} max buffer` : 'unlimited retention'}
              </span>
            </div>

            <p className="text-xs text-[#9aa8b7] mt-2 max-w-xl leading-relaxed">
              Inbound payloads are durably committed to disk-backed SQLite before returning HTTP 200. Records survive restarts, power loss, and warehouse outages.
            </p>
          </div>

          {/* Action Button Group */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Export Snapshot JSONL */}
            <button
              onClick={() => consoleApi.downloadSpoolExport('jsonl')}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#18212b] hover:bg-[#202c39] border border-[#1e2630] text-[#e8eef5] text-xs font-semibold transition-all"
              title="Download snapshot of all buffered records as newline-delimited JSON"
            >
              <Download className="w-4 h-4 text-[#34d399]" />
              <span>Export Snapshot (JSONL)</span>
            </button>

            {/* Export Snapshot SQLite */}
            <button
              onClick={() => consoleApi.downloadSpoolExport('sqlite')}
              className="flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#18212b] hover:bg-[#202c39] border border-[#1e2630] text-[#9aa8b7] hover:text-[#e8eef5] text-xs font-semibold transition-all"
              title="Download SQLite database snapshot"
            >
              <Database className="w-3.5 h-3.5 text-[#fbbf24]" />
              <span>.db</span>
            </button>

            {/* Flush to Cloud Button */}
            <button
              onClick={handleFlushClick}
              disabled={isFlushing || (!databricksConfigured && !isLocal)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold transition-all ${
                isLocal
                  ? 'bg-[#18212b] hover:bg-[#202c39] text-[#fbbf24] border border-[#fbbf24]/30'
                  : 'bg-[#34d399] hover:bg-[#2ecc8f] text-slate-950 shadow-none'
              } disabled:opacity-50`}
              title={
                isLocal
                  ? 'Local mode active: click to test flush cycle (spool records retained)'
                  : !databricksConfigured
                  ? 'Databricks credentials not configured in server environment'
                  : 'Trigger immediate flush cycle to Databricks SQL'
              }
            >
              {isFlushing ? (
                <RotateCw className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              <span>{isFlushing ? 'Flushing Spool...' : isLocal ? 'Flush (Local Test)' : 'Flush to Cloud Now'}</span>
            </button>

            {/* Refresh */}
            <button
              onClick={onRefresh}
              className="p-2.5 rounded-lg bg-[#18212b] hover:bg-[#202c39] border border-[#1e2630] text-[#9aa8b7] hover:text-[#e8eef5] transition-colors"
              title="Refresh queue status"
            >
              <RotateCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Warning Banners if in Local mode or Databricks unconfigured */}
        {isLocal && (
          <div className="mt-4 p-3 rounded-lg bg-[#18212b] border border-[#fbbf24]/30 flex items-center gap-2.5 text-xs text-[#fbbf24]">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#fbbf24]" />
            <span>
              <strong>Local Mode Active:</strong> Cloud background flushing is paused. Telemetry is saved to local SQLite spool only. Switch to Cloud mode or click Flush to test.
            </span>
          </div>
        )}

        {!isLocal && !databricksConfigured && (
          <div className="mt-4 p-3 rounded-lg bg-[#18212b] border border-[#fb7185]/30 flex items-center gap-2.5 text-xs text-[#fb7185]">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#fb7185]" />
            <span>
              <strong>Databricks Not Configured:</strong> Cloud flush requires DATABRICKS_HOST and DATABRICKS_TOKEN in server/.env. Telemetry will remain safely in spool queue.
            </span>
          </div>
        )}

        {/* Flush Result Alert Banner */}
        {activeFeedback && (
          <div className={`mt-4 p-4 rounded-xl border flex items-start gap-3 transition-all ${
            activeFeedback.status === 'ok' || activeFeedback.status === 'success'
              ? 'bg-[#18212b] border-emerald-500/30 text-[#34d399]'
              : 'bg-[#18212b] border-rose-500/30 text-[#fb7185]'
          }`}>
            <CheckCircle2 className="w-5 h-5 text-[#34d399] shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-semibold text-[#e8eef5]">
                Flush Cycle Result: {activeFeedback.message}
              </p>
              <div className="flex flex-wrap items-center gap-4 mt-1 font-mono text-[11px] text-[#9aa8b7]">
                <span>Storage Mode: <strong className="text-[#e8eef5] capitalize">{activeFeedback.storage_mode || activeFeedback.mode}</strong></span>
                <span>Inserted: <strong className="text-[#34d399]">{activeFeedback.inserted ?? activeFeedback.flushed ?? 0}</strong></span>
                <span>Failed: <strong className="text-[#fb7185]">{activeFeedback.failed ?? 0}</strong></span>
                <span>Queue Pending: <strong className="text-[#e8eef5]">{activeFeedback.pending_remaining ?? activeFeedback.pending ?? 0}</strong></span>
              </div>
            </div>
          </div>
        )}

        {/* Capacity Bar & Metrics Grid */}
        <div className="mt-6 space-y-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#e8eef5]">
              Spool Buffer Capacity
            </span>
            <span className="font-mono text-[#9aa8b7]">
              <strong className="text-[#34d399]">{pending.toLocaleString()}</strong> / {maxRecords.toLocaleString()} records ({capacityPct}%)
            </span>
          </div>

          <div className="w-full bg-[#070a0f] rounded-full h-2 overflow-hidden border border-[#1e2630]">
            <div
              className={`h-full transition-all duration-300 ${
                capacityPct > 85 ? 'bg-[#fb7185]' : capacityPct > 50 ? 'bg-[#fbbf24]' : 'bg-[#34d399]'
              }`}
              style={{ width: `${Math.max(1, capacityPct)}%` }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
            <div className="bg-[#18212b] p-3 rounded-lg border border-[#1e2630]">
              <span className="text-[11px] text-[#9aa8b7] block">Pending In Queue</span>
              <span className="font-mono text-base font-bold text-[#e8eef5]">{pending}</span>
            </div>

            <div className="bg-[#18212b] p-3 rounded-lg border border-[#1e2630]">
              <span className="text-[11px] text-[#9aa8b7] block">Batch Limit</span>
              <span className="font-mono text-base font-bold text-[#e8eef5]">{flushBatch} records</span>
            </div>

            <div className="bg-[#18212b] p-3 rounded-lg border border-[#1e2630]">
              <span className="text-[11px] text-[#9aa8b7] block">Flush Interval</span>
              <span className="font-mono text-base font-bold text-[#e8eef5]">{flushInterval}s</span>
            </div>

            <div className="bg-[#18212b] p-3 rounded-lg border border-[#1e2630]">
              <span className="text-[11px] text-[#9aa8b7] block">Storage Target</span>
              <span className={`font-mono text-base font-bold capitalize ${
                storageMode === 'local' ? 'text-[#fbbf24]' : 'text-[#34d399]'
              }`}>
                {storageMode}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Last Flush & Architectural Guarantees */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Last Flush Details */}
        <div className="bg-[#12181f] border border-[#1e2630] rounded-xl p-5 shadow-none space-y-3">
          <div className="flex items-center gap-2 border-b border-[#1e2630] pb-3">
            <Clock className="w-4 h-4 text-[#34d399]" />
            <h3 className="text-xs font-bold text-[#e8eef5] uppercase tracking-wider">
              Last Background Flush Outcome
            </h3>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-[#1e2630]">
              <span className="text-[#9aa8b7]">Timestamp:</span>
              <span className="font-mono text-[#e8eef5]">{lastFlush?.time || 'No flush executed yet'}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#1e2630]">
              <span className="text-[#9aa8b7]">Status:</span>
              <span className="font-mono">
                {lastFlush?.success === true ? (
                  <span className="text-[#34d399] font-semibold">Success</span>
                ) : lastFlush?.success === false ? (
                  <span className="text-[#fb7185] font-semibold">Failed</span>
                ) : (
                  <span className="text-[#9aa8b7]">Idle</span>
                )}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#1e2630]">
              <span className="text-[#9aa8b7]">Records Inserted:</span>
              <span className="font-mono text-[#34d399] font-semibold">{lastFlush?.inserted ?? 0}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[#9aa8b7]">Records Failed:</span>
              <span className="font-mono text-[#fb7185] font-semibold">{lastFlush?.failed ?? 0}</span>
            </div>
          </div>
        </div>

        {/* Fault-Tolerant Ingest Guarantees */}
        <div className="bg-[#12181f] border border-[#1e2630] rounded-xl p-5 shadow-none space-y-3">
          <div className="flex items-center gap-2 border-b border-[#1e2630] pb-3">
            <ShieldCheck className="w-4 h-4 text-[#34d399]" />
            <h3 className="text-xs font-bold text-[#e8eef5] uppercase tracking-wider">
              Fault-Tolerant Ingest Guarantees
            </h3>
          </div>

          <ul className="text-xs text-[#9aa8b7] space-y-2 leading-relaxed">
            <li className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 text-[#34d399] shrink-0 mt-0.5" />
              <span><strong>Sub-10ms Ingest:</strong> HTTP POST immediately commits to SQLite before responding HTTP 200 to clients.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 text-[#34d399] shrink-0 mt-0.5" />
              <span><strong>App-Level Durability:</strong> Spool records are deleted from local disk only after all constituent table inserts for that payload succeed.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 text-[#34d399] shrink-0 mt-0.5" />
              <span><strong>Zero Data Loss:</strong> Spool records are retained on disk if any insert fails or if the warehouse is unreachable.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 text-[#34d399] shrink-0 mt-0.5" />
              <span><strong>Full Local Portability:</strong> Use Export Snapshot (JSONL / SQLite) at any time to inspect or backup data without cloud.</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
