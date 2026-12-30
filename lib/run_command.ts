import type { CommandDispatch, CommandFailed, CommandSucceeded } from '../services/event_emitter.service'
import type { createRouter } from './router'

/** Runs a command and says how it went. `dispatch` doesn't throw when a command fails, it returns the error. */
export async function runCommand(router: Pick<ReturnType<typeof createRouter>, 'dispatch'>, e: CommandDispatch): Promise<CommandSucceeded | CommandFailed> {
  const { route, env } = e.payload
  const result = await router.dispatch(route, env)
  if (!result.success) return { type: 'command.failed', payload: { env, error: result.error } }
  return { type: 'command.succeeded', payload: env }
}
