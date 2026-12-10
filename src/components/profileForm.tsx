import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  ageOn,
  cmToFeetInches,
  emptyProfile,
  formatNumber,
  heightCmFromCm,
  heightCmFromFeetInches,
  parseBirthday,
  restingCaloriesPerDay,
  weightInUnit,
  weightKgFromInput,
  type BodyProfile,
  type HeightUnit,
  type Sex,
  type WeightUnit,
} from '../profile';
import { Button, colors } from './ui';

type Fields = {
  birthday: string;
  sex: Sex | null;
  weight: string;
  weightUnit: WeightUnit;
  heightCm: string;
  heightFeet: string;
  heightInches: string;
  heightUnit: HeightUnit;
};

function fieldsFrom(profile: BodyProfile): Fields {
  const feetInches = profile.heightCm === null ? null : cmToFeetInches(profile.heightCm);
  return {
    birthday: profile.birthday ?? '',
    sex: profile.sex,
    weight: profile.weightKg === null ? '' : formatNumber(weightInUnit(profile.weightKg, profile.weightUnit)),
    weightUnit: profile.weightUnit,
    heightCm: profile.heightCm === null ? '' : formatNumber(profile.heightCm),
    heightFeet: feetInches ? String(feetInches.feet) : '',
    heightInches: feetInches ? formatNumber(feetInches.inches) : '',
    heightUnit: profile.heightUnit,
  };
}

export function BodyProfileForm({
  profile,
  disabled = false,
  onSave,
}: {
  profile: BodyProfile;
  disabled?: boolean;
  onSave: (profile: BodyProfile) => void;
}) {
  const [fields, setFields] = useState<Fields>(() => fieldsFrom(profile));
  const [notice, setNotice] = useState<string | null>(null);
  const saved = JSON.stringify(profile);

  useEffect(() => {
    setFields(fieldsFrom(JSON.parse(saved) as BodyProfile));
  }, [saved]);

  const change = (patch: Partial<Fields>) => {
    setNotice(null);
    setFields((current) => ({ ...current, ...patch }));
  };

  const switchWeight = (unit: WeightUnit) => {
    if (unit === fields.weightUnit) return;
    const kg = weightKgFromInput(fields.weight, fields.weightUnit);
    change({ weightUnit: unit, weight: kg === null ? fields.weight : formatNumber(weightInUnit(kg, unit)) });
  };

  const switchHeight = (unit: HeightUnit) => {
    if (unit === fields.heightUnit) return;
    if (unit === 'ftin') {
      const cm = heightCmFromCm(fields.heightCm);
      const feetInches = cm === null ? null : cmToFeetInches(cm);
      change({
        heightUnit: unit,
        heightFeet: feetInches ? String(feetInches.feet) : fields.heightFeet,
        heightInches: feetInches ? formatNumber(feetInches.inches) : fields.heightInches,
      });
      return;
    }
    const cm = heightCmFromFeetInches(fields.heightFeet, fields.heightInches);
    change({ heightUnit: unit, heightCm: cm === null ? fields.heightCm : formatNumber(cm) });
  };

  const save = () => {
    const now = new Date();
    const birthdayText = fields.birthday.trim();
    const birthday = birthdayText === '' ? null : parseBirthday(birthdayText, now);
    if (birthdayText !== '' && birthday === null) {
      setNotice('Enter the birthday as YYYY-MM-DD. It has to be a real date, 13 to 120 years ago.');
      return;
    }

    const weightText = fields.weight.trim();
    const weightKg = weightText === '' ? null : weightKgFromInput(weightText, fields.weightUnit);
    if (weightText !== '' && weightKg === null) {
      setNotice(
        fields.weightUnit === 'kg' ? 'Weight has to be 20 to 350 kg.' : 'Weight has to be 44 to 772 lb.',
      );
      return;
    }

    let heightCm: number | null = null;
    if (fields.heightUnit === 'cm') {
      if (fields.heightCm.trim() !== '') {
        heightCm = heightCmFromCm(fields.heightCm);
        if (heightCm === null) {
          setNotice('Height has to be 90 to 250 cm.');
          return;
        }
      }
    } else if (fields.heightFeet.trim() !== '' || fields.heightInches.trim() !== '') {
      heightCm = heightCmFromFeetInches(fields.heightFeet, fields.heightInches);
      if (heightCm === null) {
        setNotice('Height has to be 3 ft to 8 ft 2 in, with inches under 12.');
        return;
      }
    }

    setNotice('Saved on this phone.');
    onSave({
      birthday,
      sex: fields.sex,
      weightKg,
      heightCm,
      weightUnit: fields.weightUnit,
      heightUnit: fields.heightUnit,
    });
  };

  const clear = () => {
    setNotice(null);
    onSave({ ...emptyProfile, weightUnit: fields.weightUnit, heightUnit: fields.heightUnit });
  };

  const previewBirthday = parseBirthday(fields.birthday);
  const age = previewBirthday ? ageOn(previewBirthday) : null;
  const resting = restingCaloriesPerDay(profile);

  return (
    <View style={styles.form}>
      <Text style={styles.label}>Birthday</Text>
      <View style={styles.row}>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          onChangeText={(birthday) => change({ birthday })}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={colors.muted}
          style={[styles.input, styles.grow]}
          value={fields.birthday}
        />
        <Text style={styles.age}>{age === null ? 'Age —' : `Age ${age}`}</Text>
      </View>

      <Text style={styles.label}>Sex</Text>
      <Segments
        onChange={(sex) => change({ sex })}
        options={[
          { value: 'female', label: 'Female' },
          { value: 'male', label: 'Male' },
          { value: null, label: 'Skip' },
        ]}
        value={fields.sex}
      />

      <Text style={styles.label}>Weight</Text>
      <View style={styles.row}>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="decimal-pad"
          onChangeText={(weight) => change({ weight })}
          placeholder={fields.weightUnit === 'kg' ? '70' : '155'}
          placeholderTextColor={colors.muted}
          style={[styles.input, styles.grow]}
          value={fields.weight}
        />
        <View style={styles.unit}>
          <Segments
            onChange={switchWeight}
            options={[
              { value: 'kg', label: 'kg' },
              { value: 'lb', label: 'lb' },
            ]}
            value={fields.weightUnit}
          />
        </View>
      </View>

      <Text style={styles.label}>Height</Text>
      <View style={styles.row}>
        {fields.heightUnit === 'cm' ? (
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="decimal-pad"
            onChangeText={(heightCm) => change({ heightCm })}
            placeholder="175"
            placeholderTextColor={colors.muted}
            style={[styles.input, styles.grow]}
            value={fields.heightCm}
          />
        ) : (
          <View style={[styles.row, styles.grow]}>
            <View style={[styles.suffixed, styles.grow]}>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="number-pad"
                onChangeText={(heightFeet) => change({ heightFeet })}
                placeholder="5"
                placeholderTextColor={colors.muted}
                style={[styles.input, styles.grow]}
                value={fields.heightFeet}
              />
              <Text style={styles.suffix}>ft</Text>
            </View>
            <View style={[styles.suffixed, styles.grow]}>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="decimal-pad"
                onChangeText={(heightInches) => change({ heightInches })}
                placeholder="9"
                placeholderTextColor={colors.muted}
                style={[styles.input, styles.grow]}
                value={fields.heightInches}
              />
              <Text style={styles.suffix}>in</Text>
            </View>
          </View>
        )}
        <View style={styles.unit}>
          <Segments
            onChange={switchHeight}
            options={[
              { value: 'cm', label: 'cm' },
              { value: 'ftin', label: 'ft + in' },
            ]}
            value={fields.heightUnit}
          />
        </View>
      </View>

      {notice ? <Text style={styles.meta}>{notice}</Text> : null}
      {resting === null ? null : (
        <Text style={styles.meta}>{`Resting burn about ${Math.round(resting).toLocaleString()} kcal/day.`}</Text>
      )}
      <Button disabled={disabled} label="Save profile" onPress={save} />
      <Button disabled={disabled} label="Clear profile" onPress={clear} tone="secondary" />
    </View>
  );
}

function Segments<T extends string | null>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segments}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected }}
            key={option.label}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && styles.segmentSelected]}
          >
            <Text style={[styles.segmentLabel, selected && styles.segmentLabelSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: 10,
  },
  label: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  meta: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  grow: {
    flex: 1,
  },
  unit: {
    width: 128,
  },
  age: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    minWidth: 64,
    textAlign: 'right',
  },
  input: {
    backgroundColor: colors.bg,
    borderColor: colors.line,
    borderRadius: 14,
    borderWidth: 1,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  suffixed: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  suffix: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '700',
  },
  segments: {
    flexDirection: 'row',
    gap: 8,
  },
  segment: {
    alignItems: 'center',
    borderColor: colors.line,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  segmentSelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  segmentLabel: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  segmentLabelSelected: {
    color: colors.accentText,
  },
});
