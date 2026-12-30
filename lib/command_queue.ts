import { merge, type Subject } from 'rxjs'
import { filter, mergeMap, share, tap } from 'rxjs/operators'
import { SwitchAction } from '../actions/switch.action'
import type { CommandDispatch, DomainEvent } from '../services/event_emitter.service'
import type { createRouter } from './router'
import { runCommand } from './run_command'

const isSwitch = (e: CommandDispatch) => e.payload.route === SwitchAction.slug

/**
 * Runs the commands from the bus one at a time, and puts how they went back on it. Starts when it's subscribed to.
 * The killswitch has a line of its own, so it doesn't wait for a slow download, and it also stops the commands that are
 * still waiting.
 */
export function commandQueue(router: Pick<ReturnType<typeof createRouter>, 'dispatch'>, eventBus$: Subject<DomainEvent>) {
  const commands$ = eventBus$.pipe(filter((e): e is CommandDispatch => e.type === 'command.dispatch'))
  const run = (e: CommandDispatch) => runCommand(router, e)

  return merge(
    commands$.pipe(
      filter((e) => !isSwitch(e)),
      mergeMap(run, 1)
    ),
    commands$.pipe(filter(isSwitch), mergeMap(run, 1))
  ).pipe(
    tap((ev) => {
      // The router has already logged why a command failed.
      if (ev.type === 'command.succeeded') console.log('Processed:', ev.payload.messageText)
      eventBus$.next(ev)
    }),
    share()
  )
}
