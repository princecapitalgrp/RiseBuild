/**
 * Config plugin that patches the generated ios/Podfile so `pod install`
 * succeeds with @react-native-firebase (Swift Firebase pods + AppCheckCore)
 * under React Native 0.76 / Xcode 26.
 *
 * Required together (see domain/... project memory "ios-archive-working-fixset"):
 *   1. `use_modular_headers!` — AppCheckCore's Swift pod requires modular
 *      headers for GoogleUtilities and friends; CocoaPods refuses to install
 *      without it.
 *   2. React-RuntimeApple modulemap blanking — under use_modular_headers!,
 *      React-RuntimeApple's generated modulemap collides with the one
 *      ReactCommon already provides ("Redefinition of module 'ReactCommon'").
 *      Its headers are still consumed via HEADER_SEARCH_PATHS, so blanking
 *      the modulemap file is safe (RN#45000/#44502).
 *   3. fmt consteval patch — Apple clang 21 (Xcode 26) trips FMT_USE_CONSTEVAL
 *      in fmt's <14000029L version guard; the guard needs widening
 *      (fmtlib/fmt#4740).
 *
 * `ios.useFrameworks: "static"` (needed for FirebaseAuth-Swift.h to exist)
 * is handled separately by the expo-build-properties plugin in app.json —
 * not duplicated here.
 */
const { withPodfile } = require('@expo/config-plugins');

const POST_INSTALL_MARKER = '# @generated begin withFirebasePodfileFixes-postinstall';
const POST_INSTALL_END_MARKER = '# @generated end withFirebasePodfileFixes-postinstall';

function withRNFirebaseStaticFrameworkFlag(config) {
  return withPodfile(config, (config) => {
    let contents = config.modResults.contents;
    if (!contents.includes('$RNFirebaseAsStaticFramework')) {
      contents = `$RNFirebaseAsStaticFramework = true\n\n${contents}`;
    }
    config.modResults.contents = contents;
    return config;
  });
}

// Matches the directive as an actual Ruby statement line, not just the
// phrase appearing inside a comment string elsewhere in the file (e.g. the
// explanatory comment written by withPostInstallNativeFixes below).
const USE_MODULAR_HEADERS_LINE = /^\s*use_modular_headers!\s*$/m;

function withUseModularHeaders(config) {
  return withPodfile(config, (config) => {
    let contents = config.modResults.contents;
    if (!USE_MODULAR_HEADERS_LINE.test(contents)) {
      if (!contents.includes('use_expo_modules!')) {
        throw new Error(
          "withFirebasePodfileFixes: could not find 'use_expo_modules!' in the generated Podfile to anchor use_modular_headers!"
        );
      }
      contents = contents.replace('use_expo_modules!\n', 'use_expo_modules!\n  use_modular_headers!\n');
    }
    config.modResults.contents = contents;
    return config;
  });
}

function withPostInstallNativeFixes(config) {
  return withPodfile(config, (config) => {
    let contents = config.modResults.contents;

    if (contents.includes(POST_INSTALL_MARKER)) {
      return config;
    }

    if (!contents.includes('post_install do |installer|')) {
      throw new Error(
        "withFirebasePodfileFixes: could not find 'post_install do |installer|' in the generated Podfile"
      );
    }

    const injected = `${POST_INSTALL_MARKER}
    installation_root = Pod::Config.instance.installation_root.to_s

    fmt_header = File.join(installation_root, 'Pods/fmt/include/fmt/base.h')
    if File.exist?(fmt_header)
      fmt_contents = File.read(fmt_header)
      fmt_patched = fmt_contents.gsub(
        '#elif defined(__apple_build_version__) && __apple_build_version__ < 14000029L',
        '#elif defined(__apple_build_version__)'
      )
      if fmt_patched != fmt_contents
        File.chmod(0644, fmt_header)
        File.write(fmt_header, fmt_patched)
      end
    end

    modulemap_path = File.join(installation_root, "Pods/Target Support Files/React-RuntimeApple/React-RuntimeApple.modulemap")
    if File.exist?(modulemap_path)
      modulemap_contents = File.read(modulemap_path)
      unless modulemap_contents.include?('blanked by withFirebasePodfileFixes')
        File.chmod(0644, modulemap_path)
        File.write(modulemap_path, "# blanked by withFirebasePodfileFixes to avoid ReactCommon module redefinition under use_modular_headers!\\n")
      end
    end
    ${POST_INSTALL_END_MARKER}
`;

    contents = contents.replace('post_install do |installer|\n', `post_install do |installer|\n    ${injected}\n`);

    config.modResults.contents = contents;
    return config;
  });
}

const withFirebasePodfileFixes = (config) => {
  config = withRNFirebaseStaticFrameworkFlag(config);
  config = withUseModularHeaders(config);
  config = withPostInstallNativeFixes(config);
  return config;
};

module.exports = withFirebasePodfileFixes;
