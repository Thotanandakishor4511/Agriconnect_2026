# UI & Keyboard Safety Rules

## The bug we already paid 8 hours to fix

On Android 13 / React Native 0.88 (Expo SDK 58), the old shared `TextField` held
React state keyed to focus:

```tsx
const [focused, setFocused] = useState(false);
<TextInput onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
```

Tapping the field called `showSoftInput()`, and the `setFocused(true)` React commit
during focus immediately triggered `GoogleInputMethodService.onFinishInputView()`.
The keyboard opened and closed in the same instant on **every** input screen.

## Rules (non-negotiable)

1. **Never** hold React state driven by `onFocus` / `onBlur` on a `TextInput`, and never change styles of the input or its ancestors synchronously on focus. Pass `onFocus` / `onBlur` straight through.
2. Visual focus feedback must be static or native-only — never a JS re-render on focus.
3. Do not add `KeyboardProvider` / `react-native-keyboard-controller` wrappers as a workaround; the verified working app has none.
4. Use documented Expo APIs only: https://docs.expo.dev and working examples at https://github.com/expo/examples and https://github.com/expo/expo (SDK-matched). Run `npx expo-doctor` and `npx expo install --fix` for version alignment.
5. Reuse shared primitives in `apps/mobile/src/ui/`; do not fork a second input component.

## Mandatory real-device check after any UI change

```powershell
adb shell am force-stop com.agriconnect.mobile
adb shell input keyevent 111
# verify BEFORE tap is false
adb shell dumpsys input_method | Select-String mInputShown
adb shell am start -a android.intent.action.VIEW -d "agriconnect://Login" com.agriconnect.mobile
# tap each EditText, then verify true and stays true while typing
adb shell dumpsys input_method | Select-String mInputShown
```

Check Login (OTP phone, OTP code, password identifier + password), Register, EditProfile and every staff form. Also check logcat has no `onFinishInputView` immediately after `onWindowShown`.

## Other Android rendering gotchas we already fixed
- **No 8-digit hex alpha (`#RRGGBBAA`) in `backgroundColor`**: on Android/RN 0.88 it rendered a white rectangular patch inside a rounded tinted notification row (`colors.primaryLight + '80'`). Use a **solid** token from `packages/shared/src/brand.json` (e.g. `colors.unreadRow`) instead.
- **Nested horizontal `ScrollView` inside `Screen`**: do NOT put `flexGrow: 1` on `Screen`'s `contentContainerStyle` — with a short list (e.g. Seeds category with 2 products), the horizontal chip row stretches to fill the leftover height. Chips also use `alignSelf: 'flex-start'`, and horizontal rows use `alignItems: 'flex-start'`.
