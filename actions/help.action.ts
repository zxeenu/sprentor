import { TelegramClient } from '@mtcute/bun'
import type { Envelope } from '../lib/router'
import type { TelegramAction } from '../lib/types'
import { AuthService } from '../services/auth.service'
import { ALL_COMMANDS, CommandSwitchService } from '../services/command_switch.service'
import { type CommandInfo, ConfigService } from '../services/config.service'
import { GrantService } from '../services/grant.service'

/** Lists the commands that whoever asks can use in this chat. */
export class HelpAction implements TelegramAction {
  public static readonly slug = 'v1.list_commands'
  public static readonly command = ['.help', '.commands']
  public static readonly meta = { description: 'Show the commands you can use here' }
  public static readonly inject = [TelegramClient, AuthService, GrantService, ConfigService, CommandSwitchService] as const

  constructor(
    private readonly tg: TelegramClient,
    private readonly auth: AuthService,
    private readonly grants: GrantService,
    private readonly config: ConfigService,
    private readonly switches: CommandSwitchService
  ) {}

  async authorize(envelope: Envelope) {
    return await this.grants.mayUse(HelpAction.slug, envelope)
  }

  async handle(envelope: Envelope) {
    const msg = envelope.msg
    if (!msg) throw new Error('No msg found')

    const isAdmin = await this.auth.isAuthenticated(envelope)
    const granted = await this.grants.granted(envelope)
    // A grant for an admin command is never looked at, so it isn't shown as usable either.
    const commands = this.config.commands.filter((command) => isAdmin || (granted.has(command.slug) && !command.adminOnly))

    await this.tg.sendText(msg.chat.id, helpText(commands, await this.switches.disabled()), { replyTo: msg.id })
  }
}

/** Says which commands are switched off. Only the admin sees this while everything is off: .help is off too, then. */
export function helpText(commands: CommandInfo[], disabled: Set<string> = new Set()) {
  const line = ({ slug, names, description }: CommandInfo) => `${disabled.has(slug) ? '⛔ (switched off) ' : ''}${names.join(' or ')}: ${description}`
  const usual = commands.filter((command) => !command.adminOnly)
  const admin = commands.filter((command) => command.adminOnly)
  // Never start this with a dot: sprentor sees its own messages too.
  return [
    ...(disabled.has(ALL_COMMANDS) ? ['⛔ Everything is switched off for everyone but you. To undo that: .enable all'] : []),
    ['🤖 You can use these here:', ...usual.map(line)].join('\n'),
    ...(admin.length ? [['Only for the admin:', ...admin.map(line)].join('\n')] : [])
  ].join('\n\n')
}
