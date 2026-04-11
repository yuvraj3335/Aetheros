import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const dockerfilePath = path.resolve(import.meta.dirname, '../../../Dockerfile');

describe('Dockerfile packaging', () => {
  it('keeps the production image minimal and container-safe', () => {
    const dockerfile = fs.readFileSync(dockerfilePath, 'utf-8');

    expect(dockerfile).toContain('FROM node:20-alpine AS build');
    expect(dockerfile).toContain('FROM node:20-alpine AS runtime');
    expect(dockerfile).toContain('HEALTHCHECK');
    expect(dockerfile).toContain('EXPOSE 3000 9090');
    expect(dockerfile).toContain('USER node');
    expect(dockerfile).toContain('COPY --from=build /app/openapi ./openapi');
    expect(dockerfile).toContain('ENTRYPOINT ["dumb-init", "--"]');
    expect(dockerfile).toContain('CMD ["node", "dist/cli/index.js", "--no-open"]');
  });
});
