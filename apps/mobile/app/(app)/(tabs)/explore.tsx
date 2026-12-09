import { useAuth, useUser } from '@clerk/expo';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { CATEGORIES, type CategoryFilter } from '@/src/constants/discovery';
import { ListingCard } from '@/src/components/ListingCard';
import { StateMessage } from '@/src/components/StateMessage';
import { apiRequest } from '@/src/services/api/client';
import type { ApplicationUser, Listing } from '@/src/types/api';

type ActiveCategory = { label: string; filter: CategoryFilter };

function listingsPath(text: string, category: ActiveCategory | null) {
  const params = new URLSearchParams();
  if (text) params.set('q', text);
  if (category?.filter.type) params.set('type', category.filter.type);
  if (category?.filter.propertyType) params.set('propertyType', category.filter.propertyType);
  const query = params.toString();
  return `/api/v1/listings${query ? `?${query}` : ''}`;
}

export default function Explore() {
  const { getToken } = useAuth();
  const { user } = useUser();
  const [listings, setListings] = useState<Listing[]>([]);
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [category, setCategory] = useState<ActiveCategory | null>(null);
  const [appUser, setAppUser] = useState<ApplicationUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [me, data] = await Promise.all([
        apiRequest<ApplicationUser>('/api/v1/auth/bootstrap', getToken, { method: 'POST' }),
        apiRequest<Listing[]>(listingsPath(submitted, category), getToken),
      ]);
      setAppUser(me);
      setListings(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Listings are unavailable.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [getToken, submitted, category]);

  // Reload whenever the submitted text or the selected category changes (load's identity tracks both).
  useEffect(() => {
    void load();
  }, [load]);

  function search() {
    const next = query.trim();
    // Same text does not change `load`, so the effect would not refire; reload directly.
    if (next === submitted) return void load();
    setLoading(true);
    setSubmitted(next);
  }

  function toggleCategory(label: string, filter: CategoryFilter) {
    setLoading(true);
    setCategory((current) => (current?.label === label ? null : { label, filter }));
  }

  const greeting = appUser?.firstName || user?.firstName || 'there';
  const filtered = Boolean(submitted || category);

  return (
    <FlatList
      data={listings}
      keyExtractor={(item) => item.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor="#234B40" />}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.brand}>rent & nest</Text>
          <Text style={styles.greeting}>Good to see you, {greeting}.</Text>
          <Text style={styles.subtitle}>Find your next place or experience.</Text>
          <View style={styles.search}>
            <TextInput placeholder="Search homes, stays and more" value={query} onChangeText={setQuery} onSubmitEditing={search} style={styles.input} />
            <Pressable onPress={search} style={styles.searchButton}>
              <Text style={styles.searchText}>Go</Text>
            </Pressable>
          </View>
          <Text style={styles.sectionTitle}>Explore categories</Text>
          <View style={styles.categories}>
            {CATEGORIES.map(({ label, icon, filter }) => {
              const active = category?.label === label;
              return (
                <Pressable
                  key={label}
                  disabled={!filter}
                  accessibilityState={{ disabled: !filter, selected: active }}
                  onPress={() => filter && toggleCategory(label, filter)}
                  style={[styles.category, active && styles.categoryActive, !filter && styles.categoryDisabled]}
                >
                  <Text style={styles.icon}>{icon}</Text>
                  <Text style={styles.categoryLabel}>{label}</Text>
                  {!filter ? <Text style={styles.soon}>Coming soon</Text> : null}
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.sectionTitle}>{filtered ? 'Search results' : 'Discover places'}</Text>
          {loading ? <ActivityIndicator color="#234B40" style={styles.loader} /> : error ? <StateMessage title="We could not load listings" message={error} action={() => void load()} /> : null}
          {!loading && !error && listings.length === 0 ? <StateMessage title="Nothing here yet" message="There are no published listings matching your search." /> : null}
        </View>
      }
      renderItem={({ item }) => <ListingCard listing={item} />}
      contentContainerStyle={styles.list}
    />
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: '#F6F4ED', padding: 20 },
  header: { paddingTop: 42 },
  brand: { color: '#234B40', fontSize: 24, fontWeight: '800' },
  greeting: { color: '#252A27', fontSize: 25, fontWeight: '800', marginTop: 28 },
  subtitle: { color: '#68736B', marginTop: 7 },
  search: { alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, flexDirection: 'row', marginTop: 24, padding: 6 },
  input: { color: '#252A27', flex: 1, padding: 11 },
  searchButton: { backgroundColor: '#234B40', borderRadius: 10, paddingHorizontal: 15, paddingVertical: 10 },
  searchText: { color: '#fff', fontWeight: '700' },
  sectionTitle: { color: '#252A27', fontSize: 19, fontWeight: '800', marginBottom: 14, marginTop: 30 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  category: { alignItems: 'center', backgroundColor: '#E5E9E0', borderColor: 'transparent', borderRadius: 13, borderWidth: 1, padding: 12, width: '30%' },
  categoryActive: { backgroundColor: '#fff', borderColor: '#234B40' },
  categoryDisabled: { backgroundColor: 'transparent', borderColor: '#D9E0D7', borderStyle: 'dashed' },
  icon: { color: '#234B40', fontSize: 24 },
  categoryLabel: { color: '#252A27', fontSize: 12, marginTop: 6 },
  soon: { color: '#68736B', fontSize: 9, marginTop: 3, textTransform: 'uppercase' },
  loader: { marginVertical: 25 },
});
