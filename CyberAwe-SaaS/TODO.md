# CyberAw3h Finish Checklist (Export: PDF/XLSX)

- [x] Implement backend export routes for Audit: /api/audit/export/csv, /pdf, /xlsx
- [x] Implement backend export routes for Compliance reports: /api/compliance/reports/:reportId/export/csv, /pdf, /xlsx
- [x] Add PDF generation (pdfkit) + XLSX generation (exceljs) in backend export handlers
- [x] Update frontend API helpers (`frontend/src/lib/api.ts`) for CSV/PDF/XLSX export calls

- [x] Update frontend UI to select export format and download correct MIME types (`ReportsPage.tsx`, `AdminAuditPage.tsx`)
- [x] Ensure existing CSV routes still work (backwards compatibility)
- [x] Run backend typecheck + lint + tests
- [x] Run frontend typecheck


