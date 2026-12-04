import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const KEY = 'fieldhero.biometric.session.v1';
const options: SecureStore.SecureStoreOptions = {
  requireAuthentication: true,
  authenticationPrompt: 'Unlock FieldHero',
  keychainAccessible: SecureStore.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
};

export async function supportsStrongBiometrics(): Promise<boolean> {
  return (await LocalAuthentication.hasHardwareAsync()) &&
    (await LocalAuthentication.isEnrolledAsync()) &&
    (await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG;
}

// Call only after a fresh server-authorized login and explicit user opt-in.
export async function enableBiometricVault(session: string): Promise<void> {
  if (!session || !(await supportsStrongBiometrics())) {
    throw new Error('Strong enrolled biometrics required');
  }
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Enable FieldHero biometric unlocking',
    disableDeviceFallback: true,
    biometricsSecurityLevel: 'strong',
  });
  if (!result.success) throw new Error('Biometric enrollment cancelled');
  await SecureStore.setItemAsync(KEY, session, options);
}

// This releases a local credential, not a new server authorization.
// Caller must validate the session online or enforce a bounded offline lease.
export async function unlockBiometricVault(): Promise<string | null> {
  if (!(await supportsStrongBiometrics())) return null;
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Unlock FieldHero',
    disableDeviceFallback: true,
    biometricsSecurityLevel: 'strong',
  });
  if (!result.success) return null;
  return SecureStore.getItemAsync(KEY, options);
}

export async function clearBiometricVault(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY, options);
}
