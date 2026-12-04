import React from 'react';
import { ActiveModule } from '../components/AppShell';
import { SettingsTab } from './SettingsModule';
import { AttendanceActionWidget } from './administration/submodules/hr/components/AttendanceActionWidget';
import { DashboardMusicWidget } from './dashboard/components/DashboardMusicWidget';
import { useMusicPlayer } from '../context/MusicPlayerContext';

interface DashboardProps {
  onNavigate?: (mod: ActiveModule, subTab?: SettingsTab) => void;
}

export const DashboardModule: React.FC<DashboardProps> = () => {
  const { openMusicDrawer } = useMusicPlayer();

  return (
    <div className="w-full space-y-6 animate-fadeIn pb-8">
      {/* 1. Widget Principal de Marcación Rápida de Jornada Laboral */}
      <AttendanceActionWidget mode="interactive" />

      {/* 2. Grid global responsive (4 cols laptop, 3 medio, 2 tablet, 1 móvil) */}
      <div className="roma-grid-cards gap-5 items-start">
        {/* Columna 1: Widget de Música & Focus */}
        <DashboardMusicWidget onOpenWorkspaceMusic={() => openMusicDrawer('player')} />

        {/* Columnas 2 y 3 preparadas para futuros widgets o métricas operativas */}
      </div>
    </div>
  );
};
