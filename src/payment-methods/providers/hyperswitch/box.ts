import { StyleSheet } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

const SIDES = [
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
] as const;

const CORNERS = [
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomRightRadius',
  'borderBottomLeftRadius',
] as const;

/* React Native's style types are read-only; this is the copy spellOutBox fills in. */
type WritableViewStyle = { -readonly [Key in keyof ViewStyle]: ViewStyle[Key] };

/* The vault draws a field's box with a width per side and a radius per corner
   (CardInput.res), and in React Native a side or a corner beats borderWidth or
   borderRadius whatever their order. So a container's borderWidth and
   borderRadius are written out the same way, or they would never show; a side
   or corner the app set itself still wins, as React Native has it. */
export function spellOutBox(
  container: StyleProp<ViewStyle>
): StyleProp<ViewStyle> {
  const flat = StyleSheet.flatten(container);
  if (!flat) return container;
  const { borderWidth, borderRadius } = flat;
  if (borderWidth === undefined && borderRadius === undefined) return container;
  const out: WritableViewStyle = { ...flat };
  if (borderWidth !== undefined) {
    for (const side of SIDES)
      if (out[side] === undefined) out[side] = borderWidth;
  }
  if (borderRadius !== undefined) {
    for (const corner of CORNERS) {
      if (out[corner] === undefined) out[corner] = borderRadius;
    }
  }
  return out;
}
