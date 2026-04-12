import eslint from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ...reactHooks.configs.flat.recommended,
    files: [
      'src/ui/react-app/src/**/*.{ts,tsx,js,jsx}',
      'tests/unit/ui-react/**/*.{ts,tsx,js,jsx}',
    ],
  },
  {
    ...jsxA11y.flatConfigs.recommended,
    files: [
      'src/ui/react-app/src/**/*.{ts,tsx,js,jsx}',
      'tests/unit/ui-react/**/*.{ts,tsx,js,jsx}',
    ],
  },
  {
    ignores: ['dist/', 'node_modules/'],
  },
);
