import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, H3, Input, Label, Text, XStack, YStack } from 'tamagui';
import i18n from '../i18n';
import { useStore } from '../store';
import { Chain } from '../types';

export default function ModalScreen() {
  const router = useRouter();
  const { addWallet } = useStore();
  useStore((state) => state.settings.language);

  const [address, setAddress] = useState('');
  const [name, setName] = useState('');
  const [chain, setChain] = useState<Chain>('ETH');

  const handleSave = () => {
    if (!address) return; // Simple validation

    addWallet({
      id: Date.now().toString(),
      address,
      name: name || 'My Wallet',
      chain,
      color: chain === 'BTC'
        ? '#F7931A'
        : chain === 'ETH'
          ? '#627EEA'
          : chain === 'SOL'
            ? '#14F195'
            : chain === 'ADA'
              ? '#3CC8C8'
              : '#8247E5',
    });
    router.back();
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Background is handled by screen container usually, but let's make it dark */}
      <YStack flex={1} backgroundColor="$black" padding="$4" space="$4">
        <H3 color="white" textAlign="center" marginBottom="$4">{i18n.t('add_wallet_title')}</H3>

        <YStack space="$2">
          <Label color="white">{i18n.t('wallet_name_optional')}</Label>
          <Input
            value={name}
            onChangeText={setName}
            placeholder={i18n.t('wallet_name_placeholder')}
            placeholderTextColor="$gray8"
            backgroundColor="$gray3"
            color="white"
            borderColor="$gray5"
          />
        </YStack>

        <YStack space="$2">
          <Label color="white">{i18n.t('address')}</Label>
          <Input
            value={address}
            onChangeText={setAddress}
            placeholder={i18n.t('address_placeholder')}
            placeholderTextColor="$gray8"
            backgroundColor="$gray3"
            color="white"
            borderColor="$gray5"
          />
        </YStack>

        <YStack space="$2">
          <Label color="white">{i18n.t('chain')}</Label>
          <XStack space="$2">
            {(['BTC', 'ETH', 'SOL', 'MATIC', 'ADA'] as Chain[]).map((c) => (
              <Button
                key={c}
                size="$3"
                backgroundColor={chain === c ? '$purple10' : '$gray3'}
                onPress={() => setChain(c)}
                flex={1}
                borderWidth={1}
                borderColor={chain === c ? '$purple8' : 'transparent'}
              >
                <Text color="white">{c}</Text>
              </Button>
            ))}
          </XStack>
        </YStack>

        <Button
          marginTop="$6"
          size="$5"
          backgroundColor="$green10"
          color="black"
          fontWeight="bold"
          onPress={handleSave}
          pressStyle={{ opacity: 0.8 }}
        >
          {i18n.t('add_wallet')}
        </Button>

      </YStack>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'black',
  },
});
