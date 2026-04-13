module.exports = {
  root: true,
  env: { browser: true, es2020: true },
  extends: ["eslint:recommended", "plugin:@typescript-eslint/recommended", "plugin:vue/vue3-recommended"],
  parser: "vue-eslint-parser",
  parserOptions: { parser: "@typescript-eslint/parser", ecmaVersion: 2020, sourceType: "module" },
  plugins: ["@typescript-eslint", "vue"],
  ignorePatterns: ["dist/", "node_modules/"],
};
