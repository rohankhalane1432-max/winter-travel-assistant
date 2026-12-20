import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, PlusCircle, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { getTodayIsoDate, SAMPLE_CORRIDOR_PRESETS } from '../utils/format.js';
import { DataSourceBadge } from '../components/Badges.jsx';

export function AddJourneyPage() {
  const navigate = useNavigate();
  const { refreshAll, pushToast, systemStatus } = useApp();

  const [form, setForm] = useState({
    sourceStation: '',
    sourceCode: '',
    destinationStation: '',
    destinationCode: '',
    connectingStation: '',
    connectingCode: '',
    firstTrainNumber: '',
    firstTrainName: '',
    connectingTrainNumber: '',
    connectingTrainName: '',
    journeyDate: getTodayIsoDate(),
    firstTrainScheduledArrival: '09:05',
    connectingTrainScheduledDeparture: '10:30',
    minimumTransferTimeMinutes: 25,
    phoneNumber: '',
    notes: '',
  });
  const [errors, setErrors] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [datasetLookup, setDatasetLookup] = useState({ first: null, connecting: null });

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const applyPreset = (preset) => {
    setForm((prev) => ({
      ...prev,
      ...preset,
      journeyDate: prev.journeyDate || getTodayIsoDate(),
    }));
    setErrors([]);
  };

  const lookupTrain = async (role) => {
    const isFirstTrain = role === 'first';
    const trainNumber = String(
      isFirstTrain ? form.firstTrainNumber : form.connectingTrainNumber
    ).trim();
    if (!trainNumber) {
      setDatasetLookup((prev) => ({
        ...prev,
        [role]: { status: 'error', message: 'Enter a train number first.' },
      }));
      return;
    }

    setDatasetLookup((prev) => ({ ...prev, [role]: { status: 'loading' } }));
    try {
      const response = await api.getTrainInfo(trainNumber);
      const train = response.data.train;
      setForm((prev) => isFirstTrain
        ? {
            ...prev,
            firstTrainNumber: train.trainNumber,
            firstTrainName: train.trainName,
            sourceStation: train.sourceStation,
            connectingStation: train.destinationStation,
          }
        : {
            ...prev,
            connectingTrainNumber: train.trainNumber,
            connectingTrainName: train.trainName,
            connectingStation: train.sourceStation,
            destinationStation: train.destinationStation,
          });
      setDatasetLookup((prev) => ({ ...prev, [role]: { status: 'found', train } }));
    } catch (err) {
      setDatasetLookup((prev) => ({ ...prev, [role]: { status: 'error', message: err.message } }));
    }
  };

  const validateClientSide = () => {
    const errs = [];
    if (!form.sourceStation.trim()) errs.push('Source station is required.');
    if (!form.connectingStation.trim()) errs.push('Connecting station is required.');
    if (!form.destinationStation.trim()) errs.push('Destination station is required.');
    if (
      form.sourceStation.trim() &&
      form.destinationStation.trim() &&
      form.sourceStation.trim().toLowerCase() === form.destinationStation.trim().toLowerCase()
    ) {
      errs.push('Source and destination stations must be different.');
    }
    if (!form.firstTrainNumber.trim() || !form.firstTrainName.trim()) {
      errs.push('First train number and name are required.');
    }
    if (!form.connectingTrainNumber.trim() || !form.connectingTrainName.trim()) {
      errs.push('Connecting train number and name are required.');
    }
    if (
      form.firstTrainNumber.trim() &&
      form.connectingTrainNumber.trim() &&
      form.firstTrainNumber.trim().toUpperCase() === form.connectingTrainNumber.trim().toUpperCase()
    ) {
      errs.push('First train and connecting train numbers must be different.');
    }
    if (!form.journeyDate) errs.push('Journey date is required.');
    const minT = Number(form.minimumTransferTimeMinutes);
    if (!Number.isInteger(minT) || minT < 0 || minT > 720) {
      errs.push('Minimum transfer time must be a whole number between 0 and 720 minutes.');
    }
    if (form.phoneNumber.trim() && !/^\+[1-9]\d{7,14}$/.test(form.phoneNumber.replace(/[\s\-()]/g, ''))) {
      errs.push('Phone number must use E.164 format (e.g., +919876543210).');
    }
    return errs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clientErrs = validateClientSide();
    if (clientErrs.length > 0) {
      setErrors(clientErrs);
      return;
    }

    setSubmitting(true);
    setErrors([]);
    try {
      const res = await api.createJourney({
        ...form,
        minimumTransferTimeMinutes: Number(form.minimumTransferTimeMinutes),
      });
      await refreshAll({ silent: true });
      const created = res.data;
      pushToast(
        `Journey created! Initial risk: ${created.currentRiskLevel}${res.meta?.alertSent ? ' (Alert dispatched)' : ''}.`,
        created.currentRiskLevel === 'HIGH' ? 'warning' : 'success'
      );
      navigate(`/analysis/${created.journeyId}`);
    } catch (err) {
      setErrors(err.details?.length ? err.details : [err.message]);
    } finally {
      setSubmitting(false);
    }
  };

  const isMock = (systemStatus?.provider?.mode || 'mock') === 'mock';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Add New Journey</h2>
          <p className="mt-1 text-sm text-slate-500">
            Enter your connecting train details. Risk is calculated deterministically upon saving.
          </p>
        </div>
        <DataSourceBadge source={isMock ? 'SAMPLE' : 'LIVE'} size="sm" />
      </div>

      {/* Quick Sample Presets */}
      <div className="card p-5">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Sparkles className="h-4 w-4 text-sky-500" />
          Quick Fill Sample Winter Corridors
        </div>
        <div className="flex flex-wrap gap-2">
          {SAMPLE_CORRIDOR_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyPreset(preset)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Form Card */}
      <form onSubmit={handleSubmit} className="card p-6 space-y-6">
        {errors.length > 0 && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="h-4 w-4" />
              Please fix the following validation issues:
            </div>
            <ul className="mt-2 list-disc pl-5 text-xs space-y-1">
              {errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Section 1: Date & Alert Contact */}
        <div>
          <h3 className="mb-3 text-sm font-bold text-slate-900">1. Journey Date & Alert Contact</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Journey Date *</label>
              <input
                type="date"
                className="input-field"
                value={form.journeyDate}
                onChange={handleChange('journeyDate')}
                required
              />
            </div>
            <div>
              <label className="label-text">SMS Phone (Optional, E.164)</label>
              <input
                className="input-field"
                value={form.phoneNumber}
                onChange={handleChange('phoneNumber')}
                placeholder="+919876543210"
              />
            </div>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400">
            Journey ownership is automatically bound to your authenticated account (Cognito sub).
          </p>
        </div>

        {/* Section 2: Stations */}
        <div className="border-t border-slate-100 pt-5">
          <h3 className="mb-3 text-sm font-bold text-slate-900">2. Stations</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label-text">Source Station *</label>
              <input
                className="input-field"
                value={form.sourceStation}
                onChange={handleChange('sourceStation')}
                placeholder="New Delhi"
                required
              />
            </div>
            <div>
              <label className="label-text">Connecting Station *</label>
              <input
                className="input-field"
                value={form.connectingStation}
                onChange={handleChange('connectingStation')}
                placeholder="Kanpur Central"
                required
              />
            </div>
            <div>
              <label className="label-text">Destination Station *</label>
              <input
                className="input-field"
                value={form.destinationStation}
                onChange={handleChange('destinationStation')}
                placeholder="Varanasi Jn"
                required
              />
            </div>
          </div>
        </div>

        {/* Section 3: Trains */}
        <div className="border-t border-slate-100 pt-5">
          <h3 className="mb-3 text-sm font-bold text-slate-900">3. Train Details</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">First Train Number *</label>
              <input
                className="input-field"
                value={form.firstTrainNumber}
                onChange={handleChange('firstTrainNumber')}
                placeholder="Enter train number"
                required
              />
              <button type="button" onClick={() => lookupTrain('first')} className="btn-secondary mt-2 !px-3 !py-1.5 text-xs">
                Look up in Kaggle dataset
              </button>
              {datasetLookup.first?.status === 'loading' && <p className="mt-1 text-xs text-slate-500">Searching train_info.csv...</p>}
              {datasetLookup.first?.status === 'found' && (
                <p className="mt-1 text-xs text-emerald-700">
                  Found: {datasetLookup.first.train.sourceStation} → {datasetLookup.first.train.destinationStation} · Runs {datasetLookup.first.train.days || datasetLookup.first.train.rawDays || 'day not available'}
                </p>
              )}
              {datasetLookup.first?.status === 'error' && <p className="mt-1 text-xs text-amber-700">{datasetLookup.first.message}</p>}
            </div>
            <div>
              <label className="label-text">First Train Name *</label>
              <input
                className="input-field"
                value={form.firstTrainName}
                onChange={handleChange('firstTrainName')}
                placeholder="Howrah Rajdhani Express"
                required
              />
            </div>
            <div>
              <label className="label-text">Connecting Train Number *</label>
              <input
                className="input-field"
                value={form.connectingTrainNumber}
                onChange={handleChange('connectingTrainNumber')}
                placeholder="Enter train number"
                required
              />
              <button type="button" onClick={() => lookupTrain('connecting')} className="btn-secondary mt-2 !px-3 !py-1.5 text-xs">
                Look up in Kaggle dataset
              </button>
              {datasetLookup.connecting?.status === 'loading' && <p className="mt-1 text-xs text-slate-500">Searching train_info.csv...</p>}
              {datasetLookup.connecting?.status === 'found' && (
                <p className="mt-1 text-xs text-emerald-700">
                  Found: {datasetLookup.connecting.train.sourceStation} → {datasetLookup.connecting.train.destinationStation} · Runs {datasetLookup.connecting.train.days || datasetLookup.connecting.train.rawDays || 'day not available'}
                </p>
              )}
              {datasetLookup.connecting?.status === 'error' && <p className="mt-1 text-xs text-amber-700">{datasetLookup.connecting.message}</p>}
            </div>
            <div>
              <label className="label-text">Connecting Train Name *</label>
              <input
                className="input-field"
                value={form.connectingTrainName}
                onChange={handleChange('connectingTrainName')}
                placeholder="Vande Bharat Express"
                required
              />
            </div>
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            Train lookup uses the uploaded Kaggle train-info dataset (train number, name, origin, destination and operating day). It is a static reference dataset, not live train status.
          </p>
        </div>

        {/* Section 4: Timings */}
        <div className="border-t border-slate-100 pt-5">
          <h3 className="mb-3 text-sm font-bold text-slate-900">4. Scheduled Connection Timings</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label-text">1st Train Scheduled Arrival *</label>
              <input
                type="time"
                className="input-field"
                value={form.firstTrainScheduledArrival}
                onChange={handleChange('firstTrainScheduledArrival')}
                required
              />
            </div>
            <div>
              <label className="label-text">Conn. Train Scheduled Departure *</label>
              <input
                type="time"
                className="input-field"
                value={form.connectingTrainScheduledDeparture}
                onChange={handleChange('connectingTrainScheduledDeparture')}
                required
              />
              <p className="mt-1 text-[11px] text-slate-400">
                If earlier than arrival, next-day overnight rollover is detected automatically.
              </p>
            </div>
            <div>
              <label className="label-text">Min Station Transfer (min) *</label>
              <input
                type="number"
                min="0"
                max="720"
                className="input-field"
                value={form.minimumTransferTimeMinutes}
                onChange={handleChange('minimumTransferTimeMinutes')}
                required
              />
            </div>
          </div>
        </div>

        <div>
          <label className="label-text">Notes (Optional)</label>
          <textarea
            rows="2"
            className="input-field"
            value={form.notes}
            onChange={handleChange('notes')}
            placeholder="e.g., Traveling with elderly parents or heavy luggage; need extra platform buffer."
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            Calculates risk & generates AI explanation immediately upon save.
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={() => navigate('/journeys')} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="h-4 w-4" />}
              {submitting ? 'Saving & Analyzing...' : 'Save Journey & Analyze Risk'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
