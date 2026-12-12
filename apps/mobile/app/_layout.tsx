import { ClerkProvider } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { Stack } from 'expo-router';
import { Text, View } from 'react-native';
import 'react-native-reanimated';
const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
export default function RootLayout() {
  if (!publishableKey) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}><Text>Set EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY to run the mobile app.</Text></View>;
  return <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}><Stack screenOptions={{ headerShown: false }} /></ClerkProvider>;
}
