import React, { useCallback, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, ActivityIndicator, RefreshControl, Linking, AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../theme';
import { loadTrips, createPaymentLink } from '../utils/paymentApi';

// Formatting only: every amount and timestamp comes from the server.
const money = (paise) => Number.isSafeInteger(paise) ? `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—';
export default function TripsScreen() {
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(null);
  const [notice, setNotice] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const seq = useRef(0);
  const busy = useRef(false);
  const active = useRef(false);

  const refresh = useCallback(async (nextPage = 1) => {
    const request = ++seq.current;
    setLoading(true);
    setError('');
    try {
      const data = await loadTrips(nextPage);
      if (!active.current || request !== seq.current) return;
      setTrips(previous => nextPage === 1 ? data.trips : [...previous, ...data.trips.filter(t => !previous.some(p => p.id === t.id))]);
      setPage(nextPage);
      setHasMore(data.hasMore);
    } catch (e) {
      if (active.current && request === seq.current) setError(e.message || 'Could not load bookings. Please try again.');
    } finally {
      if (active.current && request === seq.current) setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    active.current = true;
    if (!busy.current) setPaying(null);
    refresh();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { active.current = false; seq.current += 1; listener.remove(); };
  }, [refresh]));

  const pay = async (trip) => {
    if (busy.current) return;
    busy.current = true;
    setPaying(trip.id);
    setError('');
    try {
      const url = await createPaymentLink(trip.id);
      if (!active.current) return;
      await Linking.openURL(url);
      if (active.current) setNotice('After paying, return here and refresh. Payment status updates after confirmation.');
    } catch (e) {
      if (active.current) setError(e.message || 'Could not open payment. Please try again.');
    } finally {
      busy.current = false;
      if (active.current) setPaying(null);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Booking History</Text>
      <ScrollView contentContainerStyle={{ padding: 18 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => refresh()} />}>
        {!!error && <View accessibilityRole="alert"><Text style={styles.error}>{error}</Text><TouchableOpacity accessibilityRole="button" onPress={() => refresh()}><Text style={styles.link}>Retry</Text></TouchableOpacity></View>}
        {!!notice && <Text style={styles.date}>{notice}</Text>}
        {loading && trips.length === 0 && <ActivityIndicator color={COLORS.red} />}
        {!loading && !error && trips.length === 0 && <Text style={styles.date}>No bookings found for your registered phone number.</Text>}
        {trips.map(trip => (
          <View key={trip.id} style={styles.card}>
            <View style={styles.top}><Text style={styles.type}>{trip.service || 'Ambulance'}</Text><Text style={styles.status}>{trip.status}</Text></View>
            <Text style={styles.date}>{trip.tripNumber}</Text>
            <Text style={styles.date}>{trip.createdAt ? new Date(trip.createdAt).toLocaleString('en-IN') : ''}</Text>
            <Text style={styles.route}>{trip.pickup || 'Pickup'} → {trip.destination || 'Destination'}</Text>
            {trip.bill ? <>
              <Text style={styles.date}>Bill {trip.bill.number} · {trip.bill.state.replace(/_/g, ' ')}</Text>
              <Text style={styles.fare}>Total {money(trip.bill.totalPaise)}</Text>
              {trip.bill.outstandingPaise > 0 && <Text style={styles.date}>Outstanding {money(trip.bill.outstandingPaise)}</Text>}
              {trip.bill.canPayOnline && <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Pay online for ${trip.tripNumber}`} disabled={!!paying || loading || !!error} style={[styles.pay, (!!paying || loading || !!error) && { opacity: 0.5 }]} onPress={() => pay(trip)}>
                <Text style={styles.payText}>{paying === trip.id ? 'Opening payment…' : 'Pay Online'}</Text>
              </TouchableOpacity>}
            </> : <Text style={styles.date}>Bill will appear after completion.</Text>}
          </View>
        ))}
        {hasMore && <TouchableOpacity accessibilityRole="button" disabled={loading} onPress={() => refresh(page + 1)}><Text style={styles.link}>Load more bookings</Text></TouchableOpacity>}
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg, paddingTop: 50 },
  header: { color: COLORS.text, fontSize: 22, fontWeight: '800', paddingHorizontal: 22, paddingBottom: 18 },
  card: { backgroundColor: COLORS.bg3, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, padding: 16, marginTop: 12 },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  type: { color: COLORS.text, fontWeight: '700', fontSize: 14, flex: 1 },
  status: { color: COLORS.green, fontSize: 12 },
  date: { color: COLORS.grayDim, fontSize: 13, marginTop: 6 },
  route: { color: COLORS.gray, fontSize: 14, marginVertical: 10, lineHeight: 22 },
  fare: { color: COLORS.red, fontWeight: '800', fontSize: 16, marginTop: 10 },
  pay: { backgroundColor: COLORS.red, padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 14 },
  payText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  error: { color: COLORS.red, marginBottom: 8 },
  link: { color: COLORS.red, paddingVertical: 14, fontWeight: '700' },
});
