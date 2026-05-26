const raycast = require("@raycast/eslint-config");

module.exports = [
  ...raycast.flat(),
  {
    ignores: ["dist/**", "node_modules/**"],
  },
];
