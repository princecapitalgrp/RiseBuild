#!/bin/bash
# sync-test: 2026-05-22T12:09 — verify this update on remote mac
set -euo pipefail

cd "$(dirname "$0")"

# ReactCodegen is a local CocoaPods pod sourced from ios/build/generated/ios.
# Generate those sources before xcodebuild, and keep Xcode DerivedData separate
# so clean builds do not delete ReactCodegen's own source inputs.
node node_modules/react-native/scripts/generate-codegen-artifacts.js -p . -o ios -t ios

# Run the xcodebuild command. Override CONFIGURATION=Debug only when a debug
# simulator build is explicitly needed; release-style verification is default.
: "${CONFIGURATION:=Release}"
: "${DERIVED_DATA_PATH:=ios/DerivedDataRelease}"
: "${ONLY_ACTIVE_ARCH:=YES}"

xcodebuild \
  -workspace ios/RisebySolis.xcworkspace \
  -scheme RisebySolis \
  -configuration "$CONFIGURATION" \
  -sdk iphonesimulator \
  -destination 'platform=iOS Simulator,id=0C333F8A-4681-4475-855E-6FFD70F12533,arch=arm64' \
  -derivedDataPath "$DERIVED_DATA_PATH" \
  ONLY_ACTIVE_ARCH="$ONLY_ACTIVE_ARCH" \
  build
