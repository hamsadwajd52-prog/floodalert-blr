// Extends app.json with values that must not live in a committed file.
//
// GOOGLE_MAPS_ANDROID_API_KEY is needed only for standalone Android builds
// (Expo Go ships its own key). Set it as an EAS environment variable for
// cloud builds, or in .env for local prebuilds. Without it the map renders
// blank in a release build but the rest of the app still works.

module.exports = ({ config }) => {
  const androidKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  const plugins = [...(config.plugins ?? [])];
  if (androidKey) {
    plugins.push(['react-native-maps', { androidGoogleMapsApiKey: androidKey }]);
  }
  return { ...config, plugins };
};
