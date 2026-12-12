import { useAuth } from '@clerk/expo';
import { Redirect, Stack } from 'expo-router';
export default function AuthLayout() { const { isLoaded, isSignedIn } = useAuth(); if (!isLoaded) return null; if (isSignedIn) return <Redirect href="/(app)/(tabs)/explore" />; return <Stack screenOptions={{ headerShown: false }} />; }
