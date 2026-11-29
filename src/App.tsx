import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProgressProvider } from './lib/progress';
import { SettingsProvider } from './lib/settings';
import { CalendarPage } from './pages/CalendarPage';
import { DayRoute } from './pages/DayPage';
import { GiftPage } from './pages/GiftPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  return (
    <ProgressProvider>
    <SettingsProvider>
      <HashRouter>
        <div className="app">
          <Routes>
            <Route path="/" element={<CalendarPage />} />
            <Route path="/dia/:n" element={<DayRoute />} />
            <Route path="/ajustes" element={<SettingsPage />} />
            <Route path="/regalo" element={<GiftPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </HashRouter>
    </SettingsProvider>
    </ProgressProvider>
  );
}
