export interface StoreStatusProfile {
  store_is_open: boolean
  store_auto_open_close: boolean
  store_open_time: string
  store_close_time: string
}

export const getEffectiveStoreStatus = (
  profile: Partial<StoreStatusProfile>,
  now = new Date()
) => {
  if (profile.store_auto_open_close !== true) {
    return profile.store_is_open !== false
  }

  const openTime = typeof profile.store_open_time === 'string'
    ? profile.store_open_time.slice(0, 5)
    : '08:00'
  const closeTime = typeof profile.store_close_time === 'string'
    ? profile.store_close_time.slice(0, 5)
    : '22:00'
  const [openHour, openMinute] = openTime.split(':').map(Number)
  const [closeHour, closeMinute] = closeTime.split(':').map(Number)
  const currentMinutes = now.getHours() * 60 + now.getMinutes()
  const openMinutes = openHour * 60 + openMinute
  const closeMinutes = closeHour * 60 + closeMinute

  if (openMinutes === closeMinutes) return true
  if (openMinutes < closeMinutes) {
    return currentMinutes >= openMinutes && currentMinutes < closeMinutes
  }
  return currentMinutes >= openMinutes || currentMinutes < closeMinutes
}
