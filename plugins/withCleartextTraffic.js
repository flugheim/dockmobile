const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Nettverkstilgang for release-builds:
 *  - Tillater klartekst (http://) slik at appen kan nå Dockhand-servere i
 *    lokalnett uten å bli blokkert av Android 9+.
 *  - Setter opp en network security config som stoler på både system-CA-er og
 *    brukerinstallerte CA-er, slik at HTTPS mot servere med eget/egensignert
 *    sertifikat fungerer (Android ignorerer bruker-CA-er som standard).
 *
 * Settes i app.json under `plugins` som "./plugins/withCleartextTraffic".
 * Endringene er også commitet direkte i `android/`, siden CI ikke kjører prebuild.
 */

const NETWORK_SECURITY_CONFIG = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="true">
        <trust-anchors>
            <certificates src="system"/>
            <certificates src="user"/>
        </trust-anchors>
    </base-config>
</network-security-config>
`;

module.exports = function withCleartextTraffic(config) {
  config = withAndroidManifest(config, async (config) => {
    const application = config.modResults.manifest.application?.[0];
    if (application) {
      application.$['android:usesCleartextTraffic'] = 'true';
      application.$['android:networkSecurityConfig'] = '@xml/network_security_config';
    }
    return config;
  });

  config = withDangerousMod(config, [
    'android',
    async (config) => {
      const filePath = path.join(
        config.modRequest.platformProjectRoot,
        'app/src/main/res/xml/network_security_config.xml',
      );
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, NETWORK_SECURITY_CONFIG);
      return config;
    },
  ]);

  return config;
};
