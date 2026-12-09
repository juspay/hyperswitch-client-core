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

function track(formId: FormId, done: Promise<void>): void {
  const waiting = applying.get(formId) ?? new Set<Promise<void>>();
  applying.set(formId, waiting);
  waiting.add(done);
  done.then(() => {
    waiting.delete(done);
    if (waiting.size === 0 && applying.get(formId) === waiting) {
      applying.delete(formId);
    }
  });
}

async function updatesOnScreen(formId: FormId): Promise<void> {
  const waiting = applying.get(formId);
  if (!waiting || waiting.size === 0) return;
  await Promise.all([...waiting]);
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

type Outcome = Omit<CommandResultPayload, 'commandId' | 'name'>;

/* ok says whether the command ran. A tokenize that the vault refused still
   ran: its refusal is the result, as it is for in-process callers. */
async function run(command: RawCommand): Promise<Outcome> {
  if (command.name === 'tokenize' && applying.has(command.formId)) {
    await updatesOnScreen(command.formId);
  }
  const form = getForm(command.formId);

  if (command.name === 'tokenize') {
    const result = form?.instance
      ? await form.instance.tokenize(command.providerData)
      : errorResult(
          undefined,
          'incomplete_field_set',
          `No form "${command.formId}" is open.`
        );
    return { ok: true, result };
  }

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
    /* Tracked before anything awaits, so a tokenize sent next finds it. */
    const done = update(options);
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
