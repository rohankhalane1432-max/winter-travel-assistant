import React, { useState } from 'react';
import { X, Save, Loader2 } from 'lucide-react';

export function EditJourneyModal({ journey, onClose, onSave }) {
  const [form, setForm] = useState({
    sourceStation: journey.sourceStation || '',
    connectingStation: journey.connectingStation || '',
    destinationStation: journey.destinationStation || '',
    firstTrainNumber: journey.firstTrainNumber || '',
    firstTrainName: journey.firstTrainName || '',
    connectingTrainNumber: journey.connectingTrainNumber || '',
    connectingTrainName: journey.connectingTrainName || '',
    journeyDate: journey.journeyDate || '',
    firstTrainScheduledArrival: journey.firstTrainScheduledArrival || '',
    connectingTrainScheduledDeparture: journey.connectingTrainScheduledDeparture || '',
    minimumTransferTimeMinutes: journey.minimumTransferTimeMinutes ?? 25,
    phoneNumber: journey.phoneNumber || '',
    status: journey.status || 'ACTIVE',
    notes: journey.notes || '',
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      await onSave({
        ...form,
        minimumTransferTimeMinutes: Number(form.minimumTransferTimeMinutes),
      });
      onClose();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Edit Journey</h3>
            <p className="text-xs text-slate-500">ID: {journey.journeyId} · Recalculates risk on save</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
          {err && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {err}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label-text">Source Station</label>
              <input className="input-field" value={form.sourceStation} onChange={handleChange('sourceStation')} required />
            </div>
            <div>
              <label className="label-text">Connecting Station</label>
              <input className="input-field" value={form.connectingStation} onChange={handleChange('connectingStation')} required />
            </div>
            <div>
              <label className="label-text">Destination Station</label>
              <input className="input-field" value={form.destinationStation} onChange={handleChange('destinationStation')} required />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">First Train #</label>
              <input className="input-field" value={form.firstTrainNumber} onChange={handleChange('firstTrainNumber')} required />
            </div>
            <div>
              <label className="label-text">First Train Name</label>
              <input className="input-field" value={form.firstTrainName} onChange={handleChange('firstTrainName')} required />
            </div>
            <div>
              <label className="label-text">Connecting Train #</label>
              <input className="input-field" value={form.connectingTrainNumber} onChange={handleChange('connectingTrainNumber')} required />
            </div>
            <div>
              <label className="label-text">Connecting Train Name</label>
              <input className="input-field" value={form.connectingTrainName} onChange={handleChange('connectingTrainName')} required />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="label-text">Journey Date</label>
              <input type="date" className="input-field" value={form.journeyDate} onChange={handleChange('journeyDate')} required />
            </div>
            <div>
              <label className="label-text">1st Arrival</label>
              <input type="time" className="input-field" value={form.firstTrainScheduledArrival} onChange={handleChange('firstTrainScheduledArrival')} required />
            </div>
            <div>
              <label className="label-text">Conn. Departure</label>
              <input type="time" className="input-field" value={form.connectingTrainScheduledDeparture} onChange={handleChange('connectingTrainScheduledDeparture')} required />
            </div>
            <div>
              <label className="label-text">Min Transfer (m)</label>
              <input type="number" min="0" max="720" className="input-field" value={form.minimumTransferTimeMinutes} onChange={handleChange('minimumTransferTimeMinutes')} required />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">SMS Phone (E.164 optional)</label>
              <input className="input-field" placeholder="+919876543210" value={form.phoneNumber} onChange={handleChange('phoneNumber')} />
            </div>
            <div>
              <label className="label-text">Journey Status</label>
              <select className="input-field" value={form.status} onChange={handleChange('status')}>
                <option value="ACTIVE">ACTIVE</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="CANCELLED">CANCELLED</option>
                <option value="ARCHIVED">ARCHIVED</option>
              </select>
            </div>
          </div>

          <div>
            <label className="label-text">Notes</label>
            <textarea rows="2" className="input-field" value={form.notes} onChange={handleChange('notes')} />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
