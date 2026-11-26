import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LanguageProvider } from '../context/LanguageContext';
import { PlayerProvider } from '../context/PlayerContext';
import { AdProvider } from '../context/AdContext';
import { COLORS } from '../theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <PlayerProvider>
          <AdProvider>
            <StatusBar style="dark" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: COLORS.bg },
                animation: 'slide_from_right',
                orientation: 'default',
              }}
            >
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="games/solitaire" />
              <Stack.Screen name="games/sudoku" />
              <Stack.Screen name="games/crossword" />
              <Stack.Screen name="games/hearts" />
            </Stack>
          </AdProvider>
        </PlayerProvider>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}
