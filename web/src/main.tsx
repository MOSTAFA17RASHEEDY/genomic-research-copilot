import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import "./index.css";
import App from "./App.tsx";
import { QueryPage } from "./pages/QueryPage.tsx";
import { AnswerPage } from "./pages/AnswerPage.tsx";
import { HistoryPage } from "./pages/HistoryPage.tsx";
import { AuditPage } from "./pages/AuditPage.tsx";
import { McpPage } from "./pages/McpPage.tsx";
import { SettingsPage } from "./pages/SettingsPage.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />}>
          <Route index element={<QueryPage />} />
          <Route path="answer/:id" element={<AnswerPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="audit" element={<AuditPage />} />
          <Route path="mcp" element={<McpPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
