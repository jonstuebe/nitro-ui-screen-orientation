// One screen that calls every function in nitro-ui-screen-orientation and
// shows the results: the live orientation and lock from the hook, a listener
// you can remove, every lock, read-back, which locks this device supports, and
// the typed failures.
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  addOrientationChangeListener,
  getOrientationAsync,
  getOrientationLockAsync,
  getStateAsync,
  lockAsync,
  ORIENTATION_LOCKS,
  type OrientationLock,
  type OrientationState,
  removeOrientationChangeListeners,
  ScreenOrientationError,
  supportsOrientationLockAsync,
  unlockAsync,
  useScreenOrientation,
} from 'nitro-ui-screen-orientation'
import { ScrollView, ScrollViewContent, TapGestureRecognizer, Text, useColorScheme, useSafeAreaInsets, View } from 'nitro-ui-renderer'

const describeError = (error: unknown): string =>
  error instanceof ScreenOrientationError
    ? `${error.code}${error.lock === undefined ? '' : ` [${error.lock}]`}: ${error.message}`
    : `Unexpected: ${String(error)}`

const describeState = (state: OrientationState) => `${state.orientation}, lock ${state.lock}`

// UI pieces

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  const onPressRef = useRef(onPress)
  onPressRef.current = onPress
  const gestures = useMemo(() => {
    const gesture = new TapGestureRecognizer()
    gesture.onTap = () => onPressRef.current()
    return [gesture]
  }, [])
  return (
    <View
      layout={{ paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center' }}
      style={{ cornerRadius: 12, background: 'rgba(120, 120, 128, 0.16)' }}
      gestureRecognizers={gestures}
    >
      <Text fontSize={16} color="#0a84ff">
        {label}
      </Text>
    </View>
  )
}

function Section({ title }: { title: string }) {
  return (
    <Text fontSize={13} color={0x8e8e93ff} layout={{ marginTop: 12 }}>
      {title}
    </Text>
  )
}

function Line({ text }: { text: string }) {
  const colorScheme = useColorScheme()
  return (
    <Text fontSize={15} color={colorScheme === 'dark' ? 'white' : 'black'}>
      {text}
    </Text>
  )
}

const lockButtons: ReadonlyArray<readonly [OrientationLock, string]> = [
  ['portraitUp', 'Lock portrait up'],
  ['portrait', 'Lock portrait (either way up)'],
  ['landscape', 'Lock landscape (either side)'],
  ['landscapeLeft', 'Lock landscape left'],
  ['landscapeRight', 'Lock landscape right'],
  ['all', 'Lock all'],
]

function ScreenOrientationDemo({ onRemount }: { onRemount: () => void }) {
  const insets = useSafeAreaInsets()
  const colorScheme = useColorScheme()
  const live = useScreenOrientation()
  const [heard, setHeard] = useState<OrientationState | null>(null)
  const [changes, setChanges] = useState(0)
  const [listening, setListening] = useState(true)
  const [result, setResult] = useState('Nothing done yet.')

  useEffect(() => {
    if (!listening) return
    return addOrientationChangeListener((next) => {
      setHeard(next)
      setChanges((count) => count + 1)
    })
  }, [listening])

  const run = <A,>(action: () => Promise<A>, done: (value: A) => string) => {
    action().then(
      (value) => setResult(done(value)),
      (error) => setResult(describeError(error))
    )
  }

  const checkSupport = () =>
    run(
      () => Promise.all(ORIENTATION_LOCKS.map(async (lock) => [lock, await supportsOrientationLockAsync(lock)] as const)),
      (results) => {
        const yes = results.filter(([, supported]) => supported).map(([lock]) => lock)
        const no = results.filter(([, supported]) => !supported).map(([lock]) => lock)
        return `Supported: ${yes.join(', ') || '(none)'}. Not supported: ${no.join(', ') || '(none)'}.`
      }
    )

  return (
    <ScrollView layout={{ flex: 1 }} style={{ background: colorScheme === 'dark' ? 'black' : 'white' }}>
      <ScrollViewContent layout={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20, paddingHorizontal: 20, gap: 10 }}>
        <Text fontSize={28} color={0x0a84ffff}>
          nitro-ui-screen-orientation
        </Text>
        <Line text="UIWindowScene geometry and the app's delegates on iOS, Activity.requestedOrientation on Android." />
        <Line text={`useScreenOrientation: ${live === null ? '…' : describeState(live)}`} />
        <Line
          text={`Listener: ${listening ? 'on' : 'off'}, ${changes} change(s) heard${heard === null ? '' : `, last ${describeState(heard)}`}.`}
        />
        <Line text={result} />

        <Section title="LOCK" />
        {lockButtons.map(([lock, label]) => (
          <Button key={lock} label={label} onPress={() => run(() => lockAsync(lock), () => `Locked to ${lock}.`)} />
        ))}
        <Button label="Lock default" onPress={() => run(() => lockAsync('default'), () => 'Locked to default.')} />
        <Button label="Unlock" onPress={() => run(unlockAsync, () => 'Unlocked (default).')} />

        <Section title="READ BACK AND LISTENER" />
        <Button label="Read state" onPress={() => run(getStateAsync, (state) => `Read back: ${describeState(state)}`)} />
        <Button label="Read orientation" onPress={() => run(getOrientationAsync, (orientation) => `Orientation: ${orientation}`)} />
        <Button label="Read lock" onPress={() => run(getOrientationLockAsync, (lock) => `Lock: ${lock}`)} />
        <Button label="Which locks are supported?" onPress={checkSupport} />
        <Button label={listening ? 'Remove the listener' : 'Add the listener'} onPress={() => setListening((on) => !on)} />
        <Button
          label="Remove every listener (the hook's too)"
          onPress={() => {
            removeOrientationChangeListeners()
            setListening(false)
            setResult('Removed every listener; the hook stops updating until this screen remounts.')
          }}
        />

        <Button label="Remount this screen" onPress={onRemount} />

        <Section title="FAILURES" />
        <Button
          label="Lock portrait down (fails on iPhone)"
          onPress={() => run(() => lockAsync('portraitDown'), () => 'Locked to portraitDown.')}
        />
        <Button label={'Lock "other" (fails)'} onPress={() => run(() => lockAsync('other'), () => 'Locked to other?')} />
        <Button label={'Lock "unknown" (fails)'} onPress={() => run(() => lockAsync('unknown'), () => 'Locked to unknown?')} />
        <Button
          label={'Supports "other"?'}
          onPress={() => run(() => supportsOrientationLockAsync('other'), (supported) => `Supports other: ${supported}`)}
        />
        <Line text="The lock outlives this screen: unlock before leaving." />
      </ScrollViewContent>
    </ScrollView>
  )
}

export function App() {
  const [mount, setMount] = useState(0)
  return (
    <View layout={{ flex: 1 }}>
      <ScreenOrientationDemo key={mount} onRemount={() => setMount((n) => n + 1)} />
    </View>
  )
}
