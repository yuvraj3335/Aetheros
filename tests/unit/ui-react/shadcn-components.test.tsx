// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Badge } from '../../../src/ui/react-app/src/components/ui/badge.js';
import { Button } from '../../../src/ui/react-app/src/components/ui/button.js';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../../src/ui/react-app/src/components/ui/card.js';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '../../../src/ui/react-app/src/components/ui/dialog.js';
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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../src/ui/react-app/src/components/ui/table.js';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../../../src/ui/react-app/src/components/ui/tabs.js';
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

  it('renders the migrated card, table, and tabs primitives without breaking accessibility roles', () => {
    render(
      <div>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Delivery managers</CardTitle>
              <CardDescription>Runtime queue posture stays visible here.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Destination</TableHead>
                    <TableHead scope="col">Health</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell>primary-http</TableCell>
                    <TableCell>healthy</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>

        <Tabs defaultValue="target">
          <TabsList aria-label="Evidence views">
            <TabsTrigger value="target">Destination payload</TabsTrigger>
            <TabsTrigger value="canonical">Canonical event</TabsTrigger>
          </TabsList>
          <TabsContent value="target">Destination body</TabsContent>
          <TabsContent value="canonical">Canonical body</TabsContent>
        </Tabs>
      </div>,
    );

    expect(screen.getByText('Delivery managers')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Destination' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'healthy' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Destination payload' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Destination body');
  });

  it('renders the migrated dialog primitive with an accessible title and description', () => {
    render(
      <Dialog open>
        <DialogContent showCloseButton={false}>
          <DialogTitle>Admin auth</DialogTitle>
          <DialogDescription>Store a browser-scoped key for this tab.</DialogDescription>
        </DialogContent>
      </Dialog>,
    );

    expect(screen.getByRole('dialog', { name: 'Admin auth' })).toBeInTheDocument();
    expect(screen.getByText('Store a browser-scoped key for this tab.')).toBeInTheDocument();
  });

  it('keeps default and outline button variants visually distinct after the migration audit', () => {
    const { rerender } = render(<Button type="button">Default action</Button>);

    const defaultButton = screen.getByRole('button', { name: 'Default action' });
    const defaultClassName = defaultButton.className;
    expect(defaultButton).toHaveAttribute('data-variant', 'default');

    rerender(<Button type="button" variant="outline">Outline action</Button>);

    const outlineButton = screen.getByRole('button', { name: 'Outline action' });
    expect(outlineButton).toHaveAttribute('data-variant', 'outline');
    expect(outlineButton.className).not.toBe(defaultClassName);
    expect(outlineButton.className).toContain('bg-transparent');
  });

  it('keeps destructive and error button variants visually distinct for destructive operator actions', () => {
    const { rerender } = render(<Button type="button" variant="error">Inline error</Button>);

    const errorButton = screen.getByRole('button', { name: 'Inline error' });
    const errorClassName = errorButton.className;
    expect(errorButton).toHaveAttribute('data-variant', 'error');

    rerender(<Button type="button" variant="destructive">Delete revision</Button>);

    const destructiveButton = screen.getByRole('button', { name: 'Delete revision' });
    expect(destructiveButton).toHaveAttribute('data-variant', 'destructive');
    expect(destructiveButton.className).not.toBe(errorClassName);
    expect(destructiveButton.className).toContain('bg-[var(--error)]');
  });
});
