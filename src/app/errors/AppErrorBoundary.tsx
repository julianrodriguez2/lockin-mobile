import type { ErrorInfo, PropsWithChildren } from 'react';
import { Component } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { tokens } from '../theme/tokens';

type State = { hasError: boolean };

export class AppErrorBoundary extends Component<PropsWithChildren, State> {
  override state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    if (__DEV__) {
      console.error('Unhandled application error', error, errorInfo);
    }
  }

  override render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Text style={styles.title}>LockIn needs to restart</Text>
          <Text style={styles.body}>
            Close and reopen the app. No focus-session behavior is active yet.
          </Text>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    backgroundColor: tokens.color.background,
    flex: 1,
    justifyContent: 'center',
    padding: tokens.space.lg,
  },
  body: {
    color: tokens.color.mutedText,
    textAlign: 'center',
  },
  title: {
    color: tokens.color.text,
    fontSize: 22,
    fontWeight: '700',
    marginBottom: tokens.space.sm,
  },
});
