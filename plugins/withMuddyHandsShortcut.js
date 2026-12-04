const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withMainActivity,
  withStringsXml,
} = require('expo/config-plugins');

const VAANI_SHORTCUT_ID = 'bs_vaani_smart_ear';
const VAANI_SHORTCUT_URI = 'bsdiary://vaani';
const VAANI_SHORT_LABEL_KEY = 'bs_vaani_shortcut_short_label';
const VAANI_LONG_LABEL_KEY = 'bs_vaani_shortcut_long_label';

const SHORTCUT_ID = 'muddy_hands_voice';
const SHORTCUT_URI = 'bsdiary://muddy-hands';
const SHORT_LABEL_KEY = 'muddy_hands_shortcut_short_label';
const LONG_LABEL_KEY = 'muddy_hands_shortcut_long_label';

const SHORTCUTS_XML = `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
  <shortcut
    android:shortcutId="${VAANI_SHORTCUT_ID}"
    android:enabled="true"
    android:icon="@mipmap/ic_launcher"
    android:shortcutShortLabel="@string/${VAANI_SHORT_LABEL_KEY}"
    android:shortcutLongLabel="@string/${VAANI_LONG_LABEL_KEY}">
    <intent
      android:action="android.intent.action.VIEW"
      android:data="${VAANI_SHORTCUT_URI}" />
  </shortcut>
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
        { $: { name: VAANI_SHORT_LABEL_KEY }, _: 'BS Vaani Voice' },
        { $: { name: VAANI_LONG_LABEL_KEY }, _: 'Open BS Vaani Smart Ear' },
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

const GEMINI_ROUTER_MARKER = '// BS_VAANI_GEMINI_VOICE_LAUNCH_ROUTER';

const GEMINI_HELPER_KOTLIN = `
  ${GEMINI_ROUTER_MARKER}
  private fun routeGeminiVoiceLaunchIfNeeded(incomingIntent: Intent?) {
    val targetIntent = incomingIntent ?: return
    val existingData = targetIntent.dataString
    if (existingData != null && existingData.startsWith("bsdiary://", ignoreCase = true)) {
      return
    }

    val isVoiceTrigger = try {
      val hasVoiceCategory = targetIntent.hasCategory(Intent.CATEGORY_VOICE)
      val voiceInteraction = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        isVoiceInteraction || isVoiceInteractionRoot
      } else {
        false
      }
      val assistantReferrers = setOf(
        "com.google.android.googlequicksearchbox",
        "com.google.android.apps.bard",
        "com.google.android.apps.googleassistant"
      )
      val refHost = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
        referrer?.host?.lowercase()
      } else {
        null
      }
      val fromAssistantReferrer = refHost != null && assistantReferrers.contains(refHost)
      hasVoiceCategory || voiceInteraction || fromAssistantReferrer
    } catch (_: Throwable) {
      false
    }

    if (isVoiceTrigger) {
      targetIntent.action = Intent.ACTION_VIEW
      targetIntent.data = Uri.parse("bsdiary://vaani?source=gemini")
      setIntent(targetIntent)
    }
  }
`;

function withGeminiVoiceLaunchMainActivity(config) {
  return withMainActivity(config, modConfig => {
    let contents = modConfig.modResults.contents;
    if (typeof contents !== 'string' || contents.includes(GEMINI_ROUTER_MARKER)) {
      return modConfig;
    }

    const isKotlin = modConfig.modResults.language === 'kt' || contents.includes('class MainActivity');
    if (!isKotlin) {
      return modConfig;
    }

    // 1. Add required Android imports idempotently
    const neededImports = ['import android.content.Intent', 'import android.net.Uri'];
    for (const imp of neededImports) {
      if (!contents.includes(imp)) {
        if (contents.includes('import android.os.Bundle')) {
          contents = contents.replace('import android.os.Bundle', `${imp}\nimport android.os.Bundle`);
        } else {
          contents = contents.replace(/(package\s+[^\n]+\n)/, `$1${imp}\n`);
        }
      }
    }

    // 2. Call routeGeminiVoiceLaunchIfNeeded(intent) in onCreate BEFORE super.onCreate(...)
    contents = contents.replace(
      /(\s*)(super\.onCreate\([^\n]*\))/,
      '$1routeGeminiVoiceLaunchIfNeeded(intent)$1$2'
    );

    // 3. Call routeGeminiVoiceLaunchIfNeeded(intent) in onNewIntent BEFORE super.onNewIntent(...)
    if (/override\s+fun\s+onNewIntent\s*\(/.test(contents)) {
      contents = contents.replace(
        /(\s*)(super\.onNewIntent\([^\n]*\))/,
        '$1routeGeminiVoiceLaunchIfNeeded(intent)$1$2'
      );
      const lastBrace = contents.lastIndexOf('}');
      if (lastBrace !== -1) {
        contents = `${contents.slice(0, lastBrace)}${GEMINI_HELPER_KOTLIN}\n}`;
      }
    } else {
      const onNewIntentBlock = `
  override fun onNewIntent(intent: Intent) {
    routeGeminiVoiceLaunchIfNeeded(intent)
    super.onNewIntent(intent)
  }
${GEMINI_HELPER_KOTLIN}`;
      const lastBrace = contents.lastIndexOf('}');
      if (lastBrace !== -1) {
        contents = `${contents.slice(0, lastBrace)}${onNewIntentBlock}\n}`;
      }
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });
}

function withMuddyHandsShortcut(config) {
  config = withMuddyHandsStrings(config);
  config = withMuddyHandsShortcutsXml(config);
  config = withMuddyHandsManifestMeta(config);
  config = withGeminiVoiceLaunchMainActivity(config);
  return config;
}

module.exports = withMuddyHandsShortcut;
