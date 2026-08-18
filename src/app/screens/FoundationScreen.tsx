import { StyleSheet, Text, View } from 'react-native';

import { tokens } from '../theme/tokens';

const foundations = [
  'React Native UI and navigation',
  'Strict TypeScript domain/application boundary',
  'SQLite and native-platform adapter seams',
];

export function FoundationScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Phase 0 complete</Text>
      <Text style={styles.body}>
        This screen intentionally contains no focus timer, profile, or blocking
        functionality.
      </Text>
      {foundations.map(item => (
        <View key={item} style={styles.item}>
          <Text style={styles.bullet}>✓</Text>
          <Text style={styles.itemText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    color: tokens.color.mutedText,
    fontSize: 16,
    lineHeight: 24,
    marginTop: tokens.space.sm,
  },
  bullet: {
    color: tokens.color.accent,
    fontSize: 18,
    marginRight: tokens.space.sm,
  },
  container: {
    backgroundColor: tokens.color.background,
    flex: 1,
    padding: tokens.space.lg,
  },
  item: {
    alignItems: 'center',
    flexDirection: 'row',
    marginTop: tokens.space.lg,
  },
  itemText: {
    color: tokens.color.text,
    flex: 1,
    fontSize: 16,
  },
  title: {
    color: tokens.color.text,
    fontSize: 28,
    fontWeight: '700',
  },
});
