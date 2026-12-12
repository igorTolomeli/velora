import { Router } from 'express';
import { z } from 'zod';
import { idParam } from '../../shared/http/params.js';
import { parseInput } from '../../shared/validation.js';
import { getTenantContext } from '../organizations/organization.middleware.js';
import { MAX_CUSTOMER_MESSAGE_LENGTH, type AssistantService } from './assistant.service.js';
import type { ConversationService } from './conversation.service.js';

const CONVERSATION_NOT_FOUND = 'Conversation not found.';

const sendMessageSchema = z.strictObject({
  content: z
    .string()
    .trim()
    .min(1, 'Escreva uma mensagem.')
    .max(
      MAX_CUSTOMER_MESSAGE_LENGTH,
      `A mensagem deve ter no máximo ${MAX_CUSTOMER_MESSAGE_LENGTH} caracteres.`,
    ),
});

/** Mounted behind `requireAuth` + `requireActiveOrganization`. */
export function createAssistantRouter(assistant: AssistantService): Router {
  const router = Router();
  router.get('/status', (_req, res) => {
    res.json(assistant.status());
  });
  return router;
}

/** Customer-service conversations. The simulator uses them today; WhatsApp can reuse them. */
export function createConversationRouter(
  conversations: ConversationService,
  assistant: AssistantService,
): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const { organization } = getTenantContext(req);
    res.json({ conversations: await conversations.list(organization.id) });
  });

  router.post('/', async (req, res) => {
    const { organization } = getTenantContext(req);
    res.status(201).json({ conversation: await conversations.create(organization.id) });
  });

  router.get('/:id', async (req, res) => {
    const { organization } = getTenantContext(req);
    const id = idParam(req, 'id', CONVERSATION_NOT_FOUND);
    const conversation = await conversations.getDto(organization.id, id);
    const messages = await conversations.visibleMessages(organization.id, id);
    res.json({ conversation, messages });
  });

  router.post('/:id/messages', async (req, res) => {
    const { organization } = getTenantContext(req);
    const id = idParam(req, 'id', CONVERSATION_NOT_FOUND);
    const { content } = parseInput(sendMessageSchema, req.body);
    res.json(await assistant.sendMessage(organization, id, content));
  });

  router.post('/:id/resume', async (req, res) => {
    const { organization } = getTenantContext(req);
    const id = idParam(req, 'id', CONVERSATION_NOT_FOUND);
    res.json({ conversation: await conversations.resume(organization.id, id) });
  });

  return router;
}
