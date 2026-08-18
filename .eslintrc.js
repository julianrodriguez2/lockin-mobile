module.exports = {
  root: true,
  extends: ['@react-native', 'prettier'],
  ignorePatterns: ['android/', 'ios/', 'node_modules/', 'coverage/'],
  overrides: [
    {
      files: ['scripts/**/*.cjs'],
      env: {
        node: true,
      },
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: 'script',
      },
    },
  ],
};
