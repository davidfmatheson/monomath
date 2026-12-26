import playwright from 'eslint-plugin-playwright';
import baseConfig from '../../eslint.config.mjs';

export default [
  playwright.configs['flat/recommended'],
  ...baseConfig,
  {
    files: ['**/*.ts', '**/*.js'],
    rules: {
      // expectNoA11yViolations() wraps an expect() on axe-core results.
      'playwright/expect-expect': [
        'warn',
        { assertFunctionNames: ['expectNoA11yViolations'] },
      ],
      // Specs skip themselves when the site's mode (live or under
      // construction) isn't the one they cover.
      'playwright/no-skipped-test': ['warn', { allowConditional: true }],
    },
  },
];
