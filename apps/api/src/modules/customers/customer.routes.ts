import { Router } from 'express';
import { idParam } from '../../shared/http/params.js';
import { parseInput } from '../../shared/validation.js';
import { getTenantContext } from '../organizations/organization.middleware.js';
import {
  createCustomerSchema,
  listCustomersSchema,
  updateCustomerSchema,
} from './customer.schemas.js';
import type { CustomerService } from './customer.service.js';

/** Mounted behind `requireAuth` + `requireActiveOrganization`. All roles may manage customers. */
export function createCustomerRouter(customers: CustomerService): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const { organization } = getTenantContext(req);
    const input = parseInput(listCustomersSchema, req.query);
    res.json({ customers: await customers.list(organization.id, input) });
  });

  router.post('/', async (req, res) => {
    const { organization } = getTenantContext(req);
    const input = parseInput(createCustomerSchema, req.body);
    res.status(201).json({ customer: await customers.create(organization.id, input) });
  });

  router.get('/:id', async (req, res) => {
    const { organization } = getTenantContext(req);
    const id = idParam(req, 'id', 'Customer not found.');
    res.json({ customer: await customers.get(organization.id, id) });
  });

  router.patch('/:id', async (req, res) => {
    const { organization } = getTenantContext(req);
    const id = idParam(req, 'id', 'Customer not found.');
    const input = parseInput(updateCustomerSchema, req.body);
    res.json({ customer: await customers.update(organization.id, id, input) });
  });

  return router;
}
