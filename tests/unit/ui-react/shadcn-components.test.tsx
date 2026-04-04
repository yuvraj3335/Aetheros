// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Badge } from '../../../src/ui/react-app/src/components/ui/badge.js';
import { Button } from '../../../src/ui/react-app/src/components/ui/button.js';
import { Input } from '../../../src/ui/react-app/src/components/ui/input.js';
import { Label } from '../../../src/ui/react-app/src/components/ui/label.js';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '../../../src/ui/react-app/src/components/ui/select.js';
import { Separator } from '../../../src/ui/react-app/src/components/ui/separator.js';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '../../../src/ui/react-app/src/components/ui/tooltip.js';

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class ResizeObserver {
      disconnect(): void {}

      observe(): void {}

      unobserve(): void {}
    },
  );
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
});

describe('shadcn component batch', () => {
  it('renders the initial shadcn primitives without wiring them into operator routes', () => {
    render(
      <TooltipProvider>
        <div>
          <Badge>Healthy</Badge>
          <Button type="button">Review changes</Button>
          <Label htmlFor="destination">Destination</Label>
          <Input id="destination" defaultValue="stdout" />
          <Separator />
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button">Need help?</button>
            </TooltipTrigger>
            <TooltipContent>Operator guidance</TooltipContent>
          </Tooltip>
          <Select defaultValue="http">
            <SelectTrigger aria-label="Protocol">
              <SelectValue placeholder="Select protocol" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Available protocols</SelectLabel>
                <SelectItem value="http">HTTP</SelectItem>
                <SelectSeparator />
                <SelectItem value="otlp">OTLP</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </TooltipProvider>,
    );

    expect(screen.getByText('Healthy')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Review changes' })).toBeTruthy();
    expect(screen.getByLabelText('Destination')).toHaveValue('stdout');
    expect(screen.getByRole('button', { name: 'Need help?' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Protocol' })).toBeTruthy();
  });
});
