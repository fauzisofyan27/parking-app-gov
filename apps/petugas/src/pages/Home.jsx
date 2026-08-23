import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import { useAuth } from '../context/AuthContext';

export default function Home() {
  const { user, logout } = useAuth();
  const siteId = user?.siteId;

  const [plate, setPlate] = useState('');
  const [lookup, setLookup] = useState(null); // null | {known:false} | {known:true, ...}
  const [ownerForm, setOwnerForm] = useState({ fullName: '', phone: '' });
  const [openTxns, setOpenTxns] = useState([]);
  const [receipt, setReceipt] = useState(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function refreshOpenTxns() {
    if (!siteId) return;
    const { data } = await api.get(`/transactions?siteId=${siteId}&status=OPEN`);
    setOpenTxns(data);
  }

  useEffect(() => {
    refreshOpenTxns();
    if (!siteId) return;
    const socket = getSocket();
    socket.emit('site:join', siteId);
    socket.on('transaction:entry', refreshOpenTxns);
    socket.on('transaction:exit', refreshOpenTxns);
    return () => {
      socket.emit('site:leave', siteId);
      socket.off('transaction:entry', refreshOpenTxns);
      socket.off('transaction:exit', refreshOpenTxns);
    };
  }, [siteId]);

  async function handleLookup(e) {
    e.preventDefault();
    setStatus('');
    setReceipt(null);
    const p = plate.trim().toUpperCase();
    if (!p) return;
    const { data } = await api.get(`/vehicles/lookup?plate=${encodeURIComponent(p)}`);
    setLookup(data);
    setOwnerForm({ fullName: data.owner?.fullName || '', phone: data.owner?.phone || '' });
  }

  async function handleCheckIn() {
    setBusy(true);
    setStatus('');
    try {
      const p = plate.trim().toUpperCase();
      let vehicleId = lookup?.vehicleId;

      if (!lookup?.known) {
        if (!ownerForm.fullName || !ownerForm.phone) {
          setStatus('Nama lengkap dan nomor HP wajib diisi untuk plat baru.');
          setBusy(false);
          return;
        }
        const { data } = await api.post('/vehicles', {
          plateNumber: p,
          fullName: ownerForm.fullName,
          phone: ownerForm.phone,
        });
        vehicleId = data.vehicleId;
      }

      await api.post('/transactions/entry', { siteId, vehicleId });
      setStatus(`Kendaraan ${p} berhasil masuk.`);
      setPlate('');
      setLookup(null);
      setOwnerForm({ fullName: '', phone: '' });
      refreshOpenTxns();
    } catch (err) {
      setStatus(err.response?.data?.error || 'Gagal mencatat kendaraan masuk');
    } finally {
      setBusy(false);
    }
  }

  async function handleExit(txn) {
    setBusy(true);
    setStatus('');
    try {
      const { data } = await api.post(`/transactions/${txn.id}/exit`);
      setReceipt(data);
      refreshOpenTxns();
    } catch (err) {
      setStatus(err.response?.data?.error || 'Gagal mencatat kendaraan keluar');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div><strong>Super App Parkir</strong> <span className="muted">— Petugas</span></div>
        <div>
          <span className="muted">{user?.name}</span>
          <button className="link" onClick={logout}>Keluar</button>
        </div>
      </header>

      <main className="content">
        <section className="card">
          <h2>Kendaraan Masuk</h2>
          <form onSubmit={handleLookup}>
            <label>
              Nomor Plat
              <input
                className="plate-input"
                value={plate}
                onChange={(e) => setPlate(e.target.value)}
                placeholder="F1234ABC"
                required
              />
            </label>
            <button type="submit">Cek Plat</button>
          </form>

          {lookup && lookup.known && (
            <div className="status-line">
              Plat terdaftar — {lookup.owner.fullName} ({lookup.owner.phone}). Kunjungan ke-{lookup.visitCount + 1}.
            </div>
          )}

          {lookup && !lookup.known && (
            <div>
              <p className="muted">Plat baru — lengkapi data pemilik:</p>
              <label>
                Nama Lengkap
                <input
                  value={ownerForm.fullName}
                  onChange={(e) => setOwnerForm({ ...ownerForm, fullName: e.target.value })}
                  required
                />
              </label>
              <label>
                Nomor HP
                <input
                  value={ownerForm.phone}
                  onChange={(e) => setOwnerForm({ ...ownerForm, phone: e.target.value })}
                  required
                />
              </label>
            </div>
          )}

          {lookup && (
            <button onClick={handleCheckIn} disabled={busy}>
              {busy ? 'Memproses…' : 'Catat Masuk'}
            </button>
          )}

          {status && <p className="status-line">{status}</p>}
        </section>

        <section className="card">
          <h2>Sedang Parkir ({openTxns.length})</h2>
          <ul className="txn-list">
            {openTxns.map((t) => (
              <li key={t.id}>
                <span>
                  <strong>{t.vehicle.plateNumber}</strong>{' '}
                  <span className="muted">sejak {new Date(t.entryTime).toLocaleTimeString('id-ID')}</span>
                </span>
                <button onClick={() => handleExit(t)} disabled={busy}>Keluar</button>
              </li>
            ))}
            {openTxns.length === 0 && <li className="muted">Tidak ada kendaraan sedang parkir.</li>}
          </ul>
        </section>

        {receipt && <Receipt txn={receipt} onClose={() => setReceipt(null)} />}
      </main>
    </div>
  );
}

function Receipt({ txn, onClose }) {
  return (
    <div className="card receipt">
      <strong>SUPER APP PARKIR</strong>
      <p className="muted">Dinas Perhubungan</p>
      <hr />
      <div>Plat: {txn.vehicle.plateNumber}</div>
      <div>Masuk: {new Date(txn.entryTime).toLocaleString('id-ID')}</div>
      <div>Keluar: {new Date(txn.exitTime).toLocaleString('id-ID')}</div>
      <hr />
      <div>Total: Rp{txn.amount.toLocaleString('id-ID')}</div>
      <div className="barcode" aria-hidden="true">‖▌│‖‖│▌‖│▌▌│‖</div>
      <div className="muted">{txn.id}</div>
      <hr />
      <div className="muted">Info & pengaduan: (0251) 000-0000</div>
      <button onClick={onClose}>Tutup</button>
    </div>
  );
}
