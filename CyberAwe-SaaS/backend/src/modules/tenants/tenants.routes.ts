import { Router } from "express";

export const tenantsRouter = Router();

tenantsRouter.get("/", (_request, response) => {
  response.json({
    data: [
      {
        name: "UMP Pilot",
        slug: "ump",
        productBrand: "CyberAwe"
      }
    ]
  });
});

tenantsRouter.get("/:slug/branding", (request, response) => {
  response.json({
    tenant: request.params.slug,
    branding: {
      productName: "CyberAwe",
      primaryColor: "#105c6e",
      accentColor: "#f0b429"
    }
  });
});

