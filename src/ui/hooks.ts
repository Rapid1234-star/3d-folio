import { useEffect, useState } from 'react'

/** Poll mutable game data at a low rate without re-rendering every frame. */
export function useLive<T>(read: () => T, ms = 100): T {
  const [v, setV] = useState<T>(read)
  useEffect(() => {
    const id = setInterval(() => setV(read()), ms)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms])
  return v
}

export const isTouchDevice = () =>
  typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window)
