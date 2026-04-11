#!/usr/bin/env node

import { Command } from 'commander';
import { registerConfigCommand } from './commands/config.js';
import { registerPluginsCommand } from './commands/plugins.js';
import { registerRootStartAction, registerStartCommand } from './commands/start.js';
import { registerStatusCommand } from './commands/status.js';
import { registerFleetCommand } from './fleet.js';
import { registerHubCommand } from './hub.js';

const program = new Command();

program
  .name('aetheros')
  .description('Aetheros - drop-in observability sidecar')
  .version('1.0.0');

registerRootStartAction(program);
registerStartCommand(program);
registerStatusCommand(program);
registerPluginsCommand(program);
registerConfigCommand(program);
registerFleetCommand(program);
registerHubCommand(program);

program.parse();
