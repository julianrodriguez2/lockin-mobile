import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppErrorBoundary } from './errors/AppErrorBoundary';
import { AppNavigator } from './navigation/AppNavigator';

export function AppShell() {
  return (
    <AppErrorBoundary>
      <SafeAreaProvider>
        <StatusBar barStyle="light-content" />
        <AppNavigator />
      </SafeAreaProvider>
    </AppErrorBoundary>
  );
}
