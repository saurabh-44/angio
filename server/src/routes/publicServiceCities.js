import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { listServiceCities } from '../services/sites/siteService.js';

// No-auth public route: cities that have a site. The web form no longer uses
// it (it has a fixed India list); kept for older app builds that still do.
export const publicServiceCitiesRouter = Router();

publicServiceCitiesRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.set('Cache-Control', 'public, max-age=300');
    res.json({ items: await listServiceCities() });
  }),
);
