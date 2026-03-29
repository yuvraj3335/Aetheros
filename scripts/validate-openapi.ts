import SwaggerParser from '@apidevtools/swagger-parser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const specPath = path.join(rootDir, 'openapi', 'admin-api.yaml');

const document = await SwaggerParser.validate(specPath);

console.log(`Validated OpenAPI ${document.openapi} spec: ${specPath}`);
