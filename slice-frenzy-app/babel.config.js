module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Reanimated's babel plugin must be LAST. On SDK 57 this entry is a
    // belt-and-braces measure: babel-preset-expo already resolves and appends
    // 'react-native-worklets/plugin' when the package is installed, and
    // 'react-native-reanimated/plugin' is a shim that re-exports that same
    // module — so Babel dedupes the two rather than double-transforming.
    // Verified with `npx expo export`: bundles clean, worklets run on the UI thread.
    plugins: ['react-native-reanimated/plugin'],
  };
};
