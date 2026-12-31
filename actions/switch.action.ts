import { TelegramClient } from '@mtcute/bun'
import { react } from '../lib/react'
import type { Envelope } from '../lib/router'
import type { TelegramAction } from '../lib/types'
import { AuthService } from '../services/auth.service'
import { ALL_COMMANDS, CommandSwitchService } from '../services/command_switch.service'
import { ConfigService } from '../services/config.service'

/** The killswitch. `.enable all` undoes `.disable all`, and leaves commands off that were switched off by name. */
export class SwitchAction implements TelegramAction {
  public static readonly slug = 'v1.switch_command'
  public static readonly command = ['.disable', '.enable']
  public static readonly meta = {
    description: 'Switch a command off or on for everyone but you, in every chat: .disable .dlv, or .disable all for all of them',
    adminOnly: true
  }
  public static readonly inject = [ConfigService, AuthService, CommandSwitchService, TelegramClient] as const

  constructor(
    private readonly config: ConfigService,
    private readonly auth: AuthService,
    private readonly switches: CommandSwitchService,
    private readonly tg: TelegramClient
  ) {}

  async authorize(envelope: Envelope) {
    return await this.auth.isAuthenticated(envelope)
  }

  async handle(envelope: Envelope) {
    const msg = envelope.msg
    if (!msg) throw new Error('No msg found')

    const [verb, target] = msg.text.split(/\s+/)
    // Admin commands are left out: nobody else can use them anyway.
    const slug =
      target?.toLowerCase() === 'all' ? ALL_COMMANDS : this.config.commands.find((command) => !command.adminOnly && command.names.includes(target ?? ''))?.slug
    if (!slug) {
      await react(this.tg, msg, '👎')
      return
    }

    if (verb === '.disable') await this.switches.disable(slug, msg.sender.id)
    else await this.switches.enable(slug)
    await react(this.tg, msg, '👍')
  }
}
