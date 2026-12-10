import { Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { CreateSubjectInput } from '../types/attendance';

interface SubjectFormProps {
  onCreate: (input: CreateSubjectInput) => Promise<void>;
  onCancel?: () => void;
  busy: boolean;
}

export function SubjectForm({ onCreate, onCancel, busy }: SubjectFormProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [targetPercentage, setTargetPercentage] = useState('75');
  const [initialAttended, setInitialAttended] = useState('0');
  const [initialMissed, setInitialMissed] = useState('0');
  const [showBaseline, setShowBaseline] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    try {
      await onCreate({
        name: name.trim(),
        code: code.trim() || null,
        target_percentage: Number(targetPercentage) || 75,
        initial_attended: Number(initialAttended) || 0,
        initial_missed: Number(initialMissed) || 0,
      });

      setName('');
      setCode('');
      setTargetPercentage('75');
      setInitialAttended('0');
      setInitialMissed('0');
      setShowBaseline(false);
      onCancel?.();
    } catch {
      // Error banner is surfaced by useAttendanceData; keep form values intact.
    }
  };

  return (
    <form className="register-form" onSubmit={(e) => void handleSubmit(e)}>
      <div className="form-header">
        <h3>New Subject Entry</h3>
        {onCancel && (
          <button
            type="button"
            className="btn-inline"
            onClick={onCancel}
            aria-label="Close new subject form"
          >
            <X size={14} strokeWidth={2} />
            Close
          </button>
        )}
      </div>

      <div className="form-row">
        <label className="field-wide">
          Subject Name *
          <input
            type="text"
            placeholder="e.g. Data Structures"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            required
          />
        </label>
        <label>
          Course Code
          <input
            type="text"
            placeholder="e.g. CS201"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            maxLength={32}
          />
        </label>
        <label className="field-narrow">
          Target %
          <input
            type="number"
            min={1}
            max={100}
            value={targetPercentage}
            onChange={(e) => setTargetPercentage(e.target.value)}
            required
          />
        </label>
      </div>

      <div className="form-actions-row">
        <button
          type="button"
          className="btn-inline"
          onClick={() => setShowBaseline((prev) => !prev)}
        >
          {showBaseline
            ? 'Hide prior semester counts'
            : '+ Add prior attended / missed counts'}
        </button>
      </div>

      {showBaseline && (
        <div className="form-row form-row-baseline">
          <label>
            Initial Attended
            <input
              type="number"
              min={0}
              value={initialAttended}
              onChange={(e) => setInitialAttended(e.target.value)}
            />
          </label>
          <label>
            Initial Missed
            <input
              type="number"
              min={0}
              value={initialMissed}
              onChange={(e) => setInitialMissed(e.target.value)}
            />
          </label>
        </div>
      )}

      <div className="form-submit-row">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          <Plus size={15} strokeWidth={2} />
          {busy ? 'Adding...' : 'Add to Register'}
        </button>
      </div>
    </form>
  );
}
