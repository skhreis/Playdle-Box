import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LanguageProvider } from '../context/LanguageContext';
import { PlayerProvider, usePlayer } from '../context/PlayerContext';
import { AdProvider } from '../context/AdContext';

/** The navigator, coloured by the active theme (light or dark). */
function ThemedStack() {
  const { activeTheme } = usePlayer();
  return (
    <>
      <StatusBar style={activeTheme.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: activeTheme.bg },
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
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <PlayerProvider>
          <AdProvider>
            <ThemedStack />
          </AdProvider>
        </PlayerProvider>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}
