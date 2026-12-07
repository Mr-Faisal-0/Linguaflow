import React, { useEffect, useState } from 'react';
import { HashRouter, NavLink, Route, Routes } from 'react-router-dom';
import {
  Activity,
  BookMarked,
  Captions,
  Film,
  Globe2,
  HardDriveDownload,
  HelpCircle,
  History,
  LayoutDashboard,
  ListOrdered,
  Menu,
  Mic,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import { ToastViewport } from '@/components/ui/Primitives';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { DiagnosticsPage } from '@/features/diagnostics/DiagnosticsPage';
import { GlossaryPage } from '@/features/glossary/GlossaryPage';
import { HelpPage } from '@/features/help/HelpPage';
import { HistoryPage } from '@/features/history/HistoryPage';
import { LanguageExplorerPage } from '@/features/languages/LanguageExplorerPage';
import { LiveTranslatePage } from '@/features/live-audio/LiveTranslatePage';
import { ModelLibraryPage } from '@/features/models/ModelLibraryPage';
import { PrivacyPage } from '@/features/privacy/PrivacyPage';
import { QueuePage } from '@/features/queue/QueuePage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { StudioPage } from '@/features/studio/StudioPage';
import { SubtitleEditorPage } from '@/features/subtitles/SubtitleEditorPage';
import { useAppStore } from '@/store/useAppStore';

interface NavSection {
  label: string;
  items: Array<{ to: string; label: string; icon: React.ReactNode }>;
}

const NAV_SECTIONS: NavSection[] = [
  {
    label: 'Workspace',
    items: [
      { to: '/', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
      { to: '/studio', label: 'Translation Studio', icon: <Film className="h-4 w-4" /> },
      { to: '/live', label: 'Live Translate', icon: <Mic className="h-4 w-4" /> },
      { to: '/subtitles', label: 'Subtitle Editor', icon: <Captions className="h-4 w-4" /> },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: '/models', label: 'Model Library', icon: <HardDriveDownload className="h-4 w-4" /> },
      { to: '/languages', label: 'Language Explorer', icon: <Globe2 className="h-4 w-4" /> },
      { to: '/glossary', label: 'Glossary & TM', icon: <BookMarked className="h-4 w-4" /> },
    ],
  },
  {
    label: 'Operations & Trust',
    items: [
      { to: '/queue', label: 'Processing Queue', icon: <ListOrdered className="h-4 w-4" /> },
      { to: '/history', label: 'Translation History', icon: <History className="h-4 w-4" /> },
      { to: '/privacy', label: 'Privacy Center', icon: <ShieldCheck className="h-4 w-4" /> },
      { to: '/diagnostics', label: 'Diagnostics', icon: <Activity className="h-4 w-4" /> },
      { to: '/settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
      { to: '/help', label: 'Help & Manual', icon: <HelpCircle className="h-4 w-4" /> },
    ],
  },
];

const AppShell: React.FC = () => {
  const {
    initialize,
    preferences,
    jobs,
    installedModels,
    toasts,
    dismissToast,
    updatePreferences,
  } = useAppStore();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  const activeJobsCount = jobs.filter((j) => j.status === 'RUNNING').length;
  const installedCount = installedModels.filter((m) => m.state === 'INSTALLED').length;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between py-4 px-3">
      <div>
        {/* Brand */}
        <div className="flex items-center justify-between px-2.5 pb-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)]/15 border border-[var(--accent)]/30">
              <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
                <path
                  d="M6 21V11M11 24V8M16 19V13M21 22V10M26 20V12"
                  stroke="#4F7DF3"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-[var(--text-primary)]">
                LINGUAFLOW
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">Local AI Studio</div>
            </div>
          </div>

          <button
            type="button"
            className="lg:hidden text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Sections */}
        <nav className="space-y-5" aria-label="Primary navigation">
          {NAV_SECTIONS.map((section) => (
            <div key={section.label}>
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {section.label}
              </div>
              <div className="space-y-0.5">
                {section.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileNavOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                      }`
                    }
                  >
                    <span className="flex items-center gap-2.5">
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                    {item.to === '/queue' && activeJobsCount > 0 && (
                      <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] text-white font-mono-code">
                        {activeJobsCount}
                      </span>
                    )}
                    {item.to === '/models' && installedCount > 0 && (
                      <span className="rounded-full bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)] font-mono-code">
                        {installedCount}
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom status + theme */}
      <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3 px-1">
        {preferences.strictOfflineMode && (
          <div className="flex items-center gap-2 rounded-lg bg-[var(--success-soft)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--success)]">
            <WifiOff className="h-3.5 w-3.5" />
            <span>Strict Offline Mode</span>
          </div>
        )}
        <button
          type="button"
          onClick={() =>
            void updatePreferences({
              theme: preferences.theme === 'dark' ? 'light' : 'dark',
            })
          }
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <span className="flex items-center gap-2">
            {preferences.theme === 'dark' ? (
              <Moon className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5" />
            )}
            <span>{preferences.theme === 'dark' ? 'Dark Graphite' : 'Light Studio'}</span>
          </span>
          <span className="text-[10px] font-mono-code text-[var(--text-muted)]">
            {preferences.qualityProfile}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Left Rail */}
      <aside className="hidden lg:block w-60 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-panel)] overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-50 w-64 bg-[var(--bg-panel)] border-r border-[var(--border-subtle)] overflow-y-auto">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Scroll Pane */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Compact Mobile Header */}
        <header className="flex lg:hidden items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-3">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold tracking-tight">LINGUAFLOW</span>
          <span className="text-[11px] font-mono-code text-[var(--text-muted)]">
            {installedCount} models
          </span>
        </header>

        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="mx-auto max-w-7xl">
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/studio" element={<StudioPage />} />
              <Route path="/live" element={<LiveTranslatePage />} />
              <Route path="/subtitles" element={<SubtitleEditorPage />} />
              <Route path="/models" element={<ModelLibraryPage />} />
              <Route path="/languages" element={<LanguageExplorerPage />} />
              <Route path="/glossary" element={<GlossaryPage />} />
              <Route path="/queue" element={<QueuePage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/diagnostics" element={<DiagnosticsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/help" element={<HelpPage />} />
            </Routes>
          </div>
        </main>
      </div>

      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};

export const App: React.FC = () => (
  <HashRouter>
    <AppShell />
  </HashRouter>
);

export default App;
