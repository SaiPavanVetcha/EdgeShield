import React, { useState, useMemo } from 'react';
import {
  Cpu,
  Monitor,
  Search,
  MapPin,
  Clock,
  RotateCw,
} from 'lucide-react';
import { RegisteredDevice } from '../types';

interface DevicesTabProps {
  devices?: RegisteredDevice[] | null;
  total?: number;
  online?: number;
  isLoading?: boolean;
  onRefresh?: () => void;
}

export const DevicesTab: React.FC<DevicesTabProps> = ({
  devices = [],
  total = 0,
  online = 0,
  isLoading = false,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'online' | 'offline'>('all');

  const safeDevices = useMemo(() => {
    return Array.isArray(devices) ? devices.filter(Boolean) : [];
  }, [devices]);

  const filteredDevices = useMemo(() => {
    return safeDevices.filter((d) => {
      const isOnline = Boolean(d.is_online);
      if (filterMode === 'online' && !isOnline) return false;
      if (filterMode === 'offline' && isOnline) return false;

      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const devId = String(d.device_id || '').toLowerCase();
      const host = String(d.hostname || '').toLowerCase();
      const room = String(d.room || '').toLowerCase();
      const ip = String(d.client_ip || '').toLowerCase();
      const plat = String(d.platform || '').toLowerCase();
      const typeStr = String(d.type || '').toLowerCase();
      return (
        devId.includes(q) ||
        host.includes(q) ||
        room.includes(q) ||
        ip.includes(q) ||
        plat.includes(q) ||
        typeStr.includes(q)
      );
    });
  }, [safeDevices, search, filterMode]);

  const formatLastSeen = (utcStr?: string | null, secsSince?: number | null) => {
    if (typeof secsSince === 'number' && !isNaN(secsSince) && secsSince >= 0) {
      if (secsSince < 5) return 'Just now';
      if (secsSince < 60) return `${Math.round(secsSince)}s ago`;
      if (secsSince < 3600) return `${Math.round(secsSince / 60)}m ago`;
      return `${Math.round(secsSince / 3600)}h ago`;
    }
    if (!utcStr || typeof utcStr !== 'string') return 'Never';
    return utcStr.replace('T', ' ').slice(0, 19);
  };

  const safeTotal = typeof total === 'number' ? total : safeDevices.length;
  const safeOnline = typeof online === 'number' ? online : safeDevices.filter(d => Boolean(d.is_online)).length;

  return (
    <div className="space-y-4">
      {/* Top Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#12181f] border border-[#1e2630] rounded-xl p-4 shadow-none">
        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-[#9aa8b7] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search ID, host, room, IP..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-[#070a0f] border border-[#1e2630] rounded-lg pl-9 pr-3 py-1.5 text-xs text-[#e8eef5] placeholder:text-[#9aa8b7] focus:outline-none focus:border-[#34d399] font-mono"
            />
          </div>

          <div className="flex items-center bg-[#070a0f] p-0.5 rounded-lg border border-[#1e2630] text-xs">
            <button
              onClick={() => setFilterMode('all')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                filterMode === 'all'
                  ? 'bg-[#18212b] text-[#e8eef5] border border-[#1e2630]'
                  : 'text-[#9aa8b7] hover:text-[#e8eef5]'
              }`}
            >
              All ({safeTotal})
            </button>
            <button
              onClick={() => setFilterMode('online')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                filterMode === 'online'
                  ? 'bg-emerald-950/40 text-[#34d399] border border-emerald-800/40'
                  : 'text-[#9aa8b7] hover:text-[#e8eef5]'
              }`}
            >
              Online ({safeOnline})
            </button>
            <button
              onClick={() => setFilterMode('offline')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                filterMode === 'offline'
                  ? 'bg-[#18212b] text-[#9aa8b7] border border-[#1e2630]'
                  : 'text-[#9aa8b7] hover:text-[#e8eef5]'
              }`}
            >
              Offline ({Math.max(0, safeTotal - safeOnline)})
            </button>
          </div>
        </div>

        {onRefresh && (
          <button
            onClick={onRefresh}
            disabled={isLoading}
            className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18212b] hover:bg-[#202c39] border border-[#1e2630] text-xs font-semibold text-[#e8eef5] transition-colors disabled:opacity-50"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[#34d399]' : ''}`} />
            <span>Refresh</span>
          </button>
        )}
      </div>

      {/* Devices Table */}
      <div className="bg-[#12181f] border border-[#1e2630] rounded-xl overflow-hidden shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#18212b] text-[#9aa8b7] font-semibold border-b border-[#1e2630] uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Device ID &amp; Hostname</th>
                <th className="py-3 px-4">Type / Platform</th>
                <th className="py-3 px-4">Physical Room</th>
                <th className="py-3 px-4">Client IP</th>
                <th className="py-3 px-4">Last Seen</th>
                <th className="py-3 px-4 text-right">Payloads</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2630] font-mono">
              {filteredDevices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#9aa8b7] font-sans">
                    <Monitor className="w-8 h-8 text-[#9aa8b7] mx-auto mb-2 opacity-50" />
                    <p className="text-sm font-semibold text-[#e8eef5]">No edge devices found</p>
                    <p className="text-xs text-[#9aa8b7] mt-1 max-w-sm mx-auto">
                      {search
                        ? 'No devices match your search filter.'
                        : 'Edge devices will appear automatically upon their first telemetry transmission to /metrics.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredDevices.map((dev, idx) => (
                  <tr
                    key={dev.device_id || `dev-${idx}`}
                    className="hover:bg-[#18212b]/60 transition-colors"
                  >
                    {/* Status */}
                    <td className="py-3.5 px-4">
                      {dev.is_online ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold font-mono bg-emerald-950/40 text-[#34d399] border border-emerald-800/40">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#34d399] animate-pulse" />
                          Online
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold font-mono bg-[#18212b] text-[#9aa8b7] border border-[#1e2630]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#9aa8b7]" />
                          Offline
                        </span>
                      )}
                    </td>

                    {/* ID & Hostname */}
                    <td className="py-3.5 px-4 font-sans">
                      <div className="font-semibold text-[#e8eef5] flex items-center gap-1.5">
                        <Cpu className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                        <span>{dev.hostname || dev.device_id || 'Unknown Device'}</span>
                      </div>
                      <div className="text-[11px] font-mono text-[#9aa8b7] mt-0.5">
                        {dev.device_id || '—'}
                      </div>
                    </td>

                    {/* Type & Platform */}
                    <td className="py-3.5 px-4">
                      <div className="text-[#e8eef5] capitalize">
                        {dev.type ? String(dev.type).replace(/_/g, ' ') : 'PC Telemetry'}
                      </div>
                      <div className="text-[10px] text-[#9aa8b7] mt-0.5">
                        {dev.platform || '—'}
                      </div>
                    </td>

                    {/* Physical Room */}
                    <td className="py-3.5 px-4">
                      {dev.room && String(dev.room).trim() ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-[#18212b] text-[#e8eef5] border border-[#1e2630]">
                          <MapPin className="w-3 h-3 text-[#34d399]" />
                          {String(dev.room).trim()}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono text-[#9aa8b7] bg-[#12181f] border border-[#1e2630] italic">
                          Unassigned
                        </span>
                      )}
                    </td>

                    {/* Client IP */}
                    <td className="py-3.5 px-4 text-[#e8eef5] text-xs">
                      {dev.client_ip && dev.client_ip !== 'unknown' ? dev.client_ip : '—'}
                    </td>

                    {/* Last Seen */}
                    <td className="py-3.5 px-4 text-xs font-sans">
                      <div className="text-[#e8eef5] flex items-center gap-1 font-mono">
                        <Clock className="w-3 h-3 text-[#9aa8b7]" />
                        <span>{formatLastSeen(dev.last_seen_utc, dev.seconds_since_seen)}</span>
                      </div>
                      <div className="text-[10px] text-[#9aa8b7] font-mono mt-0.5">
                        {typeof dev.last_seen_utc === 'string' && dev.last_seen_utc
                          ? dev.last_seen_utc.replace('T', ' ').slice(0, 19)
                          : '—'}
                      </div>
                    </td>

                    {/* Payload Count */}
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#e8eef5]">
                      {(dev.payload_count ?? 0).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
