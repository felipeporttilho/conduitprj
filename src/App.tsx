import { useCallback, useEffect, useState } from 'react';
import SystemScreen, { SidebarLayout } from './screens/SystemScreen';
import UploadPage from './screens/UploadPage';
import UploadsScreen from './screens/UploadsScreen';
import type { DriveStatus } from './types/drive';
import SidebarUser from './components/SidebarUser';
import { useUserProfile } from './hooks/useUserProfile';

type View = 'system' | 'uploads' | 'newUpload' | 'drive' | 'settings';

type PlaceholderProps = {
  title: string;
  description: string;
};

function PlaceholderScreen({ title, description }: PlaceholderProps) {
  return (
    <div className="flex flex-1 items-center justify-center p-10">
      <div className="max-w-xl text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
          <svg aria-hidden viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor">
            <path d="M11 2a1 1 0 0 0-.9.56l-8 16A1 1 0 0 0 3 20h18a1 1 0 0 0 .9-1.44l-8-16A1 1 0 0 0 12 2h-1Zm.34 4h1.32l5.58 11H5.08L11.34 6ZM12 9a1 1 0 0 0-1 1v3a1 1 0 1 0 2 0v-3a1 1 0 0 0-1-1Zm0 6.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z" />
          </svg>
        </div>
        <h2 className="text-2xl font-semibold text-slate-900 mb-2">{title}</h2>
        <p className="text-slate-600">{description}</p>
      </div>
    </div>
  );
}

function App() {
  const [currentView, setCurrentView] = useState<View>('uploads');
  const [driveStatus, setDriveStatus] = useState<DriveStatus | null>(null);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const profileEnabled = !!driveStatus?.connected && !driveStatus?.authExpired;
  const { profile, loading: profileLoading } = useUserProfile(profileEnabled);

  const refreshDriveStatus = useCallback(async () => {
    setDriveLoading(true);
    setDriveError(null);
    try {
      const status = await window.conduit.drive.status();
      setDriveStatus(status);
    } catch (error) {
      console.error(error);
      setDriveError('Falha ao obter status do Drive');
    } finally {
      setDriveLoading(false);
    }
  }, []);

  const handleDriveConnect = useCallback(async () => {
    setDriveLoading(true);
    setDriveError(null);
    try {
      const status = await window.conduit.drive.connect();
      setDriveStatus(status);
    } catch (error) {
      console.error(error);
      setDriveError('Falha ao conectar ao Google Drive');
    } finally {
      setDriveLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshDriveStatus();
  }, [refreshDriveStatus]);

  const handleNewUpload = () => setCurrentView('newUpload');
  const handleGoToUploads = () => setCurrentView('uploads');

  const navItems = [
    {
      id: 'drive' as const,
      label: 'Conduit Drive',
      icon: (
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
          <path d="M12 3c-1.1 0-2 .9-2 2v3H7.5a4.5 4.5 0 0 0-.4 9H11v3c0 1.1.9 2 2 2a2 2 0 0 0 1.46-.64l5.5-6a2 2 0 0 0 0-2.72l-5.5-6A2 2 0 0 0 13 3h-1Zm0 2h1l5.5 6-5.5 6H12v-5H7.1a2.5 2.5 0 0 1 0-5H12V5Z" />
        </svg>
      ),
      accessory: driveStatus?.connected ? (
        <span className="text-emerald-600 flex items-center gap-1 text-sm font-medium">
          <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
            <path d="m8.5 13.3-2.8-2.8a1 1 0 0 0-1.4 1.4l3.5 3.5a1 1 0 0 0 1.4 0l6.5-6.5a1 1 0 0 0-1.4-1.4l-5.8 5.8Z" />
          </svg>
          Conectado
        </span>
      ) : null,
    },
    {
      id: 'uploads' as const,
      label: 'Uploads',
      icon: (
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
          <path d="M12 2a1 1 0 0 0-.7.3l-4 4a1 1 0 0 0 1.4 1.4L11 5.4V15a1 1 0 1 0 2 0V5.4l2.3 2.3a1 1 0 0 0 1.4-1.4l-4-4A1 1 0 0 0 12 2Zm-5 11a1 1 0 0 0-1 1v4a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3v-4a1 1 0 1 0-2 0v4a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-4a1 1 0 0 0-1-1Z" />
        </svg>
      ),
    },
    {
      id: 'settings' as const,
      label: 'Configurações',
      icon: (
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
          <path d="M12 2a1 1 0 0 0-1 1v1.26a7.04 7.04 0 0 0-1.6.66l-.9-.9a1 1 0 0 0-1.4 0l-1.4 1.4a1 1 0 0 0 0 1.42l.9.9a7.04 7.04 0 0 0-.66 1.6H3a1 1 0 0 0-1 1v2c0 .55.45 1 1 1h1.26c.14.57.37 1.1.66 1.6l-.9.9a1 1 0 0 0 0 1.4l1.4 1.4a1 1 0 0 0 1.42 0l.9-.9c.5.29 1.03.52 1.6.66V21c0 .55.45 1 1 1h2a1 1 0 0 0 1-1v-1.26c.57-.14 1.1-.37 1.6-.66l.9.9a1 1 0 0 0 1.4 0l1.4-1.4a1 1 0 0 0 0-1.42l-.9-.9c.29-.5.52-1.03.66-1.6H21a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-1.26a7.04 7.04 0 0 0-.66-1.6l.9-.9a1 1 0 0 0 0-1.4l-1.4-1.4a1 1 0 0 0-1.42 0l-.9.9a7.04 7.04 0 0 0-1.6-.66V3a1 1 0 0 0-1-1h-2Zm1 4.17c.54.14 1.05.36 1.52.65a1 1 0 0 0 .13.08c.47.3.9.66 1.27 1.07.3.36.56.75.77 1.16a1 1 0 0 0 .06.1c.3.47.52.98.66 1.52.02.05.02.1.02.15.11.43.17.88.17 1.34a6 6 0 1 1-4.6-5.86ZM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z" />
        </svg>
      ),
    },
  ];

  const renderContent = () => {
    switch (currentView) {
      case 'system':
        return <SystemScreen onNewUpload={handleNewUpload} />;
      case 'uploads':
        return <UploadsScreen onNewUpload={handleNewUpload} />;
      case 'newUpload':
        return (
          <UploadPage
            driveStatus={driveStatus}
            driveLoading={driveLoading}
            driveError={driveError}
            onDriveConnect={handleDriveConnect}
            onRefreshDriveStatus={refreshDriveStatus}
          />
        );
      case 'drive':
        return (
          <PlaceholderScreen
            title="Conduit Drive"
            description="Escolha a pasta remota e configure suas conexões. Em desenvolvimento."
          />
        );
      case 'settings':
        return (
          <PlaceholderScreen
            title="Configurações"
            description="Gerencie conta, plano e preferências. Em desenvolvimento."
          />
        );
      default:
        return null;
    }
  };

  return (
    <SidebarLayout
      sidebar={
        <div className="flex h-full flex-col">
          <div className="px-5 pt-6 pb-4 border-b border-slate-200">
            <button
              type="button"
              onClick={() => setCurrentView('uploads')}
              className="text-left"
            >
              <p className="text-xs uppercase tracking-[0.22em] text-slate-500 font-semibold">
                Conduit
              </p>
              <p className="text-xl font-semibold text-slate-900">Gerenciador</p>
            </button>
          </div>

          <div className="p-5 flex-1 flex flex-col gap-6">
            <button
              type="button"
              onClick={handleNewUpload}
              className="w-full rounded-xl bg-blue-600 px-4 py-3 text-white font-semibold shadow-md shadow-blue-200 transition hover:bg-blue-500 active:translate-y-[1px]"
            >
              Novo Upload
            </button>

            <nav className="space-y-2">
              {navItems.map((item) => {
                const isActive =
                  currentView === item.id ||
                  (item.id === 'uploads' && (currentView === 'newUpload' || currentView === 'system'));
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      item.id === 'uploads' ? handleGoToUploads() : setCurrentView(item.id)
                    }
                    className={`w-full flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition border ${
                      isActive
                        ? 'bg-slate-100 text-slate-900 border-slate-200'
                        : 'text-slate-700 border-transparent hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span className="text-slate-500">{item.icon}</span>
                      {item.label}
                    </span>
                    {item.accessory}
                  </button>
                );
              })}
            </nav>
          </div>

          <SidebarUser profile={profile} loading={profileLoading} />
        </div>
      }
    >
      {renderContent()}
    </SidebarLayout>
  );
}

export default App;
