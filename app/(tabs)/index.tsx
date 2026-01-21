
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Dimensions, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, H1, H4, SizableText, Text, XStack, YStack } from 'tamagui';
import { AnimatedBackground } from '../../components/AnimatedBackground';
import { DonutChart } from '../../components/DonutChart';
import { GlassCard } from '../../components/GlassCard';
import { LineChart } from '../../components/LineChart';
import { IconSymbol } from '../../components/ui/icon-symbol';
import i18n from '../../i18n';
import { useStore } from '../../store';
import { formatCurrency } from '../../utils/currency';

export default function DashboardScreen() {
  const router = useRouter();
  const { settings, togglePrivacyMode, assets, isLoading, refreshData, snapshots } = useStore();
  const chartWidth = Dimensions.get('window').width - 32;
  const [refreshing, setRefreshing] = useState(false);
  const [selectedPoint, setSelectedPoint] = useState<{ timestamp: number; value: number } | null>(null);
  const [selectedRange, setSelectedRange] = useState<'1D' | '1W' | '1M' | '1Y' | 'ALL'>('1M');

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshData();
    setRefreshing(false);
  }, [refreshData]);

  // Aggregation for display
  const aggregatedAssets = React.useMemo(() => {
    const map = new Map<string, { symbol: string, value: number, price: number, color: string }>();

    assets.forEach(a => {
      const current = map.get(a.symbol) || { symbol: a.symbol, value: 0, price: a.price, color: getColor(a.symbol) };
      current.value += a.value;
      map.set(a.symbol, current);
    });

    return Array.from(map.values()).sort((a, b) => b.value - a.value);
  }, [assets]);

  const totalValue = aggregatedAssets.reduce((acc, item) => acc + item.value, 0);
  const historyData = React.useMemo(() => {
    let days = 30;
    switch (selectedRange) {
      case '1D': days = 7; break;   // Daily view: last 7 days
      case '1W': days = 30; break;  // Weekly view: last 30 days
      case '1M': days = 90; break;  // Monthly view: last 90 days
      case '1Y': days = 365; break; // Yearly view: last 365 days
      case 'ALL': days = 1000; break;// All view: last 1000 days
    }

    const rawData = snapshots
      .filter((snapshot) => snapshot.currency === settings.currency)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-days)
      .map((snapshot) => ({
        timestamp: new Date(snapshot.date).getTime(),
        value: snapshot.totalValue
      }));

    // Filter out leading zeros for cleaner chart
    const firstNonZeroIndex = rawData.findIndex(d => d.value > 0);
    if (firstNonZeroIndex === -1) return [];

    // Keep one zero point before the first non-zero if possible
    const startIndex = Math.max(0, firstNonZeroIndex - 1);

    return rawData.slice(startIndex);
  }, [snapshots, settings.currency, selectedRange]);

  const displayValue = (val: number) => {
    if (settings.isPrivacyMode) return '****';
    return formatCurrency(val, settings.currency);
  };

  return (
    <>
      <AnimatedBackground />
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: 100 }}
          scrollEnabled={selectedPoint === null} // Disable scroll when scrubbing chart
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />
          }
        >
          <YStack padding="$4" space="$5">

            {/* Header / Net Worth */}
            <YStack space="$2" alignItems="center" marginTop="$4">
              <Text color="$gray10" fontSize={14} letterSpacing={1} opacity={0.7}>
                {selectedPoint
                  ? new Date(selectedPoint.timestamp).toLocaleDateString()
                  : i18n.t('portfolio').toUpperCase()}
              </Text>
              <H1 color="white" fontSize={48} fontWeight="800" textShadowColor="rgba(0,0,0,0.5)" textShadowRadius={10}>
                {displayValue(selectedPoint ? selectedPoint.value : totalValue)}
              </H1>
              <XStack space="$2" alignItems="center">
                {isLoading && !selectedPoint && <ActivityIndicator color="#fff" />}
                {!isLoading && !selectedPoint && (
                  <Text color="$green10" fontSize={16} fontWeight="600">
                    +$0.00 (0.00%)
                  </Text>
                )}
                {selectedPoint && (
                  <Text color="$gray10" fontSize={14}>
                    {/* Placeholder for change relative to start, or simply hide change on scrub */}
                  </Text>
                )}
                <Button
                  size="$2"
                  chromeless
                  icon={settings.isPrivacyMode ? undefined : undefined}
                  onPress={togglePrivacyMode}
                >
                  <Text color="$gray9">{settings.isPrivacyMode ? i18n.t('show') : i18n.t('hide')}</Text>
                </Button>
              </XStack>
            </YStack>

            {/* Net Worth History */}
            <GlassCard>
              <YStack alignItems="center" space="$4">
                <XStack justifyContent="space-between" width="100%" alignItems="center">
                  <H4 color="white">{i18n.t('net_worth_history')}</H4>
                  {/* Range Selector */}
                  <XStack backgroundColor="rgba(255,255,255,0.1)" borderRadius="$4" padding="$1" space="$1">
                    {(['1D', '1W', '1M', '1Y', 'ALL'] as const).map((range) => (
                      <Pressable
                        key={range}
                        onPress={() => setSelectedRange(range)}
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                          borderRadius: 6,
                          backgroundColor: selectedRange === range ? 'rgba(255,255,255,0.2)' : 'transparent'
                        }}
                      >
                        <Text color={selectedRange === range ? 'white' : '$gray10'} fontSize={12} fontWeight="600">{range}</Text>
                      </Pressable>
                    ))}
                  </XStack>
                </XStack>

                {historyData.length > 1 ? (
                  <LineChart
                    data={historyData}
                    width={chartWidth}
                    height={180}
                    color="#14F195"
                    onPointSelected={setSelectedPoint}
                  />
                ) : (
                  <Text color="$gray11">{i18n.t('no_history')}</Text>
                )}
              </YStack>
            </GlassCard>

            {/* Allocation Chart */}
            <GlassCard>
              <YStack alignItems="center" space="$4">
                <H4 color="white" alignSelf="flex-start">{i18n.t('asset_allocation')}</H4>
                {aggregatedAssets.length > 0 ? (
                  <XStack alignItems="center" space="$6">
                    <DonutChart
                      size={160}
                      strokeWidth={20}
                      data={aggregatedAssets.map(a => ({ value: a.value, color: a.color }))}
                    />
                    <YStack space="$2">
                      {aggregatedAssets.slice(0, 4).map((asset) => (
                        <XStack key={asset.symbol} alignItems="center" space="$2">
                          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: asset.color }} />
                          <SizableText color="white" size="$3">{asset.symbol}</SizableText>
                          <SizableText color="$gray10" size="$3">{((asset.value / (totalValue || 1)) * 100).toFixed(2)}%</SizableText>
                        </XStack>
                      ))}
                    </YStack>
                  </XStack>
                ) : (
                  <Text color="$gray11">{i18n.t('no_assets')}</Text>
                )}
              </YStack>
            </GlassCard>

            {/* Assets List */}
            <YStack space="$3" paddingBottom="$10">
              <H4 color="white" marginBottom="$2">{i18n.t('holdings')}</H4>

              {assets.length === 0 ? (
                <GlassCard padding="$4">
                  <YStack alignItems="center" space="$2">
                    <IconSymbol name="wallet.pass" size={32} color="#888" />
                    <Text color="$gray10" textAlign="center">{i18n.t('no_assets')}</Text>
                  </YStack>
                </GlassCard>
              ) : (
                assets.map((asset) => (
                  <Pressable key={asset.symbol} onPress={() => router.push(`/asset/${asset.symbol}`)}>
                    <GlassCard padding="$3">
                      <XStack justifyContent="space-between" alignItems="center">
                        <XStack alignItems="center" space="$3">
                          <View style={{
                            width: 40, height: 40, borderRadius: 20,
                            backgroundColor: 'rgba(255,255,255,0.1)',
                            justifyContent: 'center', alignItems: 'center'
                          }}>
                            <Text fontSize={18}>{asset.symbol[0]}</Text>
                          </View>
                          <YStack>
                            <Text color="white" fontWeight="bold" fontSize={16}>{asset.symbol}</Text>
                            <Text color="$gray10" fontSize={12}>
                              {formatCurrency(asset.price, settings.currency)}
                              <Text color={(asset.change24h || 0) >= 0 ? '$green10' : '$red10'}>
                                {' '}{(asset.change24h || 0) >= 0 ? '+' : ''}{(asset.change24h || 0).toFixed(2)}%
                              </Text>
                            </Text>
                          </YStack>
                        </XStack>
                        <YStack alignItems="flex-end">
                          <Text color="white" fontWeight="bold" fontSize={16}>
                            {displayValue(asset.value)}
                          </Text>
                          <Text color="$gray10" fontSize={12}>
                            {settings.isPrivacyMode ? '****' : asset.balance.toFixed(4)} {asset.symbol}
                          </Text>
                        </YStack>
                      </XStack>
                    </GlassCard>
                  </Pressable>
                ))
              )}
            </YStack>

          </YStack>
        </ScrollView>
      </SafeAreaView>
    </>
  );
}

function getColor(symbol: string) {
  switch (symbol) {
    case 'BTC': return '#F7931A';
    case 'ETH': return '#627EEA';
    case 'ADA': return '#3CC8C8';
    case 'SOL': return '#14F195';
    case 'USDT': return '#26A17B';
    case 'MATIC': return '#8247E5';
    default: return '#A0A0A0';
  }
}
