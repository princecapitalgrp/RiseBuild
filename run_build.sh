#!/bin/bash
# sync-test: 2026-05-22T12:09 — verify this update on remote mac
set -euo pipefail

cd "$(dirname "$0")"

# ReactCodegen is a local CocoaPods pod sourced from ios/build/generated/ios.
# Generate those sources before xcodebuild, and keep Xcode DerivedData separate
# so clean builds do not delete ReactCodegen's own source inputs.
node node_modules/react-native/scripts/generate-codegen-artifacts.js -p . -o ios -t ios

# Run the xcodebuild command
xcodebuild \
  -workspace ios/risebysolis.xcworkspace \
  -scheme risebysolis \
  -configuration Debug \
  -sdk iphonesimulator \
  -destination 'platform=iOS Simulator,id=0C333F8A-4681-4475-855E-6FFD70F12533,arch=arm64' \
  -derivedDataPath ios/DerivedData \
  build
