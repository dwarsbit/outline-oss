import { i18n, react } from "@scholarkit/eslint-config";

export default [
  ...react,
  ...i18n,
  // The demo page is for us, in English.
  { files: ["demo/**"], rules: { "scholarkit/no-literal-text": "off" } },
];
