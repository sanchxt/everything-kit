import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import Layout from './components/Layout';
import PackPage from './pages/PackPage';
import ToolPage from './pages/ToolPage';
import CategoryPage from './pages/CategoryPage';
import PacksPage from './pages/PacksPage';
import NotFound from './pages/NotFound';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<PackPage />} />
          <Route path="for" element={<PacksPage />} />
          <Route path="for/:audience" element={<PackPage />} />
          <Route path="c/:category" element={<CategoryPage />} />
          <Route path="tools/:slug" element={<ToolPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
