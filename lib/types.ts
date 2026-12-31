import type { Envelope } from './router'

export type SlugString = `v${number}.${string}`

/** A class that the router can find a dependency by. */
export type Token<T = any> = new (...args: any[]) => T

/**
 * What every action has. `implements` only checks the methods: the static fields are checked when the action is added to
 * the Registry.
 */
export abstract class TelegramAction {
  public static readonly slug: SlugString
  public static readonly command: string[]
  public static readonly meta: { description: string; adminOnly?: boolean }
  /** What the constructor takes, in the same order. */
  public static readonly inject: readonly Token[]
  public abstract handle(envelope: Envelope): Promise<void> | void
  public authorize?(envelope: Envelope): Promise<boolean> | boolean
}
