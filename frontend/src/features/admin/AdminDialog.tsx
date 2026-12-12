import { useEffect, useRef, useState } from 'react';
import { Modal } from '../../components/Modal';
import {
  ApiError,
  changeEvent,
  type ProgrammeEvent,
  type EventMutation,
} from '../../lib/api';
import { when } from '../../lib/format';
import { EventForm } from './EventForm';
import { AddSeats } from './AddSeats';

export type Action =
  | { kind: 'create' }
  | { kind: 'edit' | 'add' | 'delete'; event: ProgrammeEvent };
type Props = {
  action: Action;
  userId: string;
  close: () => void;
  expired: () => void;
  refresh: () => void;
  finish: (id: string, event: ProgrammeEvent | null, message: string) => void;
};
const labels = {
  create: 'New event',
  edit: 'Edit event',
  add: 'Add seats',
  delete: 'Delete event',
};
const confirmations = {
  create: 'Event created',
  edit: 'Event updated',
  add: 'Seats added',
  delete: 'Event deleted',
};

function failure(reason: unknown, action: Action) {
  if (reason instanceof ApiError) {
    switch (reason.status) {
      case 403:
        return {
          message: 'Access denied. Sign out and use an administrator account.',
          blocked: true,
        };
      case 404:
        return {
          message: 'Event not found. Refresh the ledger to see current events.',
          blocked: true,
        };
      case 400:
        return reason.reason?.includes('maximum event capacity')
          ? {
              message:
                'This addition would exceed the capacity limit. Check the latest inventory.',
              blocked: true,
            }
          : {
              message: 'Invalid event input. Review the fields and try again.',
            };
      case 409:
        return {
          blocked: action.kind === 'delete',
          message:
            reason.reason ?? 'Event conflict. Check the current event details.',
        };
    }
  }
  return {
    message:
      'Couldn’t confirm the change. It may have been saved. Check the ledger before trying again.',
    blocked: true,
  };
}

export function AdminDialog({
  action,
  userId,
  close,
  expired,
  refresh,
  finish,
}: Props) {
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<{ message: string; blocked?: boolean }>();
  useEffect(() => () => request.current?.abort(), []);
  async function save(operation: EventMutation) {
    if (request.current || issue?.blocked) return;
    const controller = new AbortController();
    request.current = controller;
    setIssue(undefined);
    setBusy(true);
    try {
      const event = await changeEvent(userId, operation, controller.signal);
      if (controller.signal.aborted) return;
      // Capacity can only increase. A competing booking changes availability alone.
      if (
        action.kind === 'add' &&
        operation.kind === 'add' &&
        (!event ||
          event.capacity < action.event.capacity + operation.data.seats)
      )
        throw new Error('Unconfirmed capacity');
      const target = event ?? (action.kind === 'delete' ? action.event : null);
      if (!target) throw new Error('Missing event');
      finish(
        target.id,
        event,
        confirmations[action.kind] + ' · ' + target.eventCode,
      );
    } catch (reason) {
      if (controller.signal.aborted) return;
      if (reason instanceof ApiError && reason.status === 401) {
        expired();
        return;
      }
      request.current = null;
      setBusy(false);
      setIssue(failure(reason, action));
    }
  }
  const controls = { busy, save };
  const dismiss = issue?.blocked ? refresh : close;
  return (
    <Modal label={labels[action.kind]} busy={busy} close={dismiss}>
      <div className="admin-dialog">
        {action.kind !== 'create' && (
          <>
            <h2>{action.event.name}</h2>
            <p className="context">
              {action.event.eventCode} · {when(action.event.startsAt)}
            </p>
          </>
        )}
        {issue && <p role="alert">{issue.message}</p>}
        {issue?.blocked ? (
          <button className="primary" onClick={refresh}>
            Check ledger
          </button>
        ) : action.kind === 'delete' ? (
          <>
            <p>
              This permanently deletes the event. Events with confirmed or
              cancelled booking history cannot be deleted.
            </p>
            <div className="pair">
              <button className="text-action" disabled={busy} onClick={close}>
                Keep event
              </button>
              <button
                className="primary destroy"
                disabled={busy}
                onClick={() => save({ kind: 'delete', id: action.event.id })}
              >
                {busy ? 'Deleting…' : 'Delete event'}
              </button>
            </div>
          </>
        ) : action.kind === 'add' ? (
          <AddSeats {...controls} event={action.event} />
        ) : (
          <EventForm
            {...controls}
            event={action.kind === 'edit' ? action.event : undefined}
          />
        )}
      </div>
    </Modal>
  );
}

export type Controls = {
  busy: boolean;
  save: (operation: EventMutation) => void;
};
