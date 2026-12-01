const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withStringsXml,
} = require('expo/config-plugins');

const SHORTCUT_ID = 'muddy_hands_voice';
const SHORTCUT_URI = 'bsdiary://muddy-hands';
const SHORT_LABEL_KEY = 'muddy_hands_shortcut_short_label';
const LONG_LABEL_KEY = 'muddy_hands_shortcut_long_label';

const SHORTCUTS_XML = `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
  <shortcut
    android:shortcutId="${SHORTCUT_ID}"
    android:enabled="true"
    android:icon="@mipmap/ic_launcher"
    android:shortcutShortLabel="@string/${SHORT_LABEL_KEY}"
    android:shortcutLongLabel="@string/${LONG_LABEL_KEY}">
    <intent
      android:action="android.intent.action.VIEW"
      android:data="${SHORTCUT_URI}" />
  </shortcut>
</shortcuts>
`;

function withMuddyHandsStrings(config) {
  return withStringsXml(config, modConfig => {
    modConfig.modResults = AndroidConfig.Strings.setStringItem(
      [
        { $: { name: SHORT_LABEL_KEY }, _: 'Muddy-Hands Voice' },
        { $: { name: LONG_LABEL_KEY }, _: 'Muddy-Hands Voice Log' },
      ],
      modConfig.modResults
    );
    return modConfig;
  });
}

function withMuddyHandsShortcutsXml(config) {
  return withDangerousMod(config, [
    'android',
    async modConfig => {
      const xmlDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
        'xml'
      );
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.writeFileSync(path.join(xmlDir, 'shortcuts.xml'), SHORTCUTS_XML, 'utf8');
      return modConfig;
    },
  ]);
}

function withMuddyHandsManifestMeta(config) {
  return withAndroidManifest(config, modConfig => {
    const mainActivity = AndroidConfig.Manifest.getMainActivityOrThrow(modConfig.modResults);
    if (!Array.isArray(mainActivity['meta-data'])) {
      mainActivity['meta-data'] = [];
    }

    const existing = mainActivity['meta-data'].find(
      item => item?.$?.['android:name'] === 'android.app.shortcuts'
    );

    if (existing) {
      existing.$['android:resource'] = '@xml/shortcuts';
    } else {
      mainActivity['meta-data'].push({
        $: {
          'android:name': 'android.app.shortcuts',
          'android:resource': '@xml/shortcuts',
        },
      });
    }

    return modConfig;
  });
}

function withMuddyHandsShortcut(config) {
  config = withMuddyHandsStrings(config);
  config = withMuddyHandsShortcutsXml(config);
  config = withMuddyHandsManifestMeta(config);
  return config;
}

module.exports = withMuddyHandsShortcut;
