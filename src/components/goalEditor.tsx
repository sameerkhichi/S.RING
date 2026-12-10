import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { success, tap } from '../haptics';
import { profileComplete, type BodyProfile } from '../profile';
import { goalFrom, goalValues, type GoalKind } from '../sync/goalAlert';
import { WheelPicker } from './wheelPicker';
import { Button, colors } from './ui';

const TITLE: Record<GoalKind, string> = {
  steps: 'Daily step goal',
  calories: 'Daily calorie goal',
};

const UNIT: Record<GoalKind, string> = {
  steps: 'steps',
  calories: 'kcal',
};

export function GoalEditor({
  kind,
  current,
  profile,
  onSave,
  onClose,
  onAddDetails,
}: {
  kind: GoalKind | null;
  current: number;
  profile: BodyProfile;
  onSave: (kind: GoalKind, value: number) => void;
  onClose: () => void;
  onAddDetails: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(current);
  const values = useMemo(() => (kind ? goalValues(kind) : []), [kind]);

  useEffect(() => {
    if (kind) setDraft(goalFrom(kind, current));
  }, [kind, current]);

  const close = () => {
    tap();
    onClose();
  };

  return (
    <Modal animationType="slide" onRequestClose={onClose} statusBarTranslucent transparent visible={kind !== null}>
      <View style={styles.root}>
        <Pressable accessibilityLabel="Close goal editor" onPress={close} style={styles.backdrop} />
        {kind ? (
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={styles.grabber} />
            <Text style={styles.title}>{TITLE[kind]}</Text>
            <Text style={styles.unit}>{UNIT[kind]}</Text>
            {kind === 'calories' && !profileComplete(profile) ? (
              <View style={styles.prompt}>
                <Text style={styles.promptText}>
                  Add your birthday, weight and height for a more accurate calorie reading. They stay on this phone.
                </Text>
                <Button label="Add details" onPress={onAddDetails} tone="secondary" />
              </View>
            ) : null}
            <WheelPicker label={TITLE[kind]} onChange={setDraft} value={draft} values={values} />
            <View style={styles.buttons}>
              <View style={styles.button}>
                <Button label="Cancel" onPress={onClose} tone="secondary" />
              </View>
              <View style={styles.button}>
                <Button
                  haptic={false}
                  label="Save"
                  onPress={() => {
                    success();
                    onSave(kind, draft);
                  }}
                />
              </View>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  sheet: {
    backgroundColor: colors.card,
    borderColor: colors.line,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  grabber: {
    alignSelf: 'center',
    backgroundColor: colors.line,
    borderRadius: 999,
    height: 5,
    width: 40,
  },
  title: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
    marginTop: 8,
    textAlign: 'center',
  },
  unit: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 4,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  prompt: {
    backgroundColor: colors.raised,
    borderColor: colors.line,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    marginBottom: 4,
    padding: 14,
  },
  promptText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  buttons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  button: {
    flex: 1,
  },
});
