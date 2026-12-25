/**
 * Expo config plugin: injects our release signing into android/app/build.gradle
 * during `npx expo prebuild`, so signing is reproducible from git on any machine.
 * Keys/passwords are NOT in git — they are read from ~/.gradle/gradle.properties
 * or AGRI_RELEASE_* environment variables (AGRI_RELEASE_STORE_FILE,
 * AGRI_RELEASE_STORE_PASSWORD, AGRI_RELEASE_KEY_ALIAS, AGRI_RELEASE_KEY_PASSWORD).
 * If unset, the release build falls back to debug signing.
 *
 * Uses the official Expo mod plugins `withAppBuildGradle` and `withGradleProperties`:
 * https://docs.expo.dev/config-plugins/mods/#android-mods
 */
const { withAppBuildGradle, withGradleProperties } = require('@expo/config-plugins');

function findMatchingBrace(text, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

module.exports = function withReleaseSigning(config) {
  // Expo SDK 58 defaults CMAKE_OBJECT_PATH_MAX=1024 (PR #47791). On Windows,
  // Ninja 1.12.1 (CMake 3.31.6, set in user ~/.gradle/gradle.properties as
  // android.cmakeVersion=3.31.6) handles long object paths — no project override.
  config = withGradleProperties(config, (gradleConfig) => {
    gradleConfig.modResults = gradleConfig.modResults.filter((p) => p.key !== 'expo.android.cmakeObjectPathMax');
    return gradleConfig;
  });

  return withAppBuildGradle(config, (gradleConfig) => {
    let src = gradleConfig.modResults.contents;

    const releaseSigning = `
        release {
            def releaseStoreFile = project.findProperty('AGRI_RELEASE_STORE_FILE') ?: System.getenv('AGRI_RELEASE_STORE_FILE')
            if (releaseStoreFile) {
                storeFile file(releaseStoreFile)
                storePassword project.findProperty('AGRI_RELEASE_STORE_PASSWORD') ?: System.getenv('AGRI_RELEASE_STORE_PASSWORD')
                keyAlias project.findProperty('AGRI_RELEASE_KEY_ALIAS') ?: System.getenv('AGRI_RELEASE_KEY_ALIAS')
                keyPassword project.findProperty('AGRI_RELEASE_KEY_PASSWORD') ?: System.getenv('AGRI_RELEASE_KEY_PASSWORD')
            }
        }
`;

    if (!src.includes('AGRI_RELEASE_STORE_FILE')) {
      const signingIdx = src.indexOf('signingConfigs {');
      if (signingIdx !== -1) {
        const closeIdx = findMatchingBrace(src, signingIdx + 'signingConfigs {'.length - 1);
        if (closeIdx !== -1) src = src.slice(0, closeIdx) + releaseSigning + '    ' + src.slice(closeIdx);
      }
    }

    // Replace signingConfig ONLY in the `release` build type (not `debug`).
    const buildTypesIdx = src.indexOf('buildTypes {');
    if (buildTypesIdx !== -1) {
      const closeIdx = findMatchingBrace(src, buildTypesIdx + 'buildTypes {'.length - 1);
      const block = src.slice(buildTypesIdx, closeIdx);
      const releaseIdx = block.indexOf('release {');
      if (releaseIdx !== -1) {
        const head = block.slice(0, releaseIdx);
        const tail = block.slice(releaseIdx);
        if (!tail.includes('AGRI_RELEASE_STORE_FILE')) {
          const patchedTail = tail.replace(
            /signingConfig\s+signingConfigs\.debug/,
            "signingConfig project.findProperty('AGRI_RELEASE_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
          );
          src = src.slice(0, buildTypesIdx) + head + patchedTail + src.slice(closeIdx);
        }
      }
    }

    gradleConfig.modResults.contents = src;
    return gradleConfig;
  });
};
