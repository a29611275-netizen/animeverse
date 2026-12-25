import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import Navbar from './components/Navbar.jsx';
import HomePage from './pages/HomePage.jsx';
import ExplorePage from './pages/ExplorePage.jsx';
import AnimeDatabasePage from './pages/AnimeDatabasePage.jsx';
import CharacterProfilePage from './pages/CharacterProfilePage.jsx';
import CommunitiesPage from './pages/CommunitiesPage.jsx';
import CommunityDetailPage from './pages/CommunityDetailPage.jsx';
import GroupChatsPage from './pages/GroupChatsPage.jsx';
import CreateCharacterPage from './pages/CreateCharacterPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import AdminDashboardPage from './pages/AdminDashboardPage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <div className="min-h-screen flex flex-col">
            <Navbar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/anime" element={<AnimeDatabasePage />} />
                <Route path="/characters/:slug" element={<CharacterProfilePage />} />
                <Route path="/communities" element={<CommunitiesPage />} />
                <Route path="/communities/:slug" element={<CommunityDetailPage />} />
                <Route path="/chats" element={<GroupChatsPage />} />
                <Route path="/create" element={<CreateCharacterPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/u/:username" element={<ProfilePage />} />
                <Route path="/admin" element={<AdminDashboardPage />} />
              </Routes>
            </main>
            <footer className="border-t border-white/10 mt-16 py-8 px-4 text-center text-xs text-slate-400">
              <p>
                <span className="font-display font-bold text-purple-300">AnimeVerse</span> — Anime
                Character Encyclopedia, Custom Character Studio &amp; Real-Time Community Platform.
              </p>
            </footer>
          </div>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
