import { Router } from "express";

export const complianceRouter = Router();

complianceRouter.get("/reports", (request, response) => {
  response.json({
    tenant: request.tenant,
    data: [],
    message: "Audit-ready PDF and Excel report endpoint scaffold."
  });
});

