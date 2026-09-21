import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { ClipboardList, Loader2 } from 'lucide-react';
import Layout from '../components/Layout';

export default function Audit() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchEvents = async () => {
      try {
        const data = await api.get('/audit-events');
        setEvents(data || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchEvents();
  }, []);

  return (
    <Layout>
      <div className="px-4 py-6 sm:px-0">
        <h1 className="text-2xl font-semibold text-slate-100 mb-6 flex items-center gap-2">
          <ClipboardList className="h-6 w-6 text-slate-400" />
          Audit Events
        </h1>

        {error && (
          <div className="mb-4 bg-rose-950/40 border-l-4 border-rose-500 p-4">
            <p className="text-sm text-rose-300">Error loading audit events: {error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          </div>
        ) : (
          <div className="bg-slate-900/40 border border-slate-800 text-slate-200 shadow overflow-hidden sm:rounded-md">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-800">
                <thead className="bg-slate-950/50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Action</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Object Type</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Object ID</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Actor</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Created At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {events.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                        No audit events found
                      </td>
                    </tr>
                  ) : (
                    events.map((ev) => (
                      <tr key={ev.id} className="hover:bg-slate-800/50">
                        <td className="px-4 py-3 text-sm text-slate-100 whitespace-nowrap">{ev.action}</td>
                        <td className="px-4 py-3 text-sm text-slate-300 whitespace-nowrap">{ev.object_type}</td>
                        <td className="px-4 py-3 text-xs font-mono text-slate-500">{ev.object_id}</td>
                        <td className="px-4 py-3 text-sm text-slate-300 whitespace-nowrap">
                          {ev.actor_username || ev.actor_user_id || '—'}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-400 whitespace-nowrap">
                          {ev.created_at ? new Date(ev.created_at).toLocaleString() : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
