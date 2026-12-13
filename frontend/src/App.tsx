import React, { useEffect, useState } from 'react';
import { AnimatedBackground } from './components/layout/AnimatedBackground';
import { Sidebar } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { DashboardPage } from './pages/DashboardPage';
import { VoiceAgentPage } from './pages/VoiceAgentPage';
import { WhatsAppPage } from './pages/WhatsAppPage';
import { CustomersPage } from './pages/CustomersPage';
import { CallHistoryPage } from './pages/CallHistoryPage';
import { ConversationHistoryPage } from './pages/ConversationHistoryPage';
import { LeadQualificationPage } from './pages/LeadQualificationPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { TestScenariosPage } from './pages/TestScenariosPage';
import { SettingsPage } from './pages/SettingsPage';
import { api } from './services/api';
import { NavPageId } from './types';

export function App() {
  const [activePage, setActivePage] = useState<NavPageId>('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [health, setHealth] = useState<{
    mongodb_connected: boolean;
    gemini_configured: boolean;
    whatsapp_mode: 'simulation' | 'live_cloud_api';
  } | null>(null);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
  }, [refreshTick]);

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage onNavigate={setActivePage} refreshTick={refreshTick} />;
      case 'voice-agent':
        return <VoiceAgentPage />;
      case 'whatsapp':
        return <WhatsAppPage refreshTick={refreshTick} />;
      case 'customers':
        return <CustomersPage refreshTick={refreshTick} />;
      case 'call-history':
        return <CallHistoryPage refreshTick={refreshTick} />;
      case 'conversation-history':
        return <ConversationHistoryPage refreshTick={refreshTick} />;
      case 'lead-qualification':
        return <LeadQualificationPage refreshTick={refreshTick} />;
      case 'analytics':
        return <AnalyticsPage refreshTick={refreshTick} />;
      case 'test-scenarios':
        return <TestScenariosPage refreshTick={refreshTick} />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage onNavigate={setActivePage} refreshTick={refreshTick} />;
    }
  };

  return (
    <div className="relative min-h-screen flex text-indigo-950">
      <AnimatedBackground />

      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        whatsappMode={health?.whatsapp_mode || 'simulation'}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar
          activePage={activePage}
          onOpenMobile={() => setMobileOpen(true)}
          onQuickStartCall={() => setActivePage('voice-agent')}
          onRefresh={() => setRefreshTick((t) => t + 1)}
          health={health}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 max-w-[1440px] w-full mx-auto">
          {renderPage()}
        </main>
      </div>
    </div>
  );
}

export default App;
