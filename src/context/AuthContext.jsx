import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getToken, setToken } from '../lib/api.js';
import { realtime } from '../lib/ws.js';
import { X, Sparkles, ShieldCheck } from 'lucide-react';
import { useToast } from './ToastContext.jsx';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('login');
  const { showToast } = useToast();

  const refreshUser = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const data = await apiFetch('/api/auth/me');
      setUser(data.user);
      return data.user;
    } catch {
      setToken('');
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (identifier, password) => {
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { identifier, password },
    });
    setToken(data.token);
    setUser(data.user);
    realtime.reconnectWithAuth();
    setModalOpen(false);
    showToast(`Welcome back, ${data.user.username}!`, 'success');
    return data.user;
  };

  const register = async (username, email, password) => {
    const data = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: { username, email, password },
    });
    setToken(data.token);
    setUser(data.user);
    realtime.reconnectWithAuth();
    setModalOpen(false);
    showToast(`Welcome to AnimeVerse, ${data.user.username}!`, 'success');
    return data.user;
  };

  const logout = () => {
    setToken('');
    setUser(null);
    realtime.reconnectWithAuth();
    showToast('Signed out.', 'info');
  };

  const openAuthModal = (mode = 'login') => {
    setModalMode(mode);
    setModalOpen(true);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        login,
        register,
        logout,
        refreshUser,
        openAuthModal,
      }}
    >
      {children}
      {modalOpen && (
        <AuthModal
          mode={modalMode}
          setMode={setModalMode}
          onClose={() => setModalOpen(false)}
          onLogin={login}
          onRegister={register}
        />
      )}
    </AuthContext.Provider>
  );
}

function AuthModal({ mode, setMode, onClose, onLogin, onRegister }) {
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await onLogin(identifier, password);
      } else {
        await onRegister(username, email, password);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail, demoPass) => {
    setMode('login');
    setIdentifier(demoEmail);
    setPassword(demoPass);
    setError('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="glass-card w-full max-w-md rounded-2xl p-6 relative border border-purple-500/30">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white transition"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-1">
          <Sparkles className="w-5 h-5 text-purple-400" />
          <h2 className="text-xl font-bold text-white">
            {mode === 'login' ? 'Sign in to AnimeVerse' : 'Join AnimeVerse'}
          </h2>
        </div>
        <p className="text-sm text-slate-400 mb-5">
          {mode === 'login'
            ? 'Access favourites, character communities, real-time group chats, and OC creation.'
            : 'Create your free account to unlock communities, chats, and custom characters.'}
        </p>

        {error && (
          <div className="mb-4 rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-sm text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' ? (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. ShadowSorcerer"
                  className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-purple-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-purple-400"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Email or Username</label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="otaku@animeverse.app or GojoFan99"
                className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-purple-400"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-purple-400"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full btn-primary text-white font-semibold py-2.5 rounded-xl text-sm disabled:opacity-60"
          >
            {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="mt-4 pt-4 border-t border-white/10">
          <p className="text-xs text-slate-400 mb-2 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-sky-400" /> Quick Demo Accounts:
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fillDemo('otaku@animeverse.app', 'Otaku@2026')}
              className="text-xs rounded-lg bg-white/5 hover:bg-purple-500/20 border border-white/10 px-2.5 py-1.5 text-slate-200 transition"
            >
              Demo User (GojoFan99)
            </button>
            <button
              type="button"
              onClick={() => fillDemo('admin@animeverse.app', 'Admin@AnimeVerse2026')}
              className="text-xs rounded-lg bg-white/5 hover:bg-sky-500/20 border border-white/10 px-2.5 py-1.5 text-sky-200 transition"
            >
              Admin Account
            </button>
          </div>
        </div>

        <p className="text-center text-xs text-slate-400 mt-4">
          {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}{' '}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
            }}
            className="text-purple-400 hover:text-purple-300 font-semibold"
          >
            {mode === 'login' ? 'Sign Up' : 'Sign In'}
          </button>
        </p>
      </div>
    </div>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
