#!/usr/bin/env node

import { Command } from 'commander';
import { registerConfigCommand } from './commands/config.js';
import { registerPluginsCommand } from './commands/plugins.js';
import { registerStartCommand } from './commands/start.js';
import { registerStatusCommand } from './commands/status.js';

const program = new Command();

program
  .name('plugcore')
  .description('PlugCore - HTTP logging proxy')
  .version('1.0.0');

registerStartCommand(program);
registerStatusCommand(program);
registerPluginsCommand(program);
registerConfigCommand(program);

program.parse();
