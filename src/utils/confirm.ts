import { Alert, Platform } from 'react-native';

/**
 * Cross-platform confirmation dialog.
 * React Native Web's Alert ignores buttons, so on web we use window.confirm
 * to make destructive confirmations (delete, sign out) actually work.
 */
export function confirmAction(options: {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  onConfirm: () => void;
}): void {
  const { title, message, confirmText = 'OK', cancelText = 'Cancel', destructive = false, onConfirm } = options;
  if (Platform.OS === 'web') {
    const ok =
      typeof window !== 'undefined' && typeof window.confirm === 'function'
        ? window.confirm(`${title}\n\n${message}`)
        : false;
    if (ok) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: cancelText, style: 'cancel' },
    { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
}

/** Simple message dialog that works on native and web. */
export function notify(title: string, message?: string): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(message ? `${title}\n\n${message}` : title);
    }
    return;
  }
  Alert.alert(title, message);
}
