// Reads, locks and watches the screen orientation in NitroUI apps. Modelled on
// expo-screen-orientation, with a plain Promise and callback API.
//
// iOS: the lock is the mask the app's delegates hand UIKit (see the README's
// "Native setup"), applied with `setNeedsUpdateOfSupportedInterfaceOrientations`
// and `UIWindowScene.requestGeometryUpdate`. Android: `Activity.requestedOrientation`.
//
// The lock is per process, shared by every caller.
import { useEffect, useState } from 'react'
import { ScreenOrientation as NativeScreenOrientation } from './ScreenOrientation.nitro'
import type { Orientation } from './types/Orientation'
import type { OrientationLock } from './types/OrientationLock'
import type { OrientationState as NativeOrientationState } from './types/OrientationState'

// Types

export type { Orientation } from './types/Orientation'
export type { OrientationLock } from './types/OrientationLock'

/** The interface's orientation and the lock in force, as Expo's `OrientationChangeEvent`. */
export interface OrientationState {
  /** Which way the interface is turned now. */
  orientation: Orientation
  /** The lock in force, `default` when unlocked. */
  lock: OrientationLock
}

/** Removes a listener. Calling it again does nothing. */
export type Unsubscribe = () => void

/** The locks that can be applied: every `OrientationLock` but `other` and `unknown`. */
export const ORIENTATION_LOCKS = [
  'default',
  'all',
  'portrait',
  'portraitUp',
  'portraitDown',
  'landscape',
  'landscapeLeft',
  'landscapeRight',
] as const satisfies readonly OrientationLock[]

// Errors

/**
 * - `INVALID_LOCK`: `other` or `unknown`, which read back but aren't locks
 *   (Expo's `InvalidOrientationLockException`).
 * - `UNSUPPORTED_LOCK`: the lock can't take effect on this device
 *   (Expo's `UnsupportedOrientationLockException`). iOS: the Info.plist allows
 *   none of its orientations here, or the iPad app can multitask. Android: a
 *   large screen under Android 16.
 * - `NOT_CONFIGURED`: iOS only; the app's delegates don't return
 *   `ScreenOrientationDelegate.supportedInterfaceOrientations`, so a lock can't hold.
 * - `NO_ACTIVITY`: Android only; there's no Activity to lock yet.
 * - `UNKNOWN`: any other native failure.
 */
export type ScreenOrientationErrorCode = 'INVALID_LOCK' | 'UNSUPPORTED_LOCK' | 'NOT_CONFIGURED' | 'NO_ACTIVITY' | 'UNKNOWN'

/** Every failure from this package. `message` is the native reason. */
export class ScreenOrientationError extends Error {
  readonly code: ScreenOrientationErrorCode
  /** The lock the call was given, if any. */
  readonly lock: OrientationLock | undefined

  constructor(code: ScreenOrientationErrorCode, message: string, lock?: OrientationLock) {
    super(message)
    this.name = 'ScreenOrientationError'
    this.code = code
    this.lock = lock
  }
}

// Native

let native: NativeScreenOrientation | undefined
const getNative = (): NativeScreenOrientation => (native ??= new NativeScreenOrientation())

/**
 * The native error's own message. Nitro prefixes it with the method
 * (`ScreenOrientation.lock(...): `) on iOS, and on Android it's the exception's
 * whole description, its class name and stack trace included.
 */
const nativeReason = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error)
  const firstLine = message.split('\n')[0] ?? message
  return firstLine.replace(/^ScreenOrientation\.\w+\(\.\.\.\):\s*/, '').replace(/^[\w.$]+(Exception|Error):\s*/, '')
}

const codeFor = (reason: string): ScreenOrientationErrorCode => {
  if (reason.includes("isn't a lock to apply")) return 'INVALID_LOCK'
  if (reason.includes("don't ask ScreenOrientationDelegate")) return 'NOT_CONFIGURED'
  if (reason.includes('no screen to lock')) return 'NO_ACTIVITY'
  if (reason.includes('ignores orientation locks') || reason.includes("doesn't allow")) return 'UNSUPPORTED_LOCK'
  return 'UNKNOWN'
}

const call = async <A>(run: (native: NativeScreenOrientation) => Promise<A>, lock?: OrientationLock): Promise<A> => {
  try {
    return await run(getNative())
  } catch (error) {
    const reason = nativeReason(error)
    throw new ScreenOrientationError(codeFor(reason), reason, lock)
  }
}

// Nitro structs carry no prototype; hand out plain copies.
const fromNative = ({ orientation, lock }: NativeOrientationState): OrientationState => ({ orientation, lock })

// API

/** The current orientation and lock. */
export async function getStateAsync(): Promise<OrientationState> {
  return fromNative(await call((n) => n.getState()))
}

/** Which way the interface is turned now. `unknown` before the window is on screen. */
export async function getOrientationAsync(): Promise<Orientation> {
  return (await getStateAsync()).orientation
}

/** The lock in force: `default` when unlocked, `other` when something outside this package set one (Android). */
export async function getOrientationLockAsync(): Promise<OrientationLock> {
  return (await getStateAsync()).lock
}

/**
 * Allows only the orientations of `lock`, and turns the screen to one of them
 * when the current one isn't. Resolves once the lock is set; the rotation
 * follows, and change listeners report it. `default` unlocks.
 *
 * Rejects with `INVALID_LOCK` for `other` and `unknown`, `UNSUPPORTED_LOCK` when
 * {@link supportsOrientationLockAsync} says no, `NOT_CONFIGURED` on iOS when the
 * app's delegates aren't wired, and `NO_ACTIVITY` on Android before there's an Activity.
 */
export async function lockAsync(lock: OrientationLock): Promise<void> {
  if (lock === 'other' || lock === 'unknown') {
    throw new ScreenOrientationError('INVALID_LOCK', `"${lock}" can be read back but isn't a lock to apply.`, lock)
  }
  await call((n) => n.lock(lock), lock)
}

/** Lifts the lock, so the interface follows the device within the app's own orientations: `lockAsync('default')`. */
export async function unlockAsync(): Promise<void> {
  await lockAsync('default')
}

/**
 * Whether `lock` can take effect on this device. `other` and `unknown` never can.
 * iOS: the lock shares an orientation with the Info.plist and, on an iPad that
 * can multitask, allows every orientation there. Android: not on a large screen
 * under Android 16, which ignores orientation requests there (except `default` and `all`).
 */
export async function supportsOrientationLockAsync(lock: OrientationLock): Promise<boolean> {
  return call((n) => n.supportsLock(lock), lock)
}

const listeners = new Set<Unsubscribe>()

/**
 * Calls `listener` with the new state whenever the orientation or the lock
 * changes. It isn't called with the current state; read that with
 * {@link getStateAsync} after adding the listener.
 */
export function addOrientationChangeListener(listener: (state: OrientationState) => void): Unsubscribe {
  const subscription = getNative().addChangeListener((state) => listener(fromNative(state)))
  let removed = false
  const unsubscribe: Unsubscribe = () => {
    if (removed) return
    removed = true
    listeners.delete(unsubscribe)
    subscription.remove()
  }
  listeners.add(unsubscribe)
  return unsubscribe
}

/** Removes every listener added with {@link addOrientationChangeListener}. */
export function removeOrientationChangeListeners(): void {
  for (const unsubscribe of [...listeners]) unsubscribe()
}

/**
 * The current orientation and lock, kept up to date while the calling
 * component is mounted. `null` until the first read resolves.
 */
export function useScreenOrientation(): OrientationState | null {
  const [state, setState] = useState<OrientationState | null>(null)
  useEffect(() => {
    let mounted = true
    let changed = false
    const unsubscribe = addOrientationChangeListener((next) => {
      changed = true
      if (mounted) setState(next)
    })
    // Read after the listener is in place, so no change is missed; a change that arrived first wins.
    getStateAsync().then(
      (current) => {
        if (mounted && !changed) setState(current)
      },
      () => {}
    )
    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])
  return state
}
