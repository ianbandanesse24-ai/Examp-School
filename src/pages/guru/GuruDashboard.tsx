import React, { useState } from 'react';
import { BookCheck, FolderKanban } from 'lucide-react';
import { AppShell, type NavItem } from '../../components/AppShell';
import { QuestionBankManager } from './QuestionBankManager';
import { EssayGradingPanel } from './EssayGradingPanel';

const GURU_NAV: NavItem[] = [
  { id: 'bank_soal', label: 'Bank Soal Saya', icon: <FolderKanban className="h-4 w-4" /> },
  { id: 'nilai_esai', label: 'Penilaian Esai', icon: <BookCheck className="h-4 w-4" /> },
];

export const GuruDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState('bank_soal');

  const activeTitle =
    GURU_NAV.find((n) => n.id === activeTab)?.label || 'Dashboard Guru';

  return (
    <AppShell
      navItems={GURU_NAV}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      title={activeTitle}
    >
      {activeTab === 'bank_soal' && <QuestionBankManager isAdminMode={false} />}
      {activeTab === 'nilai_esai' && <EssayGradingPanel isAdminMode={false} />}
    </AppShell>
  );
};
