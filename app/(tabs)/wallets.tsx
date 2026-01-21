import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, H2, Text, XStack, YStack } from 'tamagui';
import { AnimatedBackground } from '../../components/AnimatedBackground';
import { GlassCard } from '../../components/GlassCard';
import i18n from '../../i18n';
import { useStore } from '../../store';

export default function WalletsScreen() {
  const router = useRouter();
  const { wallets, removeWallet, transactions } = useStore();
  useStore((state) => state.settings.language);

  return (
    <>
      <AnimatedBackground />
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 100 }}>
          <XStack justifyContent="space-between" alignItems="center" marginBottom="$4" marginTop="$2">
            <H2 color="white">{i18n.t('my_wallets')}</H2>
            <Button
              size="$3"
              themeInverse
              onPress={() => router.push('/modal')}
              backgroundColor="$purple10"
              pressStyle={{ opacity: 0.8 }}
            >
              <Text color="white" fontWeight="bold">+ {i18n.t('add')}</Text>
            </Button>
          </XStack>

          <YStack space="$4">
            {wallets.length === 0 ? (
              <GlassCard padding="$5">
                <Text color="$gray11" textAlign="center">{i18n.t('no_wallets')}</Text>
                <Text color="$gray11" textAlign="center" marginTop="$2">{i18n.t('no_wallets_hint')}</Text>
              </GlassCard>
            ) : (
              wallets.map((wallet) => (
                <GlassCard key={wallet.id}>
                  <YStack space="$3">
                    <XStack justifyContent="space-between" alignItems="center">
                      <XStack space="$3" alignItems="center">
                        {/* Chain Icon Placeholder */}
                        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: wallet.color || '#555', alignItems: 'center', justifyContent: 'center' }}>
                          <Text color="white" fontWeight="bold">{wallet.chain[0]}</Text>
                        </View>
                        <YStack>
                          <Text color="white" fontWeight="bold" fontSize={16}>{wallet.name || 'Wallet'}</Text>
                          <Text color="$gray9" fontSize={12}>{wallet.address.slice(0, 6)}...{wallet.address.slice(-4)}</Text>
                          <Text color="$gray10" fontSize={12} marginTop="$1" opacity={0.8}>{wallet.chain}</Text>
                        </YStack>
                      </XStack>
                      <YStack alignItems="flex-end">
                        <Button
                          size="$2"
                          chromeless
                          onPress={() => removeWallet(wallet.id)}
                          color="$red10"
                        >
                          {i18n.t('remove')}
                        </Button>
                      </YStack>
                    </XStack>

                    <YStack space="$2">
                      {(transactions[wallet.id] || []).slice(0, 3).map((tx) => (
                        <XStack key={tx.id} justifyContent="space-between" alignItems="center">
                          <YStack>
                            <Text color="white" fontSize={12} fontWeight="600">
                              {tx.direction === 'in' ? '+' : tx.direction === 'out' ? '-' : ''}{tx.amount.toFixed(4)} {tx.symbol}
                            </Text>
                            <Text color="$gray9" fontSize={11}>
                              {tx.hash.slice(0, 8)}...{tx.hash.slice(-6)}
                            </Text>
                          </YStack>
                          <Text color="$gray10" fontSize={11}>
                            {tx.timestamp ? new Date(tx.timestamp * 1000).toLocaleDateString() : '-'}
                          </Text>
                        </XStack>
                      ))}
                      {(transactions[wallet.id] || []).length === 0 && (
                        <Text color="$gray11" fontSize={12}>{i18n.t('no_transactions')}</Text>
                      )}
                    </YStack>
                  </YStack>
                </GlassCard>
              ))
            )}
          </YStack>

        </ScrollView>
      </SafeAreaView>
    </>
  );
}
