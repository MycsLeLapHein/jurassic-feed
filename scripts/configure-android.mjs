import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateNotificationSounds } from './generate-sounds.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const androidDir = path.join(rootDir, 'android');
const appDir = path.join(androidDir, 'app');
const mainDir = path.join(appDir, 'src', 'main');
const javaPkgDir = path.join(mainDir, 'java', 'com', 'jurassicfeed', 'app');

if (!fs.existsSync(androidDir)) {
  console.error('android/ directory does not exist. Run "npx cap add android" first.');
  process.exit(1);
}

const versionInfoPath = path.join(rootDir, 'dist', 'version.json');
const versionInfo = fs.existsSync(versionInfoPath)
  ? JSON.parse(fs.readFileSync(versionInfoPath, 'utf8'))
  : { appVersion: '2.6', build: 1, nativeVersionCode: 1 };

const versionCode = Number(versionInfo.nativeVersionCode || versionInfo.build || 1);
const versionName = `${versionInfo.appVersion}.${versionInfo.build}`;

// 1. Copy custom native Java classes (MainActivity + AppUpdaterPlugin)
const androidSrcDir = path.join(rootDir, 'android-src');
fs.mkdirSync(javaPkgDir, { recursive: true });
for (const file of ['MainActivity.java', 'AppUpdaterPlugin.java']) {
  fs.copyFileSync(
    path.join(androidSrcDir, file),
    path.join(javaPkgDir, file)
  );
}

// 2. Copy monochrome notification icon drawable and generate 6 custom notification sounds
const drawableDir = path.join(mainDir, 'res', 'drawable');
fs.mkdirSync(drawableDir, { recursive: true });
fs.copyFileSync(
  path.join(androidSrcDir, 'ic_stat_jurassic.xml'),
  path.join(drawableDir, 'ic_stat_jurassic.xml')
);
const rawDir = path.join(mainDir, 'res', 'raw');
const sounds = generateNotificationSounds(rawDir);
console.log(`Generated ${sounds.length} Android notification sounds in res/raw/`);

// 3. Replace default Capacitor launcher icons with Jurassic Feed icons
const icon512 = path.join(rootDir, 'icon-512.png');
const icon192 = path.join(rootDir, 'icon-192.png');
const resDir = path.join(mainDir, 'res');
if (fs.existsSync(icon512) && fs.existsSync(icon192)) {
  const mipmaps = [
    ['mipmap-mdpi', icon192],
    ['mipmap-hdpi', icon192],
    ['mipmap-xhdpi', icon192],
    ['mipmap-xxhdpi', icon512],
    ['mipmap-xxxhdpi', icon512],
  ];
  for (const [folder, srcIcon] of mipmaps) {
    const dir = path.join(resDir, folder);
    if (fs.existsSync(dir)) {
      fs.copyFileSync(srcIcon, path.join(dir, 'ic_launcher.png'));
      fs.copyFileSync(srcIcon, path.join(dir, 'ic_launcher_round.png'));
      fs.copyFileSync(srcIcon, path.join(dir, 'ic_launcher_foreground.png'));
    }
  }
  const bgColorsXml = path.join(resDir, 'values', 'ic_launcher_background.xml');
  fs.writeFileSync(
    bgColorsXml,
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0F0E0D</color>\n</resources>\n`,
    'utf8'
  );
}

// 4. Enable Google Sign-In dependencies for @capacitor-firebase/authentication
const variablesGradlePath = path.join(androidDir, 'variables.gradle');
if (fs.existsSync(variablesGradlePath)) {
  let vars = fs.readFileSync(variablesGradlePath, 'utf8');
  if (!vars.includes('rgcfaIncludeGoogle')) {
    vars = vars.replace(
      /ext\s*\{/,
      'ext {\n    rgcfaIncludeGoogle = true'
    );
    fs.writeFileSync(variablesGradlePath, vars, 'utf8');
  }
}

// 5. Patch AndroidManifest.xml with notifications + boot + in-app APK install permissions
const manifestPath = path.join(mainDir, 'AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');
const requiredPermissions = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.USE_EXACT_ALARM',
  'android.permission.WAKE_LOCK',
  'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
  'android.permission.REQUEST_INSTALL_PACKAGES',
];
const missingPerms = requiredPermissions
  .filter((perm) => !manifest.includes(perm))
  .map((perm) => `    <uses-permission android:name="${perm}" />`);

if (missingPerms.length > 0) {
  manifest = manifest.replace(
    '</manifest>',
    `${missingPerms.join('\n')}\n</manifest>`
  );
  fs.writeFileSync(manifestPath, manifest, 'utf8');
}

// 6. Write shared debug keystore from base64 text so every GitHub Actions build has the exact same signature & SHA-1
const debugKeystoreB64 = path.join(androidSrcDir, 'debug-keystore.b64');
const debugKeystoreBin = path.join(androidSrcDir, 'debug.keystore');
const targetKeystore = path.join(appDir, 'debug.keystore');
if (fs.existsSync(debugKeystoreB64)) {
  const b64 = fs.readFileSync(debugKeystoreB64, 'utf8').replace(/\s+/g, '');
  fs.writeFileSync(targetKeystore, Buffer.from(b64, 'base64'));
} else if (fs.existsSync(debugKeystoreBin)) {
  fs.copyFileSync(debugKeystoreBin, targetKeystore);
} else {
  throw new Error('Missing android-src/debug-keystore.b64 — cannot build with fixed signature.');
}

// 7. Patch android/app/build.gradle with versionCode, versionName, and deterministic signing
const buildGradlePath = path.join(appDir, 'build.gradle');
let gradle = fs.readFileSync(buildGradlePath, 'utf8');
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);

if (!gradle.includes('signingConfigs')) {
  const signingBlock = `    signingConfigs {
        debug {
            def sharedKs = file("debug.keystore")
            if (sharedKs.exists()) {
                storeFile sharedKs
                storePassword "android"
                keyAlias "androiddebugkey"
                keyPassword "android"
            }
        }
        release {
            def ksPath = System.getenv("KEYSTORE_FILE")
            if (ksPath != null && !ksPath.isEmpty() && file(ksPath).exists()) {
                storeFile file(ksPath)
                storePassword System.getenv("KEYSTORE_PASSWORD")
                keyAlias System.getenv("KEY_ALIAS")
                keyPassword System.getenv("KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            def ksPath = System.getenv("KEYSTORE_FILE")
            if (ksPath != null && !ksPath.isEmpty() && file(ksPath).exists()) {
                signingConfig signingConfigs.release
            }
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
        }
    }`;

  gradle = gradle.replace(
    /buildTypes\s*\{\s*release\s*\{[\s\S]*?\}\s*\}/,
    signingBlock
  );
}
fs.writeFileSync(buildGradlePath, gradle, 'utf8');

// 8. Copy google-services.json if provided in project root
const rootGoogleServices = path.join(rootDir, 'google-services.json');
if (fs.existsSync(rootGoogleServices)) {
  fs.copyFileSync(rootGoogleServices, path.join(appDir, 'google-services.json'));
  console.log('Copied google-services.json into android/app/');
}

console.log(`Android project configured (v${versionName}, versionCode ${versionCode})`);
