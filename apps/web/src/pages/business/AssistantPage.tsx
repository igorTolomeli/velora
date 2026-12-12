import {
  Bot,
  CalendarCheck,
  CircleAlert,
  MessageSquarePlus,
  MessagesSquare,
  Send,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { EmptyState, LoadErrorState, LoadingState } from '../../components/EmptyState';
import { FormAlert } from '../../components/form/FormAlert';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { ApiError } from '../../shared/api/http-client';
import { describeError } from '../../modules/auth/auth.errors';
import { useActiveSession } from '../../modules/auth/useAuth';
import {
  businessPaths,
  createConversation,
  resumeConversation,
  sendConversationMessage,
} from '../../modules/business/business.api';
import type {
  AssistantStatus,
  Conversation,
  ConversationMessage,
} from '../../modules/business/business.types';
import { formatDateTime, formatTime } from '../../shared/datetime';
import { formatTimeSince } from '../../shared/format';
import { useApiResource } from '../../shared/hooks/useApiResource';
import { useSubmission } from '../../shared/hooks/useSubmission';
import styles from './AssistantPage.module.css';
import page from './BusinessPage.module.css';

const MAX_MESSAGE_LENGTH = 1000;
/** Errors raised before the API stored the customer's message, so the draft can be restored. */
const NOT_STORED_CODES = new Set([
  'VALIDATION_ERROR',
  'CONVERSATION_BUSY',
  'CONVERSATION_CLOSED',
  'ASSISTANT_NOT_CONFIGURED',
]);

export function AssistantPage() {
  const status = useApiResource<AssistantStatus>(businessPaths.assistantStatus);
  const list = useApiResource<{ conversations: Conversation[] }>(businessPaths.conversations);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { isSubmitting, run } = useSubmission();
  const [createError, setCreateError] = useState<string | null>(null);
  const conversations = list.data?.conversations ?? [];
  const activeId = selectedId ?? conversations[0]?.id ?? null;
  const configured = status.data?.configured ?? false;

  function startSimulation() {
    setCreateError(null);
    void run(async () => {
      try {
        const { conversation } = await createConversation();
        setSelectedId(conversation.id);
        list.reload();
      } catch (error) {
        setCreateError(describeError(error, 'Não foi possível iniciar a simulação.'));
      }
    });
  }

  return (
    <div className={page.page}>
      <PageHeader
        title="Atendimento IA"
        subtitle="Simule uma conversa de cliente com o assistente. Ele consulta serviços e horários reais e agenda pelo sistema."
        actions={
          <button
            type="button"
            className="button button--primary"
            onClick={startSimulation}
            disabled={isSubmitting}
          >
            <MessageSquarePlus size={18} aria-hidden="true" />
            Nova simulação
          </button>
        }
      />

      {status.data && !configured && (
        <FormAlert tone="danger">
          O assistente de IA não está configurado neste servidor. Defina <code>OPENAI_API_KEY</code>{' '}
          no arquivo <code>.env</code> e reinicie a API para conversar com a IA.
        </FormAlert>
      )}
      {createError && <FormAlert tone="danger">{createError}</FormAlert>}

      <div className={styles.inbox}>
        <aside className={styles.sidebar} aria-label="Conversas">
          <header className={styles.sidebarHeader}>
            <h2 className={styles.sidebarTitle}>Conversas</h2>
            {status.data?.model && <span className={styles.model}>{status.data.model}</span>}
          </header>
          {list.error ? (
            <LoadErrorState
              message={describeError(list.error, 'Tente novamente.')}
              onRetry={list.reload}
            />
          ) : !list.data ? (
            <LoadingState />
          ) : conversations.length === 0 ? (
            <EmptyState
              compact
              icon={MessagesSquare}
              title="Nenhuma conversa ainda"
              description="Inicie uma simulação para testar o atendimento."
            />
          ) : (
            <ul className={styles.conversationList}>
              {conversations.map((conversation) => (
                <li key={conversation.id}>
                  <button
                    type="button"
                    className={styles.conversationItem}
                    aria-current={conversation.id === activeId ? 'true' : undefined}
                    onClick={() => setSelectedId(conversation.id)}
                  >
                    <span className={styles.conversationTop}>
                      <strong>{conversation.customer?.fullName ?? conversation.title}</strong>
                      <span className={styles.time}>
                        {formatTimeSince(conversation.lastMessageAt)}
                      </span>
                    </span>
                    <span className={styles.preview}>
                      {conversation.preview ?? 'Sem mensagens'}
                    </span>
                    {conversation.status === 'handoff' && (
                      <StatusBadge tone="warning" label="Aguardando equipe" withDot />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className={styles.chat} aria-label="Conversa selecionada">
          {activeId ? (
            <ChatPanel
              key={activeId}
              conversationId={activeId}
              assistantConfigured={configured}
              onChanged={list.reload}
            />
          ) : (
            <EmptyState
              icon={Bot}
              title="Selecione ou inicie uma conversa"
              description="Você fará o papel do cliente. As respostas vêm do assistente de IA real."
            />
          )}
        </section>
      </div>
    </div>
  );
}

interface ChatPanelProps {
  conversationId: string;
  assistantConfigured: boolean;
  onChanged: () => void;
}

function ChatPanel({ conversationId, assistantConfigured, onChanged }: ChatPanelProps) {
  const { organization } = useActiveSession();
  const timezone = organization.timezone;
  const detail = useApiResource<{ conversation: Conversation; messages: ConversationMessage[] }>(
    businessPaths.conversation(conversationId),
  );
  const [appended, setAppended] = useState<ConversationMessage[]>([]);
  const [conversationOverride, setConversationOverride] = useState<Conversation | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { isSubmitting, run } = useSubmission();
  const endRef = useRef<HTMLDivElement>(null);

  const conversation = conversationOverride ?? detail.data?.conversation ?? null;
  const messages = [...(detail.data?.messages ?? []), ...appended];
  const inHandoff = conversation?.status === 'handoff';
  const canSend = inHandoff || assistantConfigured;

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages.length, pending]);

  function reloadFromServer() {
    setAppended([]);
    setConversationOverride(null);
    detail.reload();
  }

  function send(event?: FormEvent) {
    event?.preventDefault();
    const content = draft.trim();
    if (content === '' || isSubmitting) {
      return;
    }
    setError(null);
    setDraft('');
    setPending(content);
    void run(async () => {
      try {
        const result = await sendConversationMessage(conversationId, content);
        setAppended((current) => [...current, ...result.messages]);
        setConversationOverride(result.conversation);
      } catch (sendError) {
        const code = sendError instanceof ApiError ? sendError.code : null;
        if (code && NOT_STORED_CODES.has(code)) {
          setDraft(content);
        } else {
          reloadFromServer();
        }
        setError(
          describeError(sendError, 'O assistente não conseguiu responder. Tente novamente.'),
        );
      } finally {
        setPending(null);
        onChanged();
      }
    });
  }

  function resume() {
    setError(null);
    void run(async () => {
      try {
        const result = await resumeConversation(conversationId);
        setConversationOverride(result.conversation);
        onChanged();
      } catch (resumeError) {
        setError(describeError(resumeError, 'Não foi possível retomar o atendimento.'));
      }
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  }

  if (detail.error) {
    return (
      <LoadErrorState
        message={describeError(detail.error, 'Tente novamente.')}
        onRetry={detail.reload}
      />
    );
  }
  if (!detail.data || !conversation) {
    return <LoadingState />;
  }

  return (
    <>
      <header className={styles.chatHeader}>
        <div className={styles.chatHeading}>
          <h2 className={styles.chatTitle}>
            {conversation.customer?.fullName ?? conversation.title}
          </h2>
          <span className={styles.chatMeta}>
            Simulador ·{' '}
            {conversation.customer ? 'cliente identificado' : 'cliente ainda não identificado'}
          </span>
        </div>
        {inHandoff ? (
          <div className={styles.handoffActions}>
            <StatusBadge tone="warning" label="Aguardando equipe" withDot />
            <button
              type="button"
              className={`button button--secondary ${page.smallButton}`}
              onClick={resume}
              disabled={isSubmitting}
            >
              Devolver para a IA
            </button>
          </div>
        ) : assistantConfigured ? (
          <StatusBadge tone="success" label="IA atendendo" withDot />
        ) : (
          <StatusBadge tone="neutral" label="IA desativada" withDot />
        )}
      </header>

      {inHandoff && (
        <p className={styles.handoffNotice} role="status">
          <UsersRound size={16} aria-hidden="true" />A IA pausou este atendimento
          {conversation.handoffReason ? `: ${conversation.handoffReason}` : '.'} Novas mensagens
          ficam registradas para a equipe, sem resposta automática.
        </p>
      )}

      <div className={styles.messages} aria-live="polite">
        {messages.length === 0 && !pending && (
          <p className={styles.hint}>
            Escreva como se fosse um cliente, por exemplo: “Oi, quais serviços vocês oferecem?”
          </p>
        )}
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} timezone={timezone} />
        ))}
        {pending && (
          <>
            <div className={`${styles.bubble} ${styles.customer} ${styles.sending}`}>
              <p className={styles.text}>{pending}</p>
              <span className={styles.bubbleTime}>Enviando…</span>
            </div>
            {!inHandoff && (
              <div
                className={`${styles.bubble} ${styles.assistant} ${styles.typing}`}
                role="status"
              >
                <span className="sr-only">O assistente está digitando</span>
                <span className={styles.dot} aria-hidden="true" />
                <span className={styles.dot} aria-hidden="true" />
                <span className={styles.dot} aria-hidden="true" />
              </div>
            )}
          </>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className={styles.errorRow}>
          <FormAlert tone="danger">{error}</FormAlert>
        </div>
      )}

      <form className={styles.composer} onSubmit={send}>
        <label className="sr-only" htmlFor={`composer-${conversationId}`}>
          Mensagem do cliente
        </label>
        <textarea
          id={`composer-${conversationId}`}
          className={styles.input}
          rows={2}
          placeholder={
            canSend
              ? 'Mensagem do cliente… (Enter envia, Shift+Enter quebra linha)'
              : 'Configure o assistente de IA para conversar.'
          }
          value={draft}
          maxLength={MAX_MESSAGE_LENGTH}
          disabled={!canSend}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <button
          type="submit"
          className="button button--primary"
          disabled={!canSend || isSubmitting || draft.trim() === ''}
          aria-label="Enviar mensagem"
        >
          <Send size={18} aria-hidden="true" />
        </button>
      </form>
    </>
  );
}

function MessageBubble({ message, timezone }: { message: ConversationMessage; timezone: string }) {
  if (message.role === 'event') {
    const booked = message.event?.type === 'appointment_created' ? message.event : null;
    return (
      <div className={styles.event}>
        {booked ? (
          <>
            <CalendarCheck size={16} aria-hidden="true" />
            <span>
              Agendamento criado no sistema · {formatDateTime(booked.startsAt, timezone)} ·{' '}
              <a href="#/agenda">ver na agenda</a>
            </span>
          </>
        ) : (
          <>
            <CircleAlert size={16} aria-hidden="true" />
            <span>{message.content}</span>
          </>
        )}
      </div>
    );
  }

  const isCustomer = message.role === 'customer';
  return (
    <div className={`${styles.bubble} ${isCustomer ? styles.customer : styles.assistant}`}>
      <span className={styles.author}>
        {isCustomer ? (
          <>
            <UserRound size={12} aria-hidden="true" /> Cliente
          </>
        ) : (
          <>
            <Bot size={12} aria-hidden="true" /> Assistente
          </>
        )}
      </span>
      <p className={styles.text}>{message.content}</p>
      <span className={styles.bubbleTime}>{formatTime(message.createdAt, timezone)}</span>
    </div>
  );
}
