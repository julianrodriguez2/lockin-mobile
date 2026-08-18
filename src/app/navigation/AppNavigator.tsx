import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { FoundationScreen } from '../screens/FoundationScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { tokens } from '../theme/tokens';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: tokens.color.background,
    border: tokens.color.border,
    card: tokens.color.surface,
    text: tokens.color.text,
  },
};

export function AppNavigator() {
  return (
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator>
        <Stack.Screen
          component={HomeScreen}
          name="Home"
          options={{ title: 'LockIn' }}
        />
        <Stack.Screen
          component={FoundationScreen}
          name="Foundation"
          options={{ title: 'Foundation' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
