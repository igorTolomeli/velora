import { Router } from 'express';
import { idParam } from '../../shared/http/params.js';
import { parseInput } from '../../shared/validation.js';
import { getTenantContext, requirePermission } from '../organizations/organization.middleware.js';
import {
  createLocationSchema,
  createServiceSchema,
  updateLocationSchema,
  updateServiceSchema,
} from './catalog.schemas.js';
import type { CatalogService } from './catalog.service.js';

const SERVICE_NOT_FOUND = 'Service not found.';
const LOCATION_NOT_FOUND = 'Location not found.';

/** Mounted behind `requireAuth` + `requireActiveOrganization`. Reads are open to every member. */
export function createServiceRouter(catalog: CatalogService): Router {
  const router = Router();
  const canManage = requirePermission('catalog:manage');

  router.get('/', async (req, res) => {
    const { organization } = getTenantContext(req);
    res.json({ services: await catalog.listServices(organization.id) });
  });

  router.post('/', canManage, async (req, res) => {
    const { organization } = getTenantContext(req);
    const input = parseInput(createServiceSchema, req.body);
    res.status(201).json({ service: await catalog.createService(organization.id, input) });
  });

  router.get('/:id', async (req, res) => {
    const { organization } = getTenantContext(req);
    const id = idParam(req, 'id', SERVICE_NOT_FOUND);
    res.json({ service: await catalog.getService(organization.id, id) });
  });

  router.patch('/:id', canManage, async (req, res) => {
    const { organization } = getTenantContext(req);
    const id = idParam(req, 'id', SERVICE_NOT_FOUND);
    const input = parseInput(updateServiceSchema, req.body);
    res.json({ service: await catalog.updateService(organization.id, id, input) });
  });

  router.delete('/:id', canManage, async (req, res) => {
    const { organization } = getTenantContext(req);
    await catalog.deleteService(organization.id, idParam(req, 'id', SERVICE_NOT_FOUND));
    res.status(204).end();
  });

  return router;
}

export function createLocationRouter(catalog: CatalogService): Router {
  const router = Router();
  const canManage = requirePermission('catalog:manage');

  router.get('/', async (req, res) => {
    const { organization } = getTenantContext(req);
    res.json({ locations: await catalog.listLocations(organization.id) });
  });

  router.post('/', canManage, async (req, res) => {
    const { organization } = getTenantContext(req);
    const input = parseInput(createLocationSchema, req.body);
    res.status(201).json({ location: await catalog.createLocation(organization.id, input) });
  });

  router.patch('/:id', canManage, async (req, res) => {
    const { organization } = getTenantContext(req);
    const id = idParam(req, 'id', LOCATION_NOT_FOUND);
    const input = parseInput(updateLocationSchema, req.body);
    res.json({ location: await catalog.updateLocation(organization.id, id, input) });
  });

  router.delete('/:id', canManage, async (req, res) => {
    const { organization } = getTenantContext(req);
    await catalog.deleteLocation(organization.id, idParam(req, 'id', LOCATION_NOT_FOUND));
    res.status(204).end();
  });

  return router;
}
