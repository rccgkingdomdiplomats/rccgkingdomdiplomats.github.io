import js from '@eslint/js';
import ts from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import rulesPlugin from '@firebase/eslint-plugin-security-rules';

export default ts.config(
  { ignores: ['dist', 'node_modules', 'dist-e2e'] },
  rulesPlugin.configs['flat/recommended'],
  ...[js.configs.recommended, ...ts.configs.recommended].map((c) => ({ ...c, files: ['**/*.{js,ts,tsx,mjs}'] })),
  {
    files: ['**/*.{ts,tsx,mjs}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': hooks },
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'warn', '@typescript-eslint/no-explicit-any': 'off' },
  },
);
