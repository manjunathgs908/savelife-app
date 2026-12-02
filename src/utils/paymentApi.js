import storage from './storage';
const API = 'https://api.savelife.health/api/trips';

async function request(path, method = 'GET') {
  const token = await storage.getItem('userToken');
  if (!token) throw new Error('Please sign in again to view your bookings.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(`${API}${path}`, {
      method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      signal: controller.signal,
    });
    let data;
    try { data = await response.json(); } catch { throw new Error('Could not load bookings. Please try again.'); }
    if (!response.ok || !data.success) throw new Error(data.message || 'Please try again shortly.');
    return data;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('That took too long. Refresh your bookings before trying again.');
    throw error;
  } finally { clearTimeout(timer); }
}

export const loadTrips = (page = 1) => request(`/customer-history?page=${page}`);
export async function createPaymentLink(tripId) {
  const data = await request(`/${encodeURIComponent(tripId)}/payment/link`, 'POST');
  if (typeof data.url !== 'string' || !/^https:\/\/rzp\.io\/[A-Za-z0-9/_-]+$/.test(data.url)) {
    throw new Error('Could not open a secure payment link. Please contact SaveLife.');
  }
  return data.url;
}
