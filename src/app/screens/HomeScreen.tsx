import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { RootStackParamList } from '../navigation/types';
import { tokens } from '../theme/tokens';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

export function HomeScreen({ navigation }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.eyebrow}>LOCAL-FIRST FOCUS</Text>
      <Text style={styles.title}>Lock in, one session at a time.</Text>
      <Text style={styles.body}>
        The native-capable foundation is ready. Focus sessions, profiles, and
        app restrictions arrive in later phases.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => navigation.navigate('Foundation')}
        style={styles.button}
      >
        <Text style={styles.buttonText}>View foundation status</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    color: tokens.color.mutedText,
    fontSize: 16,
    lineHeight: 24,
    marginTop: tokens.space.md,
  },
  button: {
    alignSelf: 'flex-start',
    backgroundColor: tokens.color.accent,
    borderRadius: tokens.radius.md,
    marginTop: tokens.space.xl,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.sm,
  },
  buttonText: {
    color: tokens.color.background,
    fontWeight: '700',
  },
  container: {
    backgroundColor: tokens.color.background,
    flex: 1,
    justifyContent: 'center',
    padding: tokens.space.lg,
  },
  eyebrow: {
    color: tokens.color.accent,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  title: {
    color: tokens.color.text,
    fontSize: 32,
    fontWeight: '700',
    lineHeight: 40,
    marginTop: tokens.space.sm,
  },
});
