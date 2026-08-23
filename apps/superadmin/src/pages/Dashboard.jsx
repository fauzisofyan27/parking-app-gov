import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import { useAuth } from '../context/AuthContext';

const RULE_LABELS = {
  perHour: 'Per jam',
  upTo6h: 's.d. 6 jam',
  upTo12h: 's.d. 12 jam',
  upTo24h: 's.d. 24 jam',
  extraDay: 'Kelipatan 1 hari tambahan',
};

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [sites, setSites] = useState([]);
  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [tariff, setTariff] = useState(null);
  const [rulesForm, setRulesForm] = useState({ perHour: 3000, upTo6h: 6000, upTo12h: 9000, upTo24h: 12000, extraDay: 12000 });
  const [openCount, setOpenCount] = useState(0);
  const [invoices, setInvoices] = useState([]);
  const [status, setStatus] = useState('');

  useEffect(() => {
    api.get('/sites').then(({ data }) => {
      setSites(data);
      if (data[0]) setSelectedSiteId(data[0].id);
    });
  }, []);

  useEffect(() => {
    if (!selectedSiteId) return;
    api.get(`/tariffs?siteId=${selectedSiteId}`).then(({ data }) => {
      const active = data.find((t) => t.isActive);
      setTariff(active || null);
      if (active) setRulesForm(active.rules);
    });
    api.get(`/transactions?siteId=${selectedSiteId}&status=OPEN`).then(({ data }) => setOpenCount(data.length));
    api.get(`/billing?siteId=${selectedSiteId}`).then(({ data }) => setInvoices(data));

    const socket = getSocket();
    socket.emit('site:join', selectedSiteId);
    const onEntry = () => setOpenCount((c) => c + 1);
    const onExit = () => setOpenCount((c) => Math.max(0, c - 1));
    socket.on('transaction:entry', onEntry);
    socket.on('transaction:exit', onExit);
    return () => {
      socket.emit('site:leave', selectedSiteId);
      socket.off('transaction:entry', onEntry);
      socket.off('transaction:exit', onExit);
    };
  }, [selectedSiteId]);

  async function saveTariff(e) {
    e.preventDefault();
    setStatus('Menyimpan…');
    try {
      const { data } = await api.post('/tariffs', {
        siteId: selectedSiteId,
        name: 'Tarif Standar',
        rules: Object.fromEntries(Object.entries(rulesForm).map(([k, v]) => [k, Number(v)])),
      });
      setTariff(data);
      setStatus('Tarif tersimpan.');
    } catch (err) {
      setStatus(err.response?.data?.error || 'Gagal menyimpan tarif');
    }
  }

  async function generateInvoice() {
    const now = new Date();
    setStatus('Membuat tagihan…');
    try {
      await api.post('/billing/generate', {
        siteId: selectedSiteId,
        month: now.getMonth() + 1,
        year: now.getFullYear(),
      });
      const { data } = await api.get(`/billing?siteId=${selectedSiteId}`);
      setInvoices(data);
      setStatus('Tagihan bulan ini diperbarui.');
    } catch (err) {
      setStatus(err.response?.data?.error || 'Gagal membuat tagihan');
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <strong>Super App Parkir</strong> <span className="muted">— Superadmin</span>
        </div>
        <div>
          <span className="muted">{user?.name}</span>
          <button className="link" onClick={logout}>Keluar</button>
        </div>
      </header>

      <main className="content">
        <section className="card">
          <h2>Lokasi</h2>
          <select value={selectedSiteId} onChange={(e) => setSelectedSiteId(e.target.value)}>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
            ))}
          </select>
          <p className="stat">
            Kendaraan sedang parkir: <strong>{openCount}</strong>
            <span className="live-dot" title="Live via Socket.io" />
          </p>
        </section>

        <section className="card">
          <h2>Skema Tarif</h2>
          <form onSubmit={saveTariff} className="tariff-form">
            {Object.keys(rulesForm).map((key) => (
              <label key={key}>
                {RULE_LABELS[key]}
                <input
                  type="number"
                  min="0"
                  value={rulesForm[key]}
                  onChange={(e) => setRulesForm({ ...rulesForm, [key]: e.target.value })}
                />
              </label>
            ))}
            <button type="submit">Simpan Tarif</button>
          </form>
          {tariff && <p className="muted">Aktif sejak: {new Date(tariff.updatedAt).toLocaleString('id-ID')}</p>}
        </section>

        <section className="card">
          <h2>Tagihan Platform (Rp200/transaksi)</h2>
          <button onClick={generateInvoice}>Buat/Perbarui Tagihan Bulan Ini</button>
          <table className="table">
            <thead>
              <tr><th>Periode</th><th>Transaksi</th><th>Tagihan</th><th>Status</th></tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id}>
                  <td>{inv.periodMonth}/{inv.periodYear}</td>
                  <td>{inv.transactionCount}</td>
                  <td>Rp{inv.amountDue.toLocaleString('id-ID')}</td>
                  <td>{inv.status === 'UNPAID' ? 'Belum Bayar' : 'Lunas'}</td>
                </tr>
              ))}
              {invoices.length === 0 && <tr><td colSpan={4} className="muted">Belum ada tagihan.</td></tr>}
            </tbody>
          </table>
        </section>

        {status && <p className="status-line">{status}</p>}
      </main>
    </div>
  );
}
