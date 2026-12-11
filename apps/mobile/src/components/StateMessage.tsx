import { Pressable, StyleSheet, Text, View } from 'react-native';
export function StateMessage({ title, message, action }: { title: string; message: string; action?: () => void }) {
  return <View style={styles.wrap}><Text style={styles.title}>{title}</Text><Text style={styles.message}>{message}</Text>{action ? <Pressable onPress={action} style={styles.button}><Text style={styles.buttonText}>Try again</Text></Pressable> : null}</View>;
}
const styles = StyleSheet.create({ wrap: { alignItems: 'center', padding: 32 }, title: { color: '#252A27', fontSize: 18, fontWeight: '700' }, message: { color: '#68736B', marginTop: 8, textAlign: 'center' }, button: { backgroundColor: '#234B40', borderRadius: 12, marginTop: 18, paddingHorizontal: 20, paddingVertical: 12 }, buttonText: { color: '#fff', fontWeight: '700' } });
