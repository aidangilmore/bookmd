import { dirname } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const require = createRequire(import.meta.url);

// ── Plugins (CJS, loaded via require) ──────────────────────────────
const nextPlugin = require("@next/eslint-plugin-next");
const reactPlugin = require("eslint-plugin-react");
const reactHooksPlugin = require("eslint-plugin-react-hooks");
const tseslint = require("typescript-eslint");
const globals = require("globals");
const importPlugin = require("eslint-plugin-import");
const jsxA11yPlugin = require("eslint-plugin-jsx-a11y");

const eslintConfig = [
  // ── Ignores ─────────────────────────────────────────────────────
  { ignores: ["src/generated/**", ".next/**", "node_modules/**"] },

  // ── Global language options ──────────────────────────────────────
  {
    name: "bookmd/language-options",
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
      parser: tseslint.parser,
      parserOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
        ecmaFeatures: { jsx: true },
      },
    },
  },

  // ── Next.js ─────────────────────────────────────────────────────
  {
    name: "next/recommended",
    plugins: {
      "@next/next": nextPlugin,
    },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules,
    },
  },

  // ── TypeScript ──────────────────────────────────────────────────
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    name: config.name || "bookmd/typescript-base",
  })),
  {
    name: "bookmd/typescript",
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/no-shadow": "error",
      "@typescript-eslint/array-type": ["error", { default: "array-simple" }],
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "separate-type-imports" },
      ],
    },
  },

  // ── React ───────────────────────────────────────────────────────
  {
    name: "bookmd/react",
    plugins: {
      react: reactPlugin,
      "react-hooks": reactHooksPlugin,
    },
    settings: {
      react: {
        version: "detect",
      },
    },
    rules: {
      ...reactPlugin.configs.recommended.rules,
      ...reactHooksPlugin.configs.recommended.rules,
      "react/react-in-jsx-scope": "off",
      "react/jsx-no-bind": "off",
      "react/jsx-curly-brace-presence": [
        "warn",
        { props: "never", children: "never" },
      ],
      "react/self-closing-comp": "warn",
      "react/function-component-definition": [
        "warn",
        { namedComponents: "function-declaration" },
      ],
    },
  },

  // ── Import ──────────────────────────────────────────────────────
  {
    name: "bookmd/import",
    plugins: {
      import: importPlugin,
    },
    rules: {
      ...importPlugin.configs.recommended.rules,
      ...importPlugin.configs.typescript.rules,
      "import/no-unresolved": "off", // handled by TypeScript
      "import/named": "off", // handled by TypeScript
      "import/namespace": "off", // handled by TypeScript
    },
    settings: {
      "import/parsers": {
        "@typescript-eslint/parser": [".ts", ".tsx"],
      },
      "import/resolver": {
        node: true,
      },
    },
  },

  // ── JSX A11y ────────────────────────────────────────────────────
  {
    name: "bookmd/jsx-a11y",
    plugins: {
      "jsx-a11y": jsxA11yPlugin,
    },
    rules: {
      ...jsxA11yPlugin.configs.recommended.rules,
    },
  },

  // ── General rules ───────────────────────────────────────────────
  {
    name: "bookmd/general",
    rules: {
      "no-console": ["warn", { allow: ["warn", "error", "info"] }],
      "prefer-const": "error",
      "prefer-template": "warn",
      "no-duplicate-imports": "error",
      "no-unused-expressions": "error",
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-var": "error",
      "prefer-arrow-callback": "warn",
      "no-debugger": "error",
      "no-alert": "error",
      curly: ["error", "multi-line"],
      "no-shadow": "off", // handled by @typescript-eslint/no-shadow
      "no-empty-function": ["error", { allow: ["methods"] }],
      "no-extra-boolean-cast": "error",
      "no-case-declarations": "error",
      "no-useless-catch": "error",
    },
  },
];

export default eslintConfig;
