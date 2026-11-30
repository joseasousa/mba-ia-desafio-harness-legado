import tseslint from 'typescript-eslint'

export default [{
  files: ['{api,web}/**/*.{ts,tsx,mts,cts}'],
  ignores: ['**/node_modules/**', '**/dist/**'],
  languageOptions: { parser: tseslint.parser },
  plugins: { '@typescript-eslint': tseslint.plugin },
  linterOptions: { noInlineConfig: true },
  rules: {
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'all' }],
  },
}]
