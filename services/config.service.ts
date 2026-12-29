import type { SlugString } from '../lib/types'

export type CommandInfo = { slug: SlugString; names: string[]; description: string; adminOnly: boolean }

export class ConfigService {
  public commandHandlers: Record<string, SlugString> = {}
  public commands: CommandInfo[] = []

  async setCommandHandlers(data: typeof this.commandHandlers) {
    this.commandHandlers = data
  }

  setCommands(data: CommandInfo[]) {
    this.commands = data
  }
}
