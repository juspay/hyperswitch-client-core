import { errorResult, messageOf } from '../core/results';
import type { FormId } from '../core/types';
import { hostBridge } from './bridge';
import type { HostBridge, RawCommand } from './bridge';
import { isElementType } from './descriptor';
import { getForm } from './forms';
import { FormEvent } from './protocol';
import type { CommandResultPayload, FieldCommandName } from './protocol';

const FIELD_COMMANDS: readonly string[] = ['focus', 'blur', 'clear'];

/* Updates not yet on screen, per form. The vault tokenizes the card its form
   last rendered (a saved card's token with the CVC typed for it), so a
   tokenize sent right after update(B) could still send card A. A tokenize
   waits for them, then one turn more, for the render the vault's own form
   makes once the field has handed it the change. */
const applying = new Map<FormId, Set<Promise<void>>>();

type Outcome = Omit<CommandResultPayload, 'commandId' | 'name'>;

function track(formId: FormId, done: Promise<void>): void {
  const waiting = applying.get(formId) ?? new Set<Promise<void>>();
  applying.set(formId, waiting);
  waiting.add(done);
  /* Settled either way: a failed update is answered as failed (run awaits it), and
     must not hold every later tokenize of the form, or go unhandled. */
  const settled = () => {
    waiting.delete(done);
    if (waiting.size === 0 && applying.get(formId) === waiting) {
      applying.delete(formId);
    }
  };
  done.then(settled, settled);
}

/* The tokenize under way, per form. A request stays bound to the card it was
   sent for until it finishes: an update that arrives meanwhile waits for it
   (the vault would otherwise cancel the request when the field changes under
   it), and a tokenize that arrives meanwhile joins it, as the native SDKs'
   own second calls do. The update is then on screen for the next tokenize. */
const tokenizing = new Map<FormId, Promise<Outcome>>();

async function updatesOnScreen(formId: FormId): Promise<void> {
  const waiting = applying.get(formId);
  if (!waiting || waiting.size === 0) return;
  /* For each to settle, not to succeed: a failed update was answered on its own. */
  await Promise.all([...waiting].map((done) => done.catch(() => undefined)));
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

/* ok says whether the command ran. A tokenize that the vault refused still
   ran: its refusal is the result, as it is for in-process callers. */
function tokenize(command: RawCommand): Promise<Outcome> {
  const formId = command.formId;
  const current = tokenizing.get(formId);
  if (current) return current;

  const outcome = (async (): Promise<Outcome> => {
    if (applying.has(formId)) await updatesOnScreen(formId);
    const form = getForm(formId);
    /* No form to tokenize in this engine (none open, still starting, or failed to
       start) is the SDK's state, not the shopper's input: sdk_not_ready, never a
       validation error a merchant would show the shopper. The native SDKs send a
       tokenize only once the form is ready, so this answers a race. */
    const result = form?.instance
      ? await form.instance.tokenize(command.providerData)
      : errorResult(
          undefined,
          'sdk_not_ready',
          !form
            ? `No form "${formId}" is open.`
            : form.failed
              ? `Form "${formId}" could not be initialised.`
              : `Form "${formId}" is not ready yet.`
        );
    return { ok: true, result };
  })();
  /* Registered before anything awaits, so an update sent next finds it. */
  tokenizing.set(formId, outcome);
  const finished = () => {
    if (tokenizing.get(formId) === outcome) tokenizing.delete(formId);
  };
  outcome.then(finished, finished);
  return outcome;
}

async function run(command: RawCommand): Promise<Outcome> {
  if (command.name === 'tokenize') return tokenize(command);
  const form = getForm(command.formId);

  if (FIELD_COMMANDS.includes(command.name)) {
    const elementType = command.elementType;
    const field = isElementType(elementType)
      ? form?.fields[elementType]?.()
      : undefined;
    if (!field) {
      return {
        ok: false,
        message: `Form "${command.formId}" has no "${String(elementType)}" field mounted.`,
      };
    }
    field[command.name as FieldCommandName]();
    return { ok: true };
  }

  /* The native SDKs send an update only to a field they have seen drawn, always with
     an options object, and do not read its result: a refusal here is answered for
     tests and logs, not acted on by the host. */
  if (command.name === 'update') {
    const elementType = command.elementType;
    const update = isElementType(elementType)
      ? form?.updaters[elementType]
      : undefined;
    if (!update) {
      return {
        ok: false,
        message: `Form "${command.formId}" has no "${String(elementType)}" field mounted.`,
      };
    }
    const options = command.options;
    if (!options) {
      return { ok: false, message: 'An update needs an options object.' };
    }
    /* After the tokenize under way, if any, with the field's updater as it is
       then: a field gone by that time has nothing left to update. */
    const busy = tokenizing.get(command.formId);
    const apply = () => {
      const now = isElementType(elementType)
        ? getForm(command.formId)?.updaters[elementType]
        : undefined;
      return now ? now(options) : Promise.resolve();
    };
    const done = busy ? busy.then(apply, apply) : update(options);
    /* Tracked before anything awaits, so a tokenize sent next finds it. */
    track(command.formId, done);
    await done;
    return { ok: true };
  }
  return { ok: false, message: `Unknown command "${command.name}".` };
}

/* Started once per engine, from the entry file: commands address a form by id,
   so no screen has to be listening for them. */
export function startCommands(bridge: HostBridge = hostBridge): () => void {
  return bridge.onCommand((command) => {
    const reply = (outcome: Outcome) =>
      bridge.emitForm(command.rootTag, FormEvent.CommandResult, {
        commandId: command.commandId,
        name: command.name,
        ...outcome,
      });

    run(command).then(reply, (error: unknown) =>
      reply({ ok: false, message: messageOf(error) })
    );
  });
}
