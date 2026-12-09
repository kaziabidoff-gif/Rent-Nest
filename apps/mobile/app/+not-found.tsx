import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Not found' }} />
      <View style={styles.container}>
        <Text style={styles.title}>This screen doesn&apos;t exist.</Text>
        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>Go to home screen</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', backgroundColor: '#F6F4ED', flex: 1, justifyContent: 'center', padding: 20 },
  title: { color: '#252A27', fontSize: 20, fontWeight: '700' },
  link: { marginTop: 15, paddingVertical: 15 },
  linkText: { color: '#234B40', fontSize: 14, fontWeight: '700' },
});
