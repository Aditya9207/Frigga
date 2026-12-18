import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { LibraryPage } from './pages/LibraryPage.jsx';
import { PlannerPage } from './pages/PlannerPage.jsx';
import { ConfigPage } from './pages/ConfigPage.jsx';
import { HistoryPage } from './pages/HistoryPage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <header className="app-header">
        <Link to="/" className="app-brand" style={{ textDecoration: 'none' }}>
          <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true">
            <rect width="32" height="32" rx="5" fill="#172D3E" />
            <path d="M7 10h7v4H7zm11 8h7v4h-7z" fill="#F1F0EB" />
            <path d="M14 12h4v8" stroke="#BE602E" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          </svg>
          <span>ReleaseMap</span>
          <span
            style={{
              fontWeight: 500,
              fontSize: '0.8rem',
              color: '#B8C2C8',
              borderLeft: '1px solid rgba(255,255,255,0.2)',
              paddingLeft: '0.65rem',
            }}
          >
            Release Control Desk
          </span>
        </Link>
        <div className="mono" style={{ fontSize: '0.75rem', color: '#B8C2C8' }}>
          Compatibility &amp; Rollback Planner
        </div>
      </header>
      <Routes>
        <Route path="/" element={<LibraryPage />} />
        <Route path="/projects/:id" element={<PlannerPage />} />
        <Route path="/projects/:id/config" element={<ConfigPage />} />
        <Route path="/projects/:id/history" element={<HistoryPage />} />
      </Routes>
    </BrowserRouter>
  );
}
