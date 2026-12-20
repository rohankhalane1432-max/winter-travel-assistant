import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2, Snowflake } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { AppProvider } from './context/AppContext.jsx';
import { MainLayout } from './layouts/MainLayout.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { SignUpPage } from './pages/SignUpPage.jsx';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { AddJourneyPage } from './pages/AddJourneyPage.jsx';
import { MyJourneysPage } from './pages/MyJourneysPage.jsx';
import { RiskAnalysisPage } from './pages/RiskAnalysisPage.jsx';
import { AlternativesPage } from './pages/AlternativesPage.jsx';
import { NotificationsPage } from './pages/NotificationsPage.jsx';
import { JourneyHistoryPage } from './pages/JourneyHistoryPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';

function FullScreenLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 gap-3 text-slate-600">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-lg">
        <Snowflake className="h-6 w-6" />
      </div>
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
        Checking authentication session...
      </div>
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { isAuthenticated, authLoading } = useAuth();
  if (authLoading) return <FullScreenLoader />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <MainLayout>{children}</MainLayout>;
}

function PublicOnlyRoute({ children }) {
  const { isAuthenticated, authLoading } = useAuth();
  if (authLoading) return <FullScreenLoader />;
  if (isAuthenticated) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppProvider>
          <Routes>
            {/* Public Authentication Routes */}
            <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />
            <Route path="/signup" element={<PublicOnlyRoute><SignUpPage /></PublicOnlyRoute>} />
            <Route path="/forgot-password" element={<PublicOnlyRoute><ForgotPasswordPage /></PublicOnlyRoute>} />

            {/* Protected Application Routes */}
            <Route path="/" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
            <Route path="/journeys/new" element={<ProtectedRoute><AddJourneyPage /></ProtectedRoute>} />
            <Route path="/journeys" element={<ProtectedRoute><MyJourneysPage /></ProtectedRoute>} />
            <Route path="/analysis" element={<ProtectedRoute><RiskAnalysisPage /></ProtectedRoute>} />
            <Route path="/analysis/:journeyId" element={<ProtectedRoute><RiskAnalysisPage /></ProtectedRoute>} />
            <Route path="/alternatives" element={<ProtectedRoute><AlternativesPage /></ProtectedRoute>} />
            <Route path="/alternatives/:journeyId" element={<ProtectedRoute><AlternativesPage /></ProtectedRoute>} />
            <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
            <Route path="/history" element={<ProtectedRoute><JourneyHistoryPage /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
