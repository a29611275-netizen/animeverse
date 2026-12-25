import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Upload, Clock, CheckCircle2, ShieldAlert } from 'lucide-react';
import { apiFetch, uploadImageFile } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function CreateCharacterPage() {
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const [form, setForm] = useState({
    name: '',
    anime_title: '',
    image_url: '',
    short_description: '',
    full_biography: '',
    age: '',
    gender: 'Female',
    birthday: '',
    role_type: 'Protagonist',
    category: 'Original',
    personality: '',
    appearance: '',
    powers_abilities: '',
    skills: '',
    backstory: '',
    quotes: '',
  });
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedChar, setSubmittedChar] = useState(null);

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageFile(file);
      setField('image_url', url);
      showToast('Character portrait uploaded!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user) return openAuthModal('login');
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/characters/submit', {
        method: 'POST',
        body: form,
      });
      setSubmittedChar(res.character);
      showToast('Character submitted to Admin Approval Queue!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedChar) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <div className="glass-card rounded-3xl p-8 text-center space-y-4 border border-sky-400/30">
          <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-white">
            Submission Received: {submittedChar.name}
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Your original character has been placed into the{' '}
            <strong className="text-amber-300">Pending Admin Approval Queue</strong>. Once an
            administrator reviews and approves it, it will become publicly searchable with a{' '}
            <span className="text-sky-300 font-semibold">Fan-Made OC</span> badge and its own
            community page.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link to="/profile" className="btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold text-white">
              Track Status in My Profile
            </Link>
            <button
              onClick={() => {
                setSubmittedChar(null);
                setForm({
                  name: '',
                  anime_title: '',
                  image_url: '',
                  short_description: '',
                  full_biography: '',
                  age: '',
                  gender: 'Female',
                  birthday: '',
                  role_type: 'Protagonist',
                  category: 'Original',
                  personality: '',
                  appearance: '',
                  powers_abilities: '',
                  skills: '',
                  backstory: '',
                  quotes: '',
                });
              }}
              className="px-5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-slate-200"
            >
              Submit Another OC
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-300">
          <Sparkles className="w-4 h-4" /> Original Character Studio
        </div>
        <h1 className="font-display text-3xl font-bold text-white">Create Custom Anime Character</h1>
        <p className="text-sm text-slate-400">
          Submit your original character (OC) or custom universe hero. All submissions require admin
          approval before appearing in public search.
        </p>
      </div>

      <div className="glass-card rounded-2xl p-4 border border-amber-400/30 bg-amber-500/5 flex items-start gap-3 text-xs sm:text-sm text-amber-100">
        <Clock className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">Admin Moderation Policy</p>
          <p className="text-amber-200/80 text-xs mt-0.5">
            Approved submissions are clearly labeled <strong>Fan-Made OC</strong> to distinguish
            them from canonical anime characters.
          </p>
        </div>
      </div>

      {!user && (
        <div className="glass-card rounded-2xl p-5 flex items-center justify-between gap-4 border border-purple-400/30">
          <div className="flex items-center gap-3 text-sm text-slate-200">
            <ShieldAlert className="w-5 h-5 text-purple-400 shrink-0" />
            <span>Sign in to submit your custom character and track approval status.</span>
          </div>
          <button
            onClick={() => openAuthModal('login')}
            className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold text-white shrink-0"
          >
            Sign In
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="glass-card rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <InputField
            label="Character Name *"
            required
            value={form.name}
            onChange={(v) => setField('name', v)}
            placeholder="e.g. Akira Hoshizora"
          />
          <InputField
            label="Anime / Universe Name *"
            required
            value={form.anime_title}
            onChange={(v) => setField('anime_title', v)}
            placeholder="e.g. Eclipse Chronicles (Original)"
          />
        </div>

        {/* Portrait Upload / URL */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-300">
            Character Image (Upload or Paste URL — auto-generates stylized portrait if left blank)
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={form.image_url}
              onChange={(e) => setField('image_url', e.target.value)}
              placeholder="https://... or upload an image file"
              className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-purple-400"
            />
            <label className="cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-purple-500/20 border border-purple-400/30 text-sm text-purple-200 transition shrink-0">
              <Upload className="w-4 h-4" />
              {uploading ? 'Uploading...' : 'Upload Portrait'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileUpload}
                disabled={!user || uploading}
              />
            </label>
          </div>
          {form.image_url && (
            <img
              src={form.image_url}
              alt="Character preview"
              className="w-28 h-36 object-cover rounded-xl border border-purple-400/30 mt-2"
            />
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <InputField label="Age" value={form.age} onChange={(v) => setField('age', v)} placeholder="e.g. 18" />
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Gender</label>
            <select
              value={form.gender}
              onChange={(e) => setField('gender', e.target.value)}
              className="w-full rounded-xl bg-[#0e091b] border border-white/10 px-3 py-2.5 text-sm text-white"
            >
              <option>Female</option>
              <option>Male</option>
              <option>Non-Binary</option>
              <option>Unknown</option>
            </select>
          </div>
          <InputField
            label="Birthday"
            value={form.birthday}
            onChange={(v) => setField('birthday', v)}
            placeholder="e.g. October 14"
          />
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Role</label>
            <select
              value={form.role_type}
              onChange={(e) => setField('role_type', e.target.value)}
              className="w-full rounded-xl bg-[#0e091b] border border-white/10 px-3 py-2.5 text-sm text-white"
            >
              <option>Protagonist</option>
              <option>Antagonist</option>
              <option>Deuteragonist</option>
              <option>Mentor</option>
              <option>Supporting</option>
              <option>Anti-Hero</option>
            </select>
          </div>
        </div>

        <InputField
          label="Short Hook / Tagline"
          value={form.short_description}
          onChange={(v) => setField('short_description', v)}
          placeholder="One-sentence summary shown on character cards"
        />

        <TextAreaField
          label="Full Biography *"
          required
          rows={4}
          value={form.full_biography}
          onChange={(v) => setField('full_biography', v)}
          placeholder="Describe who this character is, their place in the story, and defining traits (min 20 chars)..."
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextAreaField
            label="Personality"
            rows={3}
            value={form.personality}
            onChange={(v) => setField('personality', v)}
            placeholder="Temperament, ideals, flaws..."
          />
          <TextAreaField
            label="Appearance"
            rows={3}
            value={form.appearance}
            onChange={(v) => setField('appearance', v)}
            placeholder="Hair, eyes, signature outfit, scars..."
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextAreaField
            label="Powers & Abilities (comma or newline separated)"
            rows={3}
            value={form.powers_abilities}
            onChange={(v) => setField('powers_abilities', v)}
            placeholder="Astral Slash, Shadow Step, Resonance Barrier"
          />
          <TextAreaField
            label="Skills (comma or newline separated)"
            rows={3}
            value={form.skills}
            onChange={(v) => setField('skills', v)}
            placeholder="Swordsmanship, Alchemy, Tactical Recon"
          />
        </div>

        <TextAreaField
          label="Backstory"
          rows={3}
          value={form.backstory}
          onChange={(v) => setField('backstory', v)}
          placeholder="Origin story and pivotal life events..."
        />

        <TextAreaField
          label="Signature Quotes (one per line)"
          rows={2}
          value={form.quotes}
          onChange={(v) => setField('quotes', v)}
          placeholder='"Even broken stars still light the night."'
        />

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="btn-primary px-6 py-3 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
          >
            {submitting ? 'Submitting to Queue...' : 'Submit Character for Admin Review'}
          </button>
        </div>
      </form>
    </div>
  );
}

function InputField({ label, value, onChange, ...rest }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-300 mb-1">{label}</label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
        className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-purple-400"
      />
    </div>
  );
}

function TextAreaField({ label, value, onChange, ...rest }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-300 mb-1">{label}</label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
        className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-purple-400"
      />
    </div>
  );
}
