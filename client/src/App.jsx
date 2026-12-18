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
          <span>ReleaseMap</span>
          <span className="badge badge-neutral">Compatibility &amp; Rollback Planner</span>
        </Link>
        <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
          Deterministic BFS State-Space Planner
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
