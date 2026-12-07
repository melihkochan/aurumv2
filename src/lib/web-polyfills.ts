import { Platform } from 'react-native';

if (Platform.OS === 'web') {
  const webPlatform = Platform as typeof Platform & {
    constants?: {
      reactNativeVersion?: {
        major: number;
        minor: number;
        patch: number;
        prerelease: string | undefined;
      };
    };
  };

  if (!webPlatform.constants) {
    webPlatform.constants = {
      reactNativeVersion: { major: 0, minor: 88, patch: 1, prerelease: undefined },
    };
  }
}
